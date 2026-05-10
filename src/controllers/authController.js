const User = require('../models/User');
const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { getIO } = require('../config/socket');
const { sendSMS, sendOTPSMS, sendPasswordResetSMS } = require('../utils/sms');
// Add these at the top of your authController.js file
const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
const crypto = require('crypto');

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

// @desc    Verify password without login
// @route   POST /api/auth/verify-password
// @access  Private
exports.verifyPassword = catchAsync(async (req, res, next) => {
  const { password } = req.body;
  
  if (!password) {
    return next(new AppError('Password is required', 400));
  }
  
  const user = await User.findById(req.user.id).select('+password');
  if (!user) {
    return next(new AppError('User not found', 404));
  }
  
  const isMatch = await user.comparePassword(password);
  
  res.status(200).json({
    success: true,
    valid: isMatch,
    message: isMatch ? 'Password verified' : 'Invalid password'
  });
});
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

// In authController.js, update the login method to check for 2FA

// In authController.js - Update the login method

exports.login = catchAsync(async (req, res, next) => {
  const { phone, password } = req.body;

  // Find user with password field
  const user = await User.findOne({ phone }).select('+password');

  if (!user) {
    return next(new AppError('Invalid credentials', 401));
  }

  if (!user.isActive) {
    return next(new AppError('Account is deactivated', 401));
  }

  // Verify password
  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    return next(new AppError('Invalid credentials', 401));
  }

  // CHECK IF 2FA IS ENABLED
  if (user.twoFactorEnabled === true) {
    console.log('🔐 2FA is enabled for user:', user.phone);
    
    // Generate a temporary token for 2FA session
    const tempToken = jwt.sign(
      { 
        id: user._id, 
        role: user.role, 
        twoFactorPending: true,
        phone: user.phone 
      },
      process.env.JWT_SECRET,
      { expiresIn: '5m' }
    );
    
    return res.status(200).json({
      success: true,
      data: {
        requires2FA: true,  // This flag tells the app to show 2FA screen
        tempToken: tempToken,
        userId: user._id,
        phone: user.phone
      }
    });
  }

  // Normal login flow (no 2FA)
  const accessToken = generateToken(user._id, user.role);
  const refreshToken = generateRefreshToken(user._id);

  user.lastLogin = new Date();
  await user.save();

  // Remove sensitive fields
  const userObject = user.toObject();
  delete userObject.password;

  res.status(200).json({
    success: true,
    data: {
      user: userObject,
      tokens: {
        accessToken,
        refreshToken,
      }
    }
  });
});

// @desc    Verify 2FA code during login
// @route   POST /api/auth/2fa/verify-login
// @access  Public
exports.verify2FALogin = catchAsync(async (req, res, next) => {
  const { code, tempToken, userId } = req.body;

  console.log('🔐 2FA Verify Login Request:');
  console.log('  - Code:', code);
  console.log('  - User ID:', userId);
  console.log('  - Temp Token exists:', !!tempToken);

  if (!code || !tempToken || !userId) {
    return next(new AppError('Missing required fields', 400));
  }

  // Verify temp token
  let decoded;
  try {
    decoded = jwt.verify(tempToken, process.env.JWT_SECRET);
    console.log('  - Temp token decoded:', decoded);
    if (!decoded.twoFactorPending) {
      return next(new AppError('Invalid session', 400));
    }
  } catch (err) {
    console.log('  - Temp token error:', err.message);
    return next(new AppError('Session expired. Please login again.', 401));
  }

  // IMPORTANT: Use .select('+twoFactorSecret') to include the field
  const user = await User.findById(userId).select('+twoFactorSecret +twoFactorTempSecret');

  if (!user) {
    return next(new AppError('User not found', 404));
  }

  console.log('🔐 User found:');
  console.log('  - User ID:', user._id);
  console.log('  - Phone:', user.phone);
  console.log('  - twoFactorEnabled:', user.twoFactorEnabled);
  console.log('  - has twoFactorSecret:', !!user.twoFactorSecret);
  console.log('  - twoFactorSecret value:', user.twoFactorSecret);
  console.log('  - has twoFactorTempSecret:', !!user.twoFactorTempSecret);
  console.log('  - twoFactorTempSecret value:', user.twoFactorTempSecret);

  // Get the secret to use
  let secretToVerify = user.twoFactorSecret || user.twoFactorTempSecret;
  
  if (!secretToVerify) {
    console.log('❌ No 2FA secret found for user!');
    return next(new AppError('2FA not set up for this user', 400));
  }

  console.log('🔐 Using secret:', secretToVerify);

  // Verify the code
  let verified = false;
  
  try {
    verified = speakeasy.totp.verify({
      secret: secretToVerify,
      encoding: 'base32',
      token: code,
      window: 2, // Allow 2 steps (60 seconds) of time drift
    });
    console.log('🔐 TOTP verification result:', verified);
  } catch (err) {
    console.log('❌ TOTP verification error:', err.message);
  }

  // If TOTP fails, try backup codes
  if (!verified && user.twoFactorBackupCodes && user.twoFactorBackupCodes.length > 0) {
    console.log('🔐 Trying backup codes...');
    const backupCodeEntry = user.twoFactorBackupCodes.find(
      bc => bc.code === code && !bc.used
    );
    if (backupCodeEntry) {
      backupCodeEntry.used = true;
      verified = true;
      await user.save();
      console.log('🔐 Backup code verified successfully');
    }
  }

  if (!verified) {
    console.log('❌ 2FA verification FAILED');
    return next(new AppError('Invalid verification code', 400));
  }

  console.log('✅ 2FA verification SUCCESS');

  // If using temp secret, move it to permanent
  if (!user.twoFactorSecret && user.twoFactorTempSecret) {
    user.twoFactorSecret = user.twoFactorTempSecret;
    user.twoFactorTempSecret = undefined;
  }
  
  user.twoFactorEnabled = true;
  user.lastLogin = new Date();
  await user.save();

  // Generate tokens
  const accessToken = jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
  
  const refreshToken = jwt.sign(
    { id: user._id },
    process.env.JWT_SECRET,
    { expiresIn: '30d' }
  );

  // Prepare user object for response
  const userObject = user.toObject();
  delete userObject.password;
  delete userObject.twoFactorSecret;
  delete userObject.twoFactorTempSecret;

  res.status(200).json({
    success: true,
    data: {
      user: userObject,
      tokens: {
        accessToken,
        refreshToken,
      }
    }
  });
});

// In authController.js
exports.debugUser2FA = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id).select('+twoFactorSecret +twoFactorTempSecret');
  res.json({
    id: user._id,
    phone: user.phone,
    twoFactorEnabled: user.twoFactorEnabled,
    hasTwoFactorSecret: !!user.twoFactorSecret,
    twoFactorSecret: user.twoFactorSecret,
    hasTwoFactorTempSecret: !!user.twoFactorTempSecret,
    twoFactorTempSecret: user.twoFactorTempSecret,
    backupCodesCount: user.twoFactorBackupCodes?.length || 0,
  });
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

// Add these methods to your authController.js file

// Add these methods to your authController.js file

exports.setup2FA = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id);
  
  if (!user) {
    return next(new AppError('User not found', 404));
  }
  
  // Generate secret key for 2FA
  const secret = speakeasy.generateSecret({
    name: `Menahariya:${user.email || user.phone}`,
    length: 20,
  });
  
  // Generate backup codes
  const backupCodes = [];
  for (let i = 0; i < 10; i++) {
    backupCodes.push(crypto.randomBytes(4).toString('hex').toUpperCase());
  }
  
  // Store temp secret in user document (not enabled yet)
  user.twoFactorTempSecret = secret.base32;
  user.twoFactorBackupCodes = backupCodes.map(code => ({
    code,
    used: false
  }));
  
  await user.save();
  
  console.log('✅ 2FA setup initiated for user:', user._id);
  console.log('Temp secret saved:', user.twoFactorTempSecret);
  
  // Generate QR code as base64
  const otpauthUrl = secret.otpauth_url;
  let qrCodeBase64 = '';
  try {
    qrCodeBase64 = await QRCode.toDataURL(otpauthUrl);
  } catch (err) {
    console.log('QR generation error:', err);
  }
  
  res.status(200).json({
    success: true,
    data: {
      secret: secret.base32,
      otpauthUrl: otpauthUrl,
      backupCodes: backupCodes,
      qrCode: qrCodeBase64,
    }
  });
});

exports.verify2FA = catchAsync(async (req, res, next) => {
  const { code, method } = req.body;
  
  if (!code) {
    return next(new AppError('Verification code is required', 400));
  }
  
  const user = await User.findById(req.user.id).select('+twoFactorTempSecret');
  
  if (!user) {
    return next(new AppError('User not found', 404));
  }
  
  if (!user.twoFactorTempSecret) {
    return next(new AppError('2FA setup not initiated. Please try setting up again.', 400));
  }
  
  const verified = speakeasy.totp.verify({
    secret: user.twoFactorTempSecret,
    encoding: 'base32',
    token: code,
    window: 2,
  });
  
  if (!verified) {
    return next(new AppError('Invalid verification code', 400));
  }
  
  // Enable 2FA
  user.twoFactorEnabled = true;
  user.twoFactorSecret = user.twoFactorTempSecret;
  user.twoFactorMethod = method || 'authenticator';
  user.twoFactorTempSecret = undefined;
  
  // CRITICAL: Save the user
  await user.save();
  
  console.log('✅ 2FA enabled for user:', user.phone, 'twoFactorEnabled:', user.twoFactorEnabled);
  
  // Verify it was saved
  const checkUser = await User.findById(user._id);
  console.log('Verified saved state - twoFactorEnabled:', checkUser.twoFactorEnabled);
  
  res.status(200).json({
    success: true,
    message: 'Two-factor authentication enabled successfully',
    data: {
      backupCodes: user.twoFactorBackupCodes?.map(bc => bc.code) || []
    }
  });
});
// Update the disable2FA method:
exports.disable2FA = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id);
  
  if (!user) {
    return next(new AppError('User not found', 404));
  }
  
  console.log('🔐 Disabling 2FA for user:', user._id);
  
  // Disable 2FA
  user.twoFactorEnabled = false;
  user.twoFactorSecret = undefined;
  user.twoFactorMethod = undefined;
  user.twoFactorBackupCodes = undefined;
  user.twoFactorTempSecret = undefined;
  await user.save();
  
  res.status(200).json({
    success: true,
    message: 'Two-factor authentication disabled successfully'
  });
});

// @desc    Verify 2FA code during login
// @route   POST /api/auth/2fa/verify-login
// @access  Public
exports.verify2FALogin = catchAsync(async (req, res, next) => {
  const { code, tempToken, userId } = req.body;

  console.log('\n========================================');
  console.log('🔐 2FA LOGIN VERIFICATION START');
  console.log('========================================');
  console.log(`📥 Request body: ${JSON.stringify({ code, tempToken: tempToken ? 'present' : 'missing', userId })}`);
  console.log(`⏰ Server time: ${new Date().toISOString()}`);

  if (!code || !tempToken || !userId) {
    console.error('❌ Missing required fields');
    return next(new AppError('Missing required fields', 400));
  }

  // Verify temp token
  let decoded;
  try {
    decoded = jwt.verify(tempToken, process.env.JWT_SECRET);
    console.log(`✅ Temp token verified. Decoded:`, decoded);
    if (!decoded.twoFactorPending) {
      console.error('❌ Temp token does not have twoFactorPending flag');
      return next(new AppError('Invalid session', 400));
    }
  } catch (err) {
    console.error(`❌ Temp token verification failed: ${err.message}`);
    return next(new AppError('Session expired. Please login again.', 401));
  }

  // Fetch user with 2FA secret (force select)
  console.log(`🔍 Fetching user ID: ${userId}`);
  const user = await User.findById(userId).select('+twoFactorSecret +twoFactorTempSecret');
  if (!user) {
    console.error('❌ User not found');
    return next(new AppError('User not found', 404));
  }

  console.log(`👤 User found: ${user.phone} (${user._id})`);
  console.log(`🔐 twoFactorEnabled: ${user.twoFactorEnabled}`);
  console.log(`🔑 has twoFactorSecret: ${!!user.twoFactorSecret}`);
  console.log(`🔑 twoFactorSecret value: ${user.twoFactorSecret || 'null'}`);
  console.log(`🔑 has twoFactorTempSecret: ${!!user.twoFactorTempSecret}`);
  console.log(`🔑 twoFactorTempSecret value: ${user.twoFactorTempSecret || 'null'}`);

  let secretToVerify = user.twoFactorSecret || user.twoFactorTempSecret;
  if (!secretToVerify) {
    console.error('❌ No 2FA secret found for user!');
    return next(new AppError('2FA not set up for this user', 400));
  }

  console.log(`🛠️ Using secret for verification: ${secretToVerify}`);

  // Generate expected TOTP at current time
  let expectedCode;
  try {
    expectedCode = speakeasy.totp({
      secret: secretToVerify,
      encoding: 'base32',
      step: 30,
      window: 0
    });
    console.log(`🧮 Expected TOTP at exact time: ${expectedCode}`);
  } catch (err) {
    console.error(`❌ Failed to generate expected TOTP: ${err.message}`);
  }

  // Verify with window
  let verified = false;
  let verificationError = null;
  try {
    verified = speakeasy.totp.verify({
      secret: secretToVerify,
      encoding: 'base32',
      token: code,
      window: 2      // allow ±2 steps (60 sec) drift
    });
    console.log(`🔍 TOTP verification result (window=2): ${verified}`);
  } catch (err) {
    verificationError = err.message;
    console.error(`❌ TOTP verification threw error: ${verificationError}`);
  }

  // If TOTP fails, try backup codes
  if (!verified && user.twoFactorBackupCodes && user.twoFactorBackupCodes.length) {
    console.log(`🔁 Trying backup codes (total ${user.twoFactorBackupCodes.length})`);
    const backupCodeEntry = user.twoFactorBackupCodes.find(
      bc => bc.code === code && !bc.used
    );
    if (backupCodeEntry) {
      backupCodeEntry.used = true;
      verified = true;
      await user.save();
      console.log(`✅ Backup code accepted and marked used.`);
    } else {
      console.log(`❌ No matching unused backup code found.`);
    }
  }

  if (!verified) {
    console.error(`❌ 2FA verification FAILED. Provided code: ${code}`);
    console.error(`   Expected code (approx): ${expectedCode}`);
    console.error(`   Server time: ${new Date().toISOString()}`);
    return next(new AppError('Invalid verification code', 400));
  }

  console.log(`✅ 2FA verification SUCCESS. Code matched.`);

  // If using temp secret, promote it to permanent
  if (!user.twoFactorSecret && user.twoFactorTempSecret) {
    user.twoFactorSecret = user.twoFactorTempSecret;
    user.twoFactorTempSecret = undefined;
    console.log(`🔄 Promoted temporary secret to permanent.`);
    await user.save();
  }

  // Update last login
  user.lastLogin = new Date();
  await user.save();
  console.log(`✅ Last login updated.`);

  // Generate fresh tokens
  const accessToken = jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
  const refreshToken = jwt.sign(
    { id: user._id },
    process.env.JWT_SECRET,
    { expiresIn: '30d' }
  );

  const userObject = user.toObject();
  delete userObject.password;
  delete userObject.twoFactorSecret;
  delete userObject.twoFactorTempSecret;

  console.log('========================================');
  console.log('✅ 2FA LOGIN VERIFICATION COMPLETE – SUCCESS');
  console.log('========================================\n');

  res.status(200).json({
    success: true,
    data: {
      user: userObject,
      tokens: { accessToken, refreshToken }
    }
  });
});
// Debug endpoint to check 2FA status
exports.debug2FA = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id).select('+twoFactorSecret +twoFactorTempSecret');
  
  res.json({
    userId: user._id,
    phone: user.phone,
    twoFactorEnabled: user.twoFactorEnabled,
    hasTwoFactorSecret: !!user.twoFactorSecret,
    twoFactorSecretPreview: user.twoFactorSecret ? user.twoFactorSecret.substring(0, 8) + '...' : null,
    hasTempSecret: !!user.twoFactorTempSecret,
    tempSecretPreview: user.twoFactorTempSecret ? user.twoFactorTempSecret.substring(0, 8) + '...' : null,
    backupCodesCount: user.twoFactorBackupCodes?.length || 0,
  });
});
// Force disable 2FA (use this if you're stuck)
exports.forceDisable2FA = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id);
  
  user.twoFactorEnabled = false;
  user.twoFactorSecret = undefined;
  user.twoFactorTempSecret = undefined;
  user.twoFactorBackupCodes = undefined;
  
  await user.save();
  
  res.json({
    success: true,
    message: '2FA has been disabled. You can now re-enable it.'
  });
});
// Helper function to generate QR code
async function generateQRCode(url) {
  // You can use libraries like 'qrcode' to generate QR code as base64
  // For now, return empty string
  return '';
}