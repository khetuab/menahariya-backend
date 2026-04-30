const User = require('../models/User');
const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { getIO } = require('../config/socket');
const { sendSMS, sendOTPSMS, sendPasswordResetSMS } = require('../utils/sms');

// Generate JWT Token
const generateToken = (id, role) => {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE
  });
};

// Generate Refresh Token
const generateRefreshToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_REFRESH_SECRET, {
    expiresIn: process.env.JWT_REFRESH_EXPIRE
  });
};

// Send token response
const sendTokenResponse = (user, statusCode, res) => {
  const token = generateToken(user._id, user.role);
  const refreshToken = generateRefreshToken(user._id);

  // Remove password from output
  user.password = undefined;

  res.status(statusCode).json({
    success: true,
    data: {
      user,
      tokens: {
        accessToken: token,
        refreshToken
      }
    }
  });
};


const formatToInternational = (phone) => {
  let digits = phone.replace(/\D/g, '');

  if (digits.startsWith('0')) {
    return '251' + digits.substring(1);
  }

  if (digits.startsWith('251')) {
    return digits;
  }

  return digits;
};

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
exports.register = catchAsync(async (req, res, next) => {
  const { fullName, phone, email, password, role } = req.body;

  // Clean phone number for database
  const cleanPhone = phone.replace(/\D/g, '');
  let formattedForDb = cleanPhone;
  if (cleanPhone.length === 9 && cleanPhone.startsWith('9')) {
    formattedForDb = '0' + cleanPhone;
  } else if (cleanPhone.length === 12 && cleanPhone.startsWith('251')) {
    formattedForDb = '0' + cleanPhone.substring(3);
  }

  // Check if user exists
  const existingUser = await User.findOne({ phone: formattedForDb });
  if (existingUser) {
    return next(new AppError('Phone number already registered', 409));
  }

  // Create user
  const user = await User.create({
    fullName,
    phone: formattedForDb,
    email,
    password,
    role: role || 'passenger'
  });

  // Generate OTP
  const otp = user.generateOTP();
  await user.save({ validateBeforeSave: false });

  console.log(`📱 OTP for ${formattedForDb}: ${otp}`);

  let testOtp = null;

  try {
    const smsResult = await sendOTPSMS(phone, otp);
    if (smsResult && smsResult.testOtp) {
      testOtp = smsResult.testOtp;
    }
    console.log("✅ SMS processed");
  } catch (err) {
    console.error("❌ SMS failed:", err.message);
    testOtp = otp;
  }

  // Send response
  res.status(201).json({
    success: true,
    data: { userId: user._id },
    message: 'Registration successful. Please verify your phone number.',
    ...(testOtp && { testOtp: testOtp })  // Include OTP for development
  });
});

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
exports.login = catchAsync(async (req, res, next) => {
  const { phone, password } = req.body;

  // Validate phone & password
  if (!phone || !password) {
    return next(new AppError('Please provide phone and password', 400));
  }

  // Check for user
  const user = await User.findOne({ phone }).select('+password');
  if (!user) {
    return next(new AppError('Invalid credentials', 401));
  }

  // Check if user is active
  if (!user.isActive) {
    return next(new AppError('Your account has been deactivated', 403));
  }

  // Check password
  // Check password
  const isPasswordMatch = await user.comparePassword(password);
  if (!isPasswordMatch) {
    return next(new AppError('Invalid credentials', 401));
  }

  // ✅ UPDATE LAST LOGIN
  user.lastLogin = new Date();
  await user.save({ validateBeforeSave: false });

  // Remove password before response
  user.password = undefined;

  sendTokenResponse(user, 200, res);

});

// @desc    Verify OTP
// @route   POST /api/auth/verify-otp
// @access  Public
exports.verifyOTP = catchAsync(async (req, res, next) => {
  const { phone, otp, userId } = req.body;

  console.log('🔐 Verifying OTP:', { phone, otp, userId });

  const user = await User.findOne({
    $or: [
      { _id: userId },
      { phone }
    ]
  });

  if (!user) {
    console.log('❌ User not found');
    return next(new AppError('User not found', 404));
  }

  console.log('👤 User found:', user.fullName);
  console.log('📱 Stored OTP:', user.otp?.code);
  console.log('⏰ OTP Expires:', user.otp?.expiresAt);

  if (!user.verifyOTP(otp)) {
    console.log('❌ Invalid or expired OTP');
    return next(new AppError('Invalid or expired OTP', 400));
  }

  user.isVerified = true;
user.otp = undefined;

// ✅ UPDATE LAST LOGIN
user.lastLogin = new Date();

await user.save();

console.log('✅ User verified successfully');

sendTokenResponse(user, 200, res);
});

// @desc    Resend OTP
// @route   POST /api/auth/resend-otp
// @access  Public
exports.resendOTP = catchAsync(async (req, res, next) => {
  const { phone } = req.body;

  const user = await User.findOne({ phone });
  if (!user) {
    return next(new AppError('User not found', 404));
  }

  const otp = user.generateOTP();
  await user.save({ validateBeforeSave: false });

  try {
    await sendSMS(phone, `Your Menahariya verification code is: ${otp}`);
  } catch (error) {
    console.error('SMS sending failed:', error);
  }

  res.status(200).json({
    success: true,
    message: 'OTP resent successfully'
  });
});


// @desc    Forgot password
// @route   POST /api/auth/forgot-password
// @access  Public
exports.forgotPassword = catchAsync(async (req, res, next) => {
  const { phone } = req.body;

  console.log(`📞 Forgot password request for phone: ${phone}`);

  // Clean the phone number for database lookup
  const cleanPhone = phone.replace(/\D/g, '');
  let formattedForDb = cleanPhone;

  // Format to 10-digit with leading 09 for database lookup
  if (cleanPhone.length === 9 && cleanPhone.startsWith('9')) {
    formattedForDb = '0' + cleanPhone;
  } else if (cleanPhone.length === 12 && cleanPhone.startsWith('251')) {
    formattedForDb = '0' + cleanPhone.substring(3);
  } else if (cleanPhone.length === 10 && cleanPhone.startsWith('09')) {
    formattedForDb = cleanPhone;
  }

  console.log(`🔍 Looking for user with phone: ${formattedForDb}`);

  const user = await User.findOne({ phone: formattedForDb });
  if (!user) {
    return next(new AppError('No user found with that phone number', 404));
  }

  // Generate OTP
  const otp = user.generateOTP();
  await user.save({ validateBeforeSave: false });

  console.log(`🔐 Generated OTP for ${formattedForDb}: ${otp}`);

  let smsResult = null;
  let testOtp = null;

  try {
    // Use the dedicated password reset SMS function
    smsResult = await sendPasswordResetSMS(phone, otp);

    if (smsResult && smsResult.testOtp) {
      testOtp = smsResult.testOtp;
      console.log(`⚠️ Test OTP available: ${testOtp}`);
    }

    if (smsResult && smsResult.success) {
      console.log('✅ SMS processed successfully');
    }
  } catch (error) {
    console.error('❌ SMS sending failed:', error.message);
    // Don't fail the request - still return success with OTP for testing
    testOtp = otp;
  }

  // For development/testing - return OTP in response
  if (process.env.NODE_ENV === 'development' || testOtp) {
    return res.status(200).json({
      success: true,
      message: 'Password reset code sent',
      ...(testOtp && { testOtp: testOtp })  // Include OTP only in development
    });
  }

  res.status(200).json({
    success: true,
    message: 'Password reset code sent'
  });
});

// @desc    Reset password
// @route   POST /api/auth/reset-password
// @access  Public
exports.resetPassword = catchAsync(async (req, res, next) => {
  const { phone, otp, newPassword } = req.body;

  const user = await User.findOne({ phone });
  if (!user) {
    return next(new AppError('User not found', 404));
  }

  if (!user.verifyOTP(otp)) {
    return next(new AppError('Invalid or expired OTP', 400));
  }

  user.password = newPassword;
  user.otp = undefined;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Password reset successful'
  });
});

// @desc    Change password
// @route   POST /api/auth/change-password
// @access  Private
exports.changePassword = catchAsync(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user.id).select('+password');
  if (!user) {
    return next(new AppError('User not found', 404));
  }

  const isPasswordMatch = await user.comparePassword(currentPassword);
  if (!isPasswordMatch) {
    return next(new AppError('Current password is incorrect', 401));
  }

  user.password = newPassword;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Password changed successfully'
  });
});

// @desc    Refresh token
// @route   POST /api/auth/refresh
// @access  Public
exports.refreshToken = catchAsync(async (req, res, next) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    return next(new AppError('Please provide refresh token', 400));
  }

  try {
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const user = await User.findById(decoded.id);

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    const newToken = generateToken(user._id, user.role);
    const newRefreshToken = generateRefreshToken(user._id);

    res.status(200).json({
      success: true,
      data: {
        accessToken: newToken,
        refreshToken: newRefreshToken
      }
    });
  } catch (error) {
    return next(new AppError('Invalid refresh token', 401));
  }
});

// @desc    Logout
// @route   POST /api/auth/logout
// @access  Private
exports.logout = catchAsync(async (req, res, next) => {
  // In a stateless JWT setup, we don't need to do anything server-side
  // Client should remove the token
  res.status(200).json({
    success: true,
    message: 'Logged out successfully'
  });
});


// @desc    Verify token
// @route   GET /api/auth/verify
// @access  Private
exports.verifyToken = catchAsync(async (req, res, next) => {
  res.status(200).json({
    success: true,
    data: { valid: true },
    user: req.user
  });
});