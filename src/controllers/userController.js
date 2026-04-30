const User = require('../models/User');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { uploadToCloudinary } = require('../utils/upload');

// @desc    Get current user profile
// @route   GET /api/users/profile
// @access  Private
exports.getCurrentUser = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id)
    .populate('bookings', 'bookingStatus totalAmount createdAt')
    .lean();

  res.status(200).json({
    success: true,
    data: user
  });
});

// @desc    Update user profile
// @route   PATCH /api/users/update-profile
// @access  Private
exports.updateProfile = catchAsync(async (req, res, next) => {
  const allowedFields = [
    'fullName',
    'email',
    'phone',
    'address',
    'city',
    'dateOfBirth',
    'gender',
    'licenseNumber',
    'licenseExpiry'
  ];

  const updates = {};

  for (const key of allowedFields) {
    if (req.body[key] !== undefined) {
      if (key === 'licenseExpiry') {
        updates[key] = new Date(req.body[key]);
      } else {
        updates[key] = req.body[key];
      }
    }
  }

  const user = await User.findByIdAndUpdate(
    req.user.id,
    updates,
    {
      new: true,
      runValidators: true
    }
  );

  res.status(200).json({
    success: true,
    data: user,
    message: 'Profile updated successfully'
  });
});

// @desc    Upload avatar
// @route   POST /api/users/update-avatar
// @access  Private
exports.uploadAvatar = catchAsync(async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('Please upload an image', 400));
  }

  try {
    // Upload to Cloudinary
    const result = await uploadToCloudinary(req.file.path, {
      folder: 'menahariya/avatars',
      transformation: [
        { width: 300, height: 300, crop: 'fill' },
        { quality: 'auto' }
      ]
    });

    // Update user profile with new avatar URL
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { profileImage: result.secure_url },
      { new: true }
    ).select('-password -otp');

    res.status(200).json({
      success: true,
      data: { 
        url: result.secure_url,
        user 
      },
      message: 'Avatar uploaded successfully'
    });
  } catch (error) {
    return next(new AppError('Failed to upload avatar', 500));
  }
});


// @desc    Create new user (Admin)
// @route   POST /api/users
// @access  Private/Admin
exports.createUser = catchAsync(async (req, res, next) => {
  const {
    fullName,
    email,
    phone,
    password,
    role,
    licenseNumber,
    licenseExpiry
  } = req.body;

  // Check if user exists by phone (primary identifier)
  const existingUser = await User.findOne({ phone });

  if (existingUser) {
    return next(new AppError(`User with phone number ${phone} already exists. Please use a different phone number.`, 400));
  }

  // If email is provided, check if it's already used (optional - you can skip this)
  if (email) {
    const existingEmail = await User.findOne({ email });
    if (existingEmail) {
      return next(new AppError(`User with email ${email} already exists.`, 400));
    }
  }

  const user = await User.create({
    fullName,
    email: email || undefined,
    phone,
    password,
    role: role || 'passenger',
    licenseNumber,
    licenseExpiry
  });

  // Remove password from response
  user.password = undefined;

  res.status(201).json({
    success: true,
    data: user,
    message: 'User created successfully'
  });
});

// Add to userController.js
// @desc    Get all drivers
// @route   GET /api/users/drivers
// @access  Private/Admin
exports.getDrivers = catchAsync(async (req, res, next) => {
  const User = require('../models/User');
  
  console.log('🔍 Fetching drivers...');
  
  const drivers = await User.find({ 
    role: 'driver', 
    isActive: true 
  })
  .select('_id fullName phone email profileImage')
  .sort({ fullName: 1 });
  
  console.log(`✅ Found ${drivers.length} drivers`);
  
  res.status(200).json({
    success: true,
    data: drivers
  });
});

// @desc    Update user by ID (Admin)
// @route   PATCH /api/users/:id
// @access  Private/Admin
exports.updateUserById = catchAsync(async (req, res, next) => {
  const allowedFields = [
    'fullName',
    'email',
    'phone',
    'role',
    'isActive',
    'address',
    'city'
  ];

  const updates = {};

  Object.keys(req.body).forEach(key => {
    if (allowedFields.includes(key)) {
      updates[key] = req.body[key];
    }
  });

  const user = await User.findByIdAndUpdate(
    req.params.id,
    updates,
    { new: true, runValidators: true }
  ).select('-password -otp');

  if (!user) {
    return next(new AppError('User not found', 404));
  }

  res.status(200).json({
    success: true,
    data: user,
    message: 'User updated successfully'
  });
});

// @desc    Get all users (Admin)
// @route   GET /api/users
// @access  Private/Admin
exports.getAllUsers = catchAsync(async (req, res, next) => {
  const { page = 1, limit = 20, search, role, active } = req.query;

  const query = {};

  // Filter by active status
  if (active !== undefined) {
    query.isActive = active === 'true';
  }

  // Filter by role
  if (role) {
    query.role = role;
  }

  // Search
  if (search) {
    query.$or = [
      { fullName: { $regex: search, $options: 'i' } },
      { phone: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }

  const skip = (page - 1) * limit;

  const users = await User.find(query)
    .select('-password -otp')
    .skip(skip)
    .limit(parseInt(limit))
    .sort({ createdAt: -1 });

  const total = await User.countDocuments(query);

  res.status(200).json({
    success: true,
    data: users,
    total,
  });
});

// @desc    Get user by ID
// @route   GET /api/users/:id
// @access  Private
exports.getUserById = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.params.id)
    .select('-otp -__v')
    .lean();

  if (!user) {
    return next(new AppError('User not found', 404));
  }

  res.status(200).json({
    success: true,
    data: user
  });
});

// @desc    Get user preferences
// @route   GET /api/users/preferences
// @access  Private
exports.getUserPreferences = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id).select('metadata');
  
  res.status(200).json({
    success: true,
    data: user.metadata?.preferences || {}
  });
});

// @desc    Update user preferences
// @route   PUT /api/users/preferences
// @access  Private
exports.updateUserPreferences = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id);
  
  user.metadata = user.metadata || {};
  user.metadata.preferences = req.body;
  
  await user.save();

  res.status(200).json({
    success: true,
    data: user.metadata.preferences,
    message: 'Preferences updated successfully'
  });
});

// @desc    Get user statistics
// @route   GET /api/users/statistics
// @access  Private
exports.getUserStatistics = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id);

  // Get bookings count
  const bookings = await user.populate('bookings');
  const totalTrips = bookings.bookings?.length || 0;
  const totalSpent = bookings.bookings?.reduce((sum, b) => sum + (b.totalAmount || 0), 0) || 0;

  res.status(200).json({
    success: true,
    data: {
      totalTrips,
      totalSpent,
      walletBalance: user.walletBalance || 0,
      loyaltyPoints: user.loyaltyPoints || 0,
      loyaltyTier: user.loyaltyTier || 'Bronze',
      memberSince: user.createdAt
    }
  });
});

// @desc    Delete user account
// @route   DELETE /api/users/account
// @access  Private
exports.deleteAccount = catchAsync(async (req, res, next) => {
  const { password } = req.body;

  const user = await User.findById(req.user.id).select('+password');
  
  const isPasswordMatch = await user.comparePassword(password);
  if (!isPasswordMatch) {
    return next(new AppError('Password is incorrect', 401));
  }

  // Soft delete - just deactivate
  user.isActive = false;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Account deactivated successfully'
  });
});

// @desc    Toggle favorite
// @route   POST /api/users/favorites/toggle
// @access  Private
exports.toggleFavorite = catchAsync(async (req, res, next) => {
  const { type, id } = req.body;

  const user = await User.findById(req.user.id);
  user.metadata = user.metadata || {};
  user.metadata.favorites = user.metadata.favorites || {};

  const favorites = user.metadata.favorites[type] || [];
  const index = favorites.indexOf(id);

  if (index === -1) {
    favorites.push(id);
  } else {
    favorites.splice(index, 1);
  }

  user.metadata.favorites[type] = favorites;
  await user.save();

  res.status(200).json({
    success: true,
    data: { isFavorite: index === -1 }
  });
});

// @desc    Get favorites
// @route   GET /api/users/favorites
// @access  Private
exports.getFavorites = catchAsync(async (req, res, next) => {
  const { type } = req.query;
  const user = await User.findById(req.user.id);

  const favorites = user.metadata?.favorites?.[type] || [];

  res.status(200).json({
    success: true,
    data: favorites
  });
});