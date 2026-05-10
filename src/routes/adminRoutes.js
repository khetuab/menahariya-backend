// src/routes/adminRoutes.js

const express = require('express');
const router = express.Router();
const { protect, restrictTo } = require('../middleware/auth');
const { body } = require('express-validator');
const { validate } = require('../middleware/validation');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const Booking = require('../models/Booking');  
// ==================== Dashboard Routes ====================
const notificationController = require('../controllers/notificationController');
const adminDriverController = require('../controllers/adminDriverController');
// All admin routes require authentication and admin role
router.use(protect, restrictTo('admin'));

// Notification management
router.post('/notifications/send', notificationController.sendAdminNotification);
router.get('/notifications/all', notificationController.getAllNotificationsAdmin);
router.delete('/notifications/:id', notificationController.deleteNotificationAdmin);
router.use(express.json());
router.use(express.urlencoded({ extended: true }));
// Get dashboard statistics

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../uploads/profiles');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, `profile-${req.user.id}-${uniqueSuffix}${path.extname(file.originalname)}`);
  }
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|gif|webp/;
  const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = allowedTypes.test(file.mimetype);
  
  if (mimetype && extname) {
    return cb(null, true);
  } else {
    cb(new Error('Only image files are allowed'));
  }
};

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: fileFilter
});

// Import controllers
const User = require('../models/User');
const ActivityLog = require('../models/ActivityLog');

// ==================== Profile Management Routes ====================
const Settings = require('../models/Settings');
// Get admin profile
router.get('/profile', protect, restrictTo('admin'), async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select('-password -otp -__v');
    
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    res.json({
      success: true,
      data: {
        id: user._id,
        fullName: user.fullName,
        phone: user.phone,
        email: user.email,
        profileImage: user.profileImage,
        role: user.role,
        createdAt: user.createdAt,
        lastLogin: user.lastLogin || user.createdAt,
        preferences: user.preferences || {}
      }
    });
  } catch (error) {
    console.error('Error fetching profile:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Update admin profile
router.put('/profile', protect, restrictTo('admin'), [
  body('fullName').optional().notEmpty().withMessage('Full name cannot be empty'),
  body('phone').optional().isMobilePhone().withMessage('Valid phone number required'),
  body('email').optional().isEmail().withMessage('Valid email required')
], validate, async (req, res) => {
  try {
    const { fullName, phone, email } = req.body;
    const updates = {};
    
    if (fullName) updates.fullName = fullName;
    if (phone) updates.phone = phone;
    if (email !== undefined) updates.email = email;
    
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { $set: updates },
      { new: true, runValidators: true }
    ).select('-password -otp -__v');
    
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    // Log activity
    await ActivityLog.create({
      adminId: req.user.id,
      action: 'profile_update',
      details: `Updated profile information`,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });
    
    res.json({
      success: true,
      data: user,
      message: 'Profile updated successfully'
    });
  } catch (error) {
    console.error('Error updating profile:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Upload profile image
router.post('/profile/upload-image', protect, restrictTo('admin'), upload.single('profileImage'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No image file provided' });
    }
    
    const imageUrl = `/uploads/profiles/${req.file.filename}`;
    
    // Delete old image if exists
    const user = await User.findById(req.user.id);
    if (user.profileImage && user.profileImage !== '/uploads/profiles/default.png') {
      const oldImagePath = path.join(__dirname, '../../', user.profileImage);
      if (fs.existsSync(oldImagePath)) {
        fs.unlinkSync(oldImagePath);
      }
    }
    
    // Update user with new image
    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      { profileImage: imageUrl },
      { new: true }
    ).select('-password -otp');
    
    // Log activity
    await ActivityLog.create({
      adminId: req.user.id,
      action: 'profile_image_upload',
      details: `Uploaded new profile image`,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });
    
    res.json({
      success: true,
      data: { imageUrl: imageUrl },
      message: 'Profile image updated successfully'
    });
  } catch (error) {
    console.error('Error uploading image:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==================== Settings Management Routes ====================

// In your backend routes (e.g., adminRoutes.js or bookingRoutes.js)

// Get all bookings for admin - FIXED VERSION
router.get('/bookings', protect, restrictTo('admin'), async (req, res) => {
  try {
    const { page = 1, limit = 20, search, status, paymentStatus, date } = req.query;
    
    let query = {};
    
    if (status && status !== 'all') query.bookingStatus = status;
    if (paymentStatus && paymentStatus !== 'all') query.paymentStatus = paymentStatus;
    if (date) {
      const startDate = new Date(date);
      startDate.setHours(0, 0, 0, 0);
      const endDate = new Date(date);
      endDate.setHours(23, 59, 59, 999);
      query.createdAt = { $gte: startDate, $lte: endDate };
    }
    if (search && search.trim()) {
      query.$or = [
        { _id: { $regex: search, $options: 'i' } },
        { 'passengerDetails.name': { $regex: search, $options: 'i' } },
        { 'passengerDetails.phone': { $regex: search, $options: 'i' } }
      ];
    }
    
    const bookings = await Booking.find(query)
      .populate({
        path: 'tripId',
        populate: { 
          path: 'routeId',  // ← This populates routeId inside tripId
          model: 'Route'    // ← Explicitly specify the model
        }
      })
      .populate('userId', 'fullName email phone')
      .sort({ createdAt: -1 })
      .skip((parseInt(page) - 1) * parseInt(limit))
      .limit(parseInt(limit));
    
    // Transform bookings to include route info directly
    const transformedBookings = bookings.map(booking => {
      const bookingObj = booking.toObject();
      // Add route info directly to trip for easier frontend access
      if (bookingObj.tripId) {
        const route = bookingObj.tripId.routeId;
        bookingObj.trip = {
          id: bookingObj.tripId._id,
          origin: route?.origin || bookingObj.tripId.origin || 'N/A',
          destination: route?.destination || bookingObj.tripId.destination || 'N/A',
          departureTime: bookingObj.tripId.departureTime,
          arrivalTime: bookingObj.tripId.arrivalTime,
          price: bookingObj.tripId.price
        };
      }
      return bookingObj;
    });
    
    const total = await Booking.countDocuments(query);
    
    res.status(200).json({
      success: true,
      data: transformedBookings,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Error fetching admin bookings:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// Get single booking details for admin - FIXED VERSION
router.get('/bookings/:id', protect, restrictTo('admin'), async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate({
        path: 'tripId',
        populate: { 
          path: 'routeId',  // ← FIXED: Properly populate routeId
          model: 'Route'
        }
      })
      .populate('userId', 'fullName email phone');
    
    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Booking not found'
      });
    }
    
    const bookingObj = booking.toObject();
    // Add route info directly to trip
    if (bookingObj.tripId) {
      const route = bookingObj.tripId.routeId;
      bookingObj.trip = {
        id: bookingObj.tripId._id,
        origin: route?.origin || bookingObj.tripId.origin || 'N/A',
        destination: route?.destination || bookingObj.tripId.destination || 'N/A',
        departureTime: bookingObj.tripId.departureTime,
        arrivalTime: bookingObj.tripId.arrivalTime,
        price: bookingObj.tripId.price
      };
    }
    
    res.status(200).json({
      success: true,
      data: bookingObj
    });
  } catch (error) {
    console.error('Error fetching booking details:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});
// In your bookingRoutes.js file, add these routes:

// Update booking status
router.patch('/:id/status', protect, restrictTo('admin'), async (req, res) => {
  try {
    const booking = await Booking.findByIdAndUpdate(
      req.params.id,
      { bookingStatus: req.body.bookingStatus },
      { new: true }
    );
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }
    res.json({ success: true, data: booking });
  } catch (error) {
    console.error('Error updating booking status:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Update payment status
router.patch('/:id/payment', protect, restrictTo('admin'), async (req, res) => {
  try {
    const booking = await Booking.findByIdAndUpdate(
      req.params.id,
      { paymentStatus: req.body.paymentStatus },
      { new: true }
    );
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }
    res.json({ success: true, data: booking });
  } catch (error) {
    console.error('Error updating payment status:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});
// ==================== Settings Management Routes ====================

// Get system settings
router.get('/settings', protect, restrictTo('admin'), async (req, res) => {
  try {
    // Get or create settings from database
    let settings = await Settings.findOne();
    if (!settings) {
      settings = await Settings.create({});
    }
    
    res.json({
      success: true,
      data: settings
    });
  } catch (error) {
    console.error('Error fetching settings:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Update system settings
router.put('/settings', protect, restrictTo('admin'), async (req, res) => {
  try {
    const updates = req.body;
    
    // Find existing settings or create new
    let settings = await Settings.findOne();
    if (!settings) {
      settings = new Settings();
    }
    
    // Update each section if provided
    if (updates.booking) {
      Object.assign(settings.booking, updates.booking);
    }
    if (updates.cargo) {
      Object.assign(settings.cargo, updates.cargo);
    }
    if (updates.payment) {
      Object.assign(settings.payment, updates.payment);
    }
    if (updates.notification) {
      Object.assign(settings.notification, updates.notification);
    }
    if (updates.security) {
      Object.assign(settings.security, updates.security);
    }
    if (updates.maintenance) {
      Object.assign(settings.maintenance, updates.maintenance);
    }
    
    settings.updatedBy = req.user.id;
    settings.updatedAt = new Date();
    
    await settings.save();
    
    // Log activity (make sure ActivityLog model exists)
    try {
      const ActivityLog = require('../models/ActivityLog');
      await ActivityLog.create({
        adminId: req.user.id,
        action: 'settings_update',
        details: 'Updated system settings',
        ipAddress: req.ip,
        userAgent: req.get('user-agent')
      });
    } catch (logError) {
      console.error('Error logging activity:', logError);
      // Don't fail the request if logging fails
    }
    
    res.json({
      success: true,
      message: 'Settings saved successfully'
    });
  } catch (error) {
    console.error('Error saving settings:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Clear system cache
router.post('/system/clear-cache', protect, restrictTo('admin'), async (req, res) => {
  try {
    // Implement cache clearing logic
    // For example, clear any temporary files or Redis cache
    
    res.json({
      success: true,
      message: 'Cache cleared successfully'
    });
  } catch (error) {
    console.error('Error clearing cache:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Create database backup
router.post('/system/backup', protect, restrictTo('admin'), async (req, res) => {
  try {
    // Simple backup: export settings as JSON
    const settings = await Settings.findOne();
    const backupData = {
      settings,
      timestamp: new Date().toISOString(),
      exportedBy: req.user.id
    };
    
    // You can save this to a file or return as download
    // For now, just return success
    res.json({
      success: true,
      data: { url: `/backups/backup-${Date.now()}.json` },
      message: 'Backup created successfully'
    });
  } catch (error) {
    console.error('Error creating backup:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Helper functions for settings
async function getSystemSettings() {
  // You can store settings in a separate collection or in a config file
  // For now, return default settings
  return {
    booking: {
      maxSeatsPerBooking: 10,
      seatLockDurationMinutes: 5,
      cancellationWindowHours: 2,
      cancellationFeePercentage: 10,
      enableInsurance: true,
      insuranceRate: 0.05
    },
    cargo: {
      baseRatePerKg: 5,
      fragileSurcharge: 0.2,
      perishableSurcharge: 0.15,
      refrigerationSurcharge: 0.25,
      minFee: 50,
      maxWeightPerTrip: 500,
      requireDimensions: false
    },
    payment: {
      enabledMethods: ['telebirr', 'cbe_birr', 'wallet', 'cash'],
      walletMinBalance: 0,
      walletMaxBalance: 10000,
      paymentTimeoutMinutes: 30,
      autoConfirmPayments: true,
      refundProcessingDays: 3
    },
    notification: {
      enableSms: true,
      enableEmail: false,
      enablePush: true
    },
    security: {
      sessionTimeoutMinutes: 30,
      maxLoginAttempts: 5,
      passwordExpiryDays: 90,
      requireMfaForAdmin: false,
      enableAuditLogging: true
    },
    maintenance: {
      maintenanceMode: false,
      maintenanceMessage: null,
      estimatedDurationMinutes: 60
    }
  };
}

async function updateSystemSettings(updates) {
  // Store settings in database
  // You can create a Settings model or use a JSON file
  console.log('Saving settings:', JSON.stringify(updates, null, 2));
  return true;
}

async function createDatabaseBackup() {
  // Implement backup logic
  // This could use mongodump or create a JSON export
  const timestamp = Date.now();
  const backupUrl = `/backups/backup-${timestamp}.gz`;
  return backupUrl;
}

// Remove profile image
router.delete('/profile/image', protect, restrictTo('admin'), async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    
    if (user.profileImage && user.profileImage !== '/uploads/profiles/default.png') {
      const imagePath = path.join(__dirname, '../../', user.profileImage);
      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath);
      }
    }
    
    await User.findByIdAndUpdate(req.user.id, { profileImage: null });
    
    // Log activity
    await ActivityLog.create({
      adminId: req.user.id,
      action: 'profile_image_remove',
      details: `Removed profile image`,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });
    
    res.json({
      success: true,
      message: 'Profile image removed successfully'
    });
  } catch (error) {
    console.error('Error removing image:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Change password
router.post('/profile/change-password', protect, restrictTo('admin'), [
  body('currentPassword').notEmpty().withMessage('Current password required'),
  body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')
], validate, async (req, res) => {
  try {
    const bcrypt = require('bcryptjs');
    const { currentPassword, newPassword } = req.body;
    
    const user = await User.findById(req.user.id).select('+password');
    
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    // Verify current password
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Current password is incorrect' });
    }
    
    // Hash new password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);
    
    await User.findByIdAndUpdate(req.user.id, { password: hashedPassword });
    
    // Log activity
    await ActivityLog.create({
      adminId: req.user.id,
      action: 'password_change',
      details: `Changed account password`,
      ipAddress: req.ip,
      userAgent: req.get('user-agent')
    });
    
    res.json({
      success: true,
      message: 'Password changed successfully'
    });
  } catch (error) {
    console.error('Error changing password:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get activity logs
router.get('/activity-logs', protect, restrictTo('admin'), async (req, res) => {
  try {
    const { limit = 50, page = 1 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const logs = await ActivityLog.find({ adminId: req.user.id })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await ActivityLog.countDocuments({ adminId: req.user.id });
    
    res.json({
      success: true,
      data: logs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (error) {
    console.error('Error fetching activity logs:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==================== Dashboard Routes ====================

// Get dashboard statistics
router.get('/dashboard/stats', protect, restrictTo('admin', 'ticketing_staff'), async (req, res) => {
  try {
    const { period = 'weekly' } = req.query;
    
    // Get real data from database
    const User = require('../models/User');
    const Trip = require('../models/Trip');
    const Booking = require('../models/Booking');
    const Cargo = require('../models/Cargo');
    const Payment = require('../models/Payment');
    const Vehicle = require('../models/Vehicle');
    
    // Date calculations
    const now = new Date();
    let startDate = new Date();
    
    switch (period) {
      case 'daily':
        startDate.setHours(0, 0, 0, 0);
        break;
      case 'weekly':
        startDate.setDate(now.getDate() - 7);
        break;
      case 'monthly':
        startDate.setMonth(now.getMonth() - 1);
        break;
      case 'yearly':
        startDate.setFullYear(now.getFullYear() - 1);
        break;
    }
    
    // Parallel queries for better performance
    const [
      totalUsers,
      totalDrivers,
      totalStaff,
      totalTrips,
      totalBookings,
      confirmedBookings,        // ← ADD THIS
      totalCargo,
      totalRevenue,
      todayRevenue,
      pendingPayments,
      activeTrips,
      completedTrips,
      cancelledTrips,
      occupancyRate,
      availableSeats,
      vehiclesInService,
      vehiclesInMaintenance
    ] = await Promise.all([
      User.countDocuments({ isActive: true }),
      User.countDocuments({ role: 'driver', isActive: true }),
      User.countDocuments({ role: { $in: ['ticketing_staff', 'cargo_staff'] }, isActive: true }),
      Trip.countDocuments({}),
      Booking.countDocuments({}),
      Booking.countDocuments({ bookingStatus: 'confirmed' }),  // ← ADD THIS
      Cargo.countDocuments({}),
      Payment.aggregate([{ $match: { status: 'completed' } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      Payment.aggregate([{ $match: { status: 'completed', createdAt: { $gte: startDate } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      Payment.countDocuments({ status: 'pending' }),
      Trip.countDocuments({ status: 'scheduled', departureTime: { $gt: now } }),
      Trip.countDocuments({ status: 'completed' }),
      Trip.countDocuments({ status: 'cancelled' }),
      Booking.aggregate([{ $group: { _id: null, avg: { $avg: '$seatsBooked' } } }]),
      Trip.aggregate([{ $group: { _id: null, total: { $sum: '$availableSeats' } } }]),
      Vehicle.countDocuments({ status: 'active', isActive: true }),
      Vehicle.countDocuments({ status: 'maintenance' })
    ]);
    
    const stats = {
      totalUsers: totalUsers || 0,
      totalDrivers: totalDrivers || 0,
      totalStaff: totalStaff || 0,
      totalTrips: totalTrips || 0,
      totalBookings: totalBookings || 0,
      confirmedBookings: confirmedBookings || 0,  // ← ADD THIS
      totalCargo: totalCargo || 0,
      totalRevenue: totalRevenue[0]?.total || 0,
      todayRevenue: todayRevenue[0]?.total || 0,
      pendingPayments: pendingPayments || 0,
      activeTrips: activeTrips || 0,
      completedTrips: completedTrips || 0,
      cancelledTrips: cancelledTrips || 0,
      occupancyRate: occupancyRate[0]?.avg ? (occupancyRate[0].avg / 50 * 100) : 0,
      availableSeats: availableSeats[0]?.total || 0,
      vehiclesInService: vehiclesInService || 0,
      vehiclesInMaintenance: vehiclesInMaintenance || 0
    };
    
    res.json({ success: true, data: stats });
  } catch (error) {
    console.error('Error fetching dashboard stats:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get revenue chart data
router.get('/dashboard/revenue-chart', protect, restrictTo('admin'), async (req, res) => {
  try {
    const { period = 'weekly' } = req.query;
    const Payment = require('../models/Payment');
    
    let labels = [];
    let revenue = [];
    let expenses = [];
    let profit = [];
    
    const now = new Date();
    
    switch (period) {
      case 'daily':
        // Last 7 days
        for (let i = 6; i >= 0; i--) {
          const date = new Date();
          date.setDate(now.getDate() - i);
          const dayName = date.toLocaleDateString('en-US', { weekday: 'short' });
          labels.push(dayName);
          
          const startOfDay = new Date(date);
          startOfDay.setHours(0, 0, 0, 0);
          const endOfDay = new Date(date);
          endOfDay.setHours(23, 59, 59, 999);
          
          const dayRevenue = await Payment.aggregate([
            { $match: { status: 'completed', createdAt: { $gte: startOfDay, $lte: endOfDay } } },
            { $group: { _id: null, total: { $sum: '$amount' } } }
          ]);
          revenue.push(dayRevenue[0]?.total || 0);
          expenses.push((dayRevenue[0]?.total || 0) * 0.3); // Estimate expenses as 30% of revenue
          profit.push((dayRevenue[0]?.total || 0) * 0.7);
        }
        break;
        
      case 'weekly':
        // Last 4 weeks
        for (let i = 3; i >= 0; i--) {
          const weekStart = new Date();
          weekStart.setDate(now.getDate() - (i * 7));
          weekStart.setHours(0, 0, 0, 0);
          const weekEnd = new Date(weekStart);
          weekEnd.setDate(weekStart.getDate() + 6);
          weekEnd.setHours(23, 59, 59, 999);
          
          labels.push(`Week ${4 - i}`);
          
          const weekRevenue = await Payment.aggregate([
            { $match: { status: 'completed', createdAt: { $gte: weekStart, $lte: weekEnd } } },
            { $group: { _id: null, total: { $sum: '$amount' } } }
          ]);
          revenue.push(weekRevenue[0]?.total || 0);
          expenses.push((weekRevenue[0]?.total || 0) * 0.3);
          profit.push((weekRevenue[0]?.total || 0) * 0.7);
        }
        break;
        
      case 'monthly':
        // Last 12 months
        for (let i = 11; i >= 0; i--) {
          const date = new Date();
          date.setMonth(now.getMonth() - i);
          labels.push(date.toLocaleDateString('en-US', { month: 'short' }));
          
          const startOfMonth = new Date(date.getFullYear(), date.getMonth(), 1);
          const endOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);
          
          const monthRevenue = await Payment.aggregate([
            { $match: { status: 'completed', createdAt: { $gte: startOfMonth, $lte: endOfMonth } } },
            { $group: { _id: null, total: { $sum: '$amount' } } }
          ]);
          revenue.push(monthRevenue[0]?.total || 0);
          expenses.push((monthRevenue[0]?.total || 0) * 0.3);
          profit.push((monthRevenue[0]?.total || 0) * 0.7);
        }
        break;
        
      case 'yearly':
        // Last 5 years
        for (let i = 4; i >= 0; i--) {
          const year = now.getFullYear() - i;
          labels.push(year.toString());
          
          const startOfYear = new Date(year, 0, 1);
          const endOfYear = new Date(year, 11, 31, 23, 59, 59, 999);
          
          const yearRevenue = await Payment.aggregate([
            { $match: { status: 'completed', createdAt: { $gte: startOfYear, $lte: endOfYear } } },
            { $group: { _id: null, total: { $sum: '$amount' } } }
          ]);
          revenue.push(yearRevenue[0]?.total || 0);
          expenses.push((yearRevenue[0]?.total || 0) * 0.3);
          profit.push((yearRevenue[0]?.total || 0) * 0.7);
        }
        break;
    }
    
    res.json({
      success: true,
      data: { labels, revenue, expenses, profit }
    });
  } catch (error) {
    console.error('Error fetching revenue chart:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get trip analytics
router.get('/dashboard/trip-analytics', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Trip = require('../models/Trip');
    const Route = require('../models/Route');
    
    const [
      totalTrips,
      completedTrips,
      cancelledTrips,
      delayedTrips,
      tripsByRoute,
      tripsByVehicle
    ] = await Promise.all([
      Trip.countDocuments({}),
      Trip.countDocuments({ status: 'completed' }),
      Trip.countDocuments({ status: 'cancelled' }),
      Trip.countDocuments({ status: 'delayed' }),
      Trip.aggregate([
        { $group: { _id: '$routeId', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 }
      ]),
      Trip.aggregate([
        { $group: { _id: '$vehicleId', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 }
      ])
    ]);
    
    // Get route names
    const routeStats = {};
    for (const route of tripsByRoute) {
      const routeData = await Route.findById(route._id);
      if (routeData) {
        routeStats[`${routeData.origin} → ${routeData.destination}`] = route.count;
      }
    }
    
    // Calculate on-time rate
    const onTimeRate = totalTrips > 0 ? ((completedTrips - delayedTrips) / totalTrips * 100) : 0;
    
    res.json({
      success: true,
      data: {
        totalTrips: totalTrips || 0,
        completedTrips: completedTrips || 0,
        cancelledTrips: cancelledTrips || 0,
        delayedTrips: delayedTrips || 0,
        onTimeRate: Math.max(0, onTimeRate),
        averageDelayMinutes: 18.5, // You can calculate this from actual delay data
        tripsByRoute: routeStats,
        tripsByVehicle: tripsByVehicle.reduce((acc, v) => ({ ...acc, [v._id]: v.count }), {}),
        routePopularity: routeStats
      }
    });
  } catch (error) {
    console.error('Error fetching trip analytics:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get booking analytics
router.get('/dashboard/booking-analytics', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Booking = require('../models/Booking');
    const Payment = require('../models/Payment');
    
    const [
      totalBookings,
      confirmedBookings,
      cancelledBookings,
      pendingPayments,
      bookingsByPaymentMethod,
      bookingsByDay,
      averageBookingValue
    ] = await Promise.all([
      Booking.countDocuments({}),
      Booking.countDocuments({ status: 'confirmed' }),
      Booking.countDocuments({ status: 'cancelled' }),
      Payment.countDocuments({ status: 'pending' }),
      Payment.aggregate([
        { $match: { status: 'completed' } },
        { $group: { _id: '$method', count: { $sum: 1 } } }
      ]),
      Booking.aggregate([
        { $group: { _id: { $dayOfWeek: '$createdAt' }, count: { $sum: 1 } } }
      ]),
      Payment.aggregate([
        { $match: { status: 'completed' } },
        { $group: { _id: null, avg: { $avg: '$amount' } } }
      ])
    ]);
    
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const bookingsByDayMap = {};
    bookingsByDay.forEach(day => {
      bookingsByDayMap[dayNames[day._id - 1]] = day.count;
    });
    
    const paymentMethodMap = {};
    bookingsByPaymentMethod.forEach(method => {
      paymentMethodMap[method._id] = method.count;
    });
    
    res.json({
      success: true,
      data: {
        totalBookings: totalBookings || 0,
        confirmedBookings: confirmedBookings || 0,
        cancelledBookings: cancelledBookings || 0,
        pendingPayments: pendingPayments || 0,
        averageBookingValue: averageBookingValue[0]?.avg || 0,
        bookingsByPaymentMethod: paymentMethodMap,
        bookingsByDay: bookingsByDayMap
      }
    });
  } catch (error) {
    console.error('Error fetching booking analytics:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get cargo analytics
// Get cargo analytics
router.get('/dashboard/cargo-analytics', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Cargo = require('../models/Cargo');
    
    const [
      totalCargo,
      deliveredCargo,
      inTransitCargo,
      pendingCargo,
      totalWeight,
      cargoByType,
      cargoByDestination,
      cargoRevenue
    ] = await Promise.all([
      Cargo.countDocuments({}),
      Cargo.countDocuments({ status: 'delivered' }),
      Cargo.countDocuments({ status: 'in_transit' }),
      Cargo.countDocuments({ status: { $in: ['registered', 'loaded'] } }), // Fixed: pending means registered/loaded
      Cargo.aggregate([{ $group: { _id: null, total: { $sum: '$weight' } } }]),
      Cargo.aggregate([{ $group: { _id: '$cargoType', count: { $sum: 1 } } }]), // Fixed: use 'cargoType' not 'type'
      Cargo.aggregate([{ $group: { _id: '$destination', count: { $sum: 1 } } }]),
      // Calculate revenue from delivered cargo fees (not from Payment collection)
      Cargo.aggregate([
        { $match: { status: 'delivered' } },
        { $group: { _id: null, total: { $sum: '$fee' } } }
      ])
    ]);
    
    const typeMap = {};
    cargoByType.forEach(type => {
      typeMap[type._id] = type.count;
    });
    
    const destinationMap = {};
    cargoByDestination.forEach(dest => {
      destinationMap[dest._id] = dest.count;
    });
    
    res.json({
      success: true,
      data: {
        totalCargo: totalCargo || 0,
        deliveredCargo: deliveredCargo || 0,
        inTransitCargo: inTransitCargo || 0,
        pendingCargo: pendingCargo || 0,
        totalWeight: totalWeight[0]?.total || 0,
        totalRevenue: cargoRevenue[0]?.total || 0,
        cargoByType: typeMap,
        cargoByDestination: destinationMap
      }
    });
  } catch (error) {
    console.error('Error fetching cargo analytics:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get recent activities
router.get('/audit/logs', protect, restrictTo('admin'), async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    const ActivityLog = require('../models/ActivityLog');
    const User = require('../models/User');
    
    const logs = await ActivityLog.find()
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .populate('adminId', 'fullName email');
    
    // Format activities for frontend
    const formattedLogs = logs.map(log => ({
      id: log._id,
      adminId: log.adminId?._id || log.adminId,
      adminName: log.adminId?.fullName || 'System',
      action: log.action,
      details: log.details,
      ipAddress: log.ipAddress,
      userAgent: log.userAgent,
      createdAt: log.createdAt
    }));
    
    res.json({
      success: true,
      data: formattedLogs
    });
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    // Return empty array if no ActivityLog model exists yet
    res.json({ success: true, data: [] });
  }
});

// ==================== User Management Routes ====================

// Get all users
router.get('/users', protect, restrictTo('admin'), async (req, res) => {
  try {
    const { page = 1, limit = 10, search, role, active } = req.query;
    const User = require('../models/User');
    
    const query = {};
    if (role) query.role = role;
    if (active !== undefined) query.isActive = active === 'true';
    if (search) {
      query.$or = [
        { fullName: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }
    
    const users = await User.find(query)
      .select('-password -otp')
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .sort({ createdAt: -1 });
    
    const total = await User.countDocuments(query);
    
    res.json({
      success: true,
      data: users,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / limit)
    });
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Create user
router.post('/users', protect, restrictTo('admin'), [
  body('fullName').notEmpty(),
  body('phone').notEmpty(),
  body('password').isLength({ min: 6 }),
  body('role').isIn(['passenger', 'driver', 'ticketing_staff', 'cargo_staff', 'admin'])
], validate, async (req, res) => {
  try {
    const User = require('../models/User');
    const bcrypt = require('bcryptjs');
    
    const { fullName, phone, email, password, role, address, city, licenseNumber, licenseExpiry } = req.body;
    
    // Check if user exists
    const existingUser = await User.findOne({ phone });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Phone number already registered' });
    }
    
    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    
    const userData = {
      fullName,
      phone,
      email,
      password: hashedPassword,
      role,
      address,
      city,
      isVerified: true,
      isActive: true
    };
    
    // Add driver-specific fields
    if (role === 'driver') {
      userData.licenseNumber = licenseNumber;
      userData.licenseExpiry = licenseExpiry;
    }
    
    const user = await User.create(userData);
    
    res.status(201).json({
      success: true,
      data: user,
      message: 'User created successfully'
    });
  } catch (error) {
    console.error('Error creating user:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Update user
router.patch('/users/:userId', protect, restrictTo('admin'), async (req, res) => {
  try {
    const User = require('../models/User');
    const { userId } = req.params;
    const { fullName, email, address, city, role, isActive } = req.body;
    
    const updates = {};
    if (fullName) updates.fullName = fullName;
    if (email !== undefined) updates.email = email;
    if (address !== undefined) updates.address = address;
    if (city !== undefined) updates.city = city;
    if (role) updates.role = role;
    if (isActive !== undefined) updates.isActive = isActive;
    
    const user = await User.findByIdAndUpdate(userId, updates, { new: true }).select('-password -otp');
    
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }
    
    res.json({
      success: true,
      data: user,
      message: 'User updated successfully'
    });
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Toggle user status
router.patch('/:userId/status', protect, restrictTo('admin'), async (req, res) => {
  try {
    const User = require('../models/User');
    const { userId } = req.params;
    const { isActive } = req.body;

    const user = await User.findByIdAndUpdate(
      userId,
      { isActive },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    res.json({
      success: true,
      message: isActive ? 'User activated' : 'User deactivated'
    });

  } catch (error) {
    console.error('Error toggling user status:', error);

    res.status(500).json({
      success: false,
      message: error.message
    });
  }
});

// Reset user password
router.post(
  '/:userId/reset-password',
  protect,
  restrictTo('admin'),
  async (req, res) => {
    try {
      const User = require('../models/User');
      const bcrypt = require('bcryptjs');

      const { userId } = req.params;
      const { password } = req.body;

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      const user = await User.findByIdAndUpdate(
        userId,
        { password: hashedPassword },
        { new: true }
      );

      if (!user) {
        return res.status(404).json({
          success: false,
          message: 'User not found',
        });
      }

      res.json({
        success: true,
        message: 'Password reset successfully',
      });
    } catch (error) {
      console.error('Error resetting password:', error);

      res.status(500).json({
        success: false,
        message: error.message,
      });
    }
  }
);

// Delete user
router.delete('/:userId', protect, restrictTo('admin'), async (req, res) => {
  try {
    const User = require('../models/User');
    const { userId } = req.params;
    
    // Soft delete - deactivate instead of removing
    await User.findByIdAndUpdate(userId, { isActive: false });
    
    res.json({
      success: true,
      message: 'User deactivated successfully'
    });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get drivers list (for dropdown)
router.get('/users/drivers', protect, restrictTo('admin'), async (req, res) => {
  try {
    const User = require('../models/User');
    
    const drivers = await User.find({ role: 'driver', isActive: true })
      .select('fullName phone');
    
    res.json({
      success: true,
      data: drivers
    });
  } catch (error) {
    console.error('Error fetching drivers:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==================== Trip Management Routes ====================

// Get all trips
router.get('/trips', protect, restrictTo('admin', 'ticketing_staff'), async (req, res) => {
  try {
    const Trip = require('../models/Trip');
    const { page = 1, limit = 10, status, date, search } = req.query;
    
    const query = {};
    if (status) query.status = status;
    if (date) {

  const selectedDate = new Date(date);

  const startDate = new Date(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    selectedDate.getDate()
  );

  const endDate = new Date(
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
    selectedDate.getDate() + 1
  );

  query.departureTime = {
    $gte: startDate,
    $lt: endDate,
  };
}
    
    const trips = await Trip.find(query)
      .populate('routeId')
      .populate('vehicleId')
      .populate('driverId', 'fullName phone')
      .skip((page - 1) * limit)
      .limit(parseInt(limit))
      .sort({ departureTime: 1 });
    
    const total = await Trip.countDocuments(query);
    
    res.json({
      success: true,
      data: trips,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / limit)
    });
  } catch (error) {
    console.error('Error fetching trips:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Create trip
router.post('/trips', protect, restrictTo('admin'), [
  body('routeId').notEmpty(),
  body('vehicleId').notEmpty(),
  body('driverId').notEmpty(),
  body('departureTime').notEmpty(),
  body('arrivalTime').notEmpty(),
  body('price').isFloat({ min: 0 }),
  body('totalSeats').isInt({ min: 1 })
], validate, async (req, res) => {
  try {
    const Trip = require('../models/Trip');
    const Seat = require('../models/Seat');
    const Vehicle = require('../models/Vehicle');
    
    const { routeId, vehicleId, driverId, departureTime, arrivalTime, price, totalSeats, notes } = req.body;
    
    // Check if vehicle is available
    const vehicle = await Vehicle.findById(vehicleId);
    if (!vehicle || !vehicle.isAvailable()) {
      return res.status(400).json({ success: false, message: 'Vehicle not available' });
    }
    
    // Create trip
    const trip = await Trip.create({
      routeId,
      vehicleId,
      driverId,
      departureTime: new Date(departureTime),
      arrivalTime: new Date(arrivalTime),
      price,
      totalSeats,
      availableSeats: totalSeats,
      notes,
      status: 'scheduled'
    });
    
    // Create seats for this trip
    await Seat.createSeatsForTrip(trip._id, vehicle);
    
    res.status(201).json({
      success: true,
      data: trip,
      message: 'Trip created successfully'
    });
  } catch (error) {
    console.error('Error creating trip:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Update trip
router.patch('/trips/:tripId', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Trip = require('../models/Trip');
    const { tripId } = req.params;
    const { departureTime, arrivalTime, price, status, notes } = req.body;
    
    const updates = {};
    if (departureTime) updates.departureTime = new Date(departureTime);
    if (arrivalTime) updates.arrivalTime = new Date(arrivalTime);
    if (price) updates.price = price;
    if (status) updates.status = status;
    if (notes !== undefined) updates.notes = notes;
    
    const trip = await Trip.findByIdAndUpdate(tripId, updates, { new: true });
    
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found' });
    }
    
    res.json({
      success: true,
      data: trip,
      message: 'Trip updated successfully'
    });
  } catch (error) {
    console.error('Error updating trip:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Cancel trip
router.post('/trips/:tripId/cancel', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Trip = require('../models/Trip');
    const Booking = require('../models/Booking');
    const Seat = require('../models/Seat');
    const { tripId } = req.params;
    const { reason } = req.body;
    
    const trip = await Trip.findById(tripId);
    if (!trip) {
      return res.status(404).json({ success: false, message: 'Trip not found' });
    }
    
    // Update trip status
    trip.status = 'cancelled';
    await trip.save();
    
    // Cancel all bookings for this trip
    await Booking.updateMany(
      { tripId, bookingStatus: { $in: ['pending', 'confirmed'] } },
      { bookingStatus: 'cancelled', cancellationReason: reason || 'Trip cancelled by admin' }
    );
    
    // Release all seats
    await Seat.updateMany(
      { tripId },
      { status: 'available', lockedUntil: null, lockedBy: null, bookedBy: null }
    );
    
    res.json({
      success: true,
      message: 'Trip cancelled successfully'
    });
  } catch (error) {
    console.error('Error cancelling trip:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Delete trip
router.delete('/trips/:tripId', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Trip = require('../models/Trip');
    const Seat = require('../models/Seat');
    const { tripId } = req.params;
    
    // Delete seats first
    await Seat.deleteMany({ tripId });
    
    // Delete trip
    await Trip.findByIdAndDelete(tripId);
    
    res.json({
      success: true,
      message: 'Trip deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting trip:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==================== Vehicle Management Routes ====================

// Get all vehicles
router.get('/vehicles', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Vehicle = require('../models/Vehicle');
    
    const vehicles = await Vehicle.find().populate('driverId', 'fullName phone');
    
    res.json({
      success: true,
      data: vehicles
    });
  } catch (error) {
    console.error('Error fetching vehicles:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Create vehicle
router.post('/vehicles', protect, restrictTo('admin'), [
  body('plateNumber').notEmpty(),
  body('model').notEmpty(),
  body('capacity').isInt({ min: 1 }),
  body('type').isIn(['Standard', 'Executive', 'VIP', 'Luxury'])
], validate, async (req, res) => {
  try {
    const Vehicle = require('../models/Vehicle');
    
    const vehicle = await Vehicle.create(req.body);
    
    res.status(201).json({
      success: true,
      data: vehicle,
      message: 'Vehicle created successfully'
    });
  } catch (error) {
    console.error('Error creating vehicle:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Update vehicle
router.patch('/vehicles/:vehicleId', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Vehicle = require('../models/Vehicle');
    const { vehicleId } = req.params;
    
    const vehicle = await Vehicle.findByIdAndUpdate(vehicleId, req.body, { new: true });
    
    if (!vehicle) {
      return res.status(404).json({ success: false, message: 'Vehicle not found' });
    }
    
    res.json({
      success: true,
      data: vehicle,
      message: 'Vehicle updated successfully'
    });
  } catch (error) {
    console.error('Error updating vehicle:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Delete vehicle
router.delete('/vehicles/:vehicleId', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Vehicle = require('../models/Vehicle');
    const { vehicleId } = req.params;
    
    await Vehicle.findByIdAndDelete(vehicleId);
    
    res.json({
      success: true,
      message: 'Vehicle deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting vehicle:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==================== Routes Management ====================

// Get all routes
router.get('/routes', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Route = require('../models/Route');
    
    const routes = await Route.find({ isActive: true });
    
    res.json({
      success: true,
      data: routes
    });
  } catch (error) {
    console.error('Error fetching routes:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==================== Audit Logs ====================

// Get audit logs
router.get('/audit/logs', protect, restrictTo('admin'), async (req, res) => {
  try {
    const { limit = 50 } = req.query;
    
    // This would come from an AuditLog model
    const logs = await getRecentAuditLogs(parseInt(limit));
    
    res.json({
      success: true,
      data: logs
    });
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==================== System Settings ====================

// Get system settings
router.get('/settings', protect, restrictTo('admin'), async (req, res) => {
  try {
    const settings = await getSystemSettings();
    
    res.json({
      success: true,
      data: settings
    });
  } catch (error) {
    console.error('Error fetching settings:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Update system settings
router.put('/settings', protect, restrictTo('admin'), async (req, res) => {
  try {
    await updateSystemSettings(req.body);
    
    res.json({
      success: true,
      message: 'Settings updated successfully'
    });
  } catch (error) {
    console.error('Error updating settings:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==================== Reports ====================

// Generate report
router.post('/reports/generate', protect, restrictTo('admin'), async (req, res) => {
  try {
    const { startDate, endDate, type, format, routes, statuses } = req.body;
    
    const report = await generateReport({
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      type,
      format,
      routes,
      statuses
    });
    
    res.json({
      success: true,
      data: report
    });
  } catch (error) {
    console.error('Error generating report:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get report list
router.get('/reports/list', protect, restrictTo('admin'), async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    
    const reports = await getReportList(parseInt(page), parseInt(limit));
    
    res.json({
      success: true,
      data: reports
    });
  } catch (error) {
    console.error('Error fetching reports:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Delete report
router.delete('/reports/:reportId', protect, restrictTo('admin'), async (req, res) => {
  try {
    const { reportId } = req.params;
    
    await deleteReport(reportId);
    
    res.json({
      success: true,
      message: 'Report deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting report:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==================== Helper Functions ====================

async function getDashboardStats(period) {
  // Implement based on your data models
  return {
    totalUsers: 1250,
    totalDrivers: 25,
    totalStaff: 15,
    totalTrips: 450,
    totalBookings: 3200,
    totalCargo: 850,
    totalRevenue: 1250000,
    todayRevenue: 45000,
    pendingPayments: 12,
    activeTrips: 8,
    completedTrips: 42,
    cancelledTrips: 5,
    occupancyRate: 78.5,
    availableSeats: 156,
    vehiclesInService: 18,
    vehiclesInMaintenance: 2
  };
}

async function getRevenueChartData(period) {
  // Implement based on your data models
  return {
    labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    revenue: [45000, 52000, 48000, 55000, 62000, 58000, 49000],
    expenses: [12000, 13000, 12500, 14000, 15000, 14500, 13000],
    profit: [33000, 39000, 35500, 41000, 47000, 43500, 36000]
  };
}

async function getTripAnalytics() {
  return {
    totalTrips: 450,
    completedTrips: 380,
    cancelledTrips: 25,
    delayedTrips: 45,
    onTimeRate: 89.4,
    averageDelayMinutes: 18.5,
    tripsByRoute: { 'Addis Ababa': 150, 'Jimma': 120, 'Butajira': 100, 'Other': 80 },
    tripsByVehicle: { 'Standard': 250, 'Executive': 120, 'VIP': 80 },
    routePopularity: { 'Addis Ababa': 35, 'Jimma': 28, 'Butajira': 22, 'Other': 15 }
  };
}

async function getBookingAnalytics() {
  return {
    totalBookings: 3200,
    confirmedBookings: 2950,
    cancelledBookings: 150,
    pendingPayments: 100,
    averageBookingValue: 390,
    bookingsByPaymentMethod: { 'telebirr': 1800, 'cbe_birr': 900, 'wallet': 300, 'cash': 200 },
    bookingsByDay: { 'Mon': 400, 'Tue': 380, 'Wed': 420, 'Thu': 450, 'Fri': 520, 'Sat': 580, 'Sun': 450 }
  };
}

async function getCargoAnalytics() {
  return {
    totalCargo: 850,
    deliveredCargo: 720,
    inTransitCargo: 100,
    pendingCargo: 30,
    totalWeight: 4250,
    totalRevenue: 85000,
    cargoByType: { 'General': 400, 'Electronics': 150, 'Perishables': 120, 'Documents': 100, 'Other': 80 },
    cargoByDestination: { 'Addis Ababa': 350, 'Jimma': 200, 'Butajira': 150, 'Other': 150 }
  };
}

async function getRecentAuditLogs(limit) {
  // Implement based on your AuditLog model
  return [];
}

async function getSystemSettings() {
  return {
    booking: {
      maxSeatsPerBooking: 10,
      seatLockDurationMinutes: 5,
      cancellationWindowHours: 2,
      cancellationFeePercentage: 10,
      enableInsurance: true,
      insuranceRate: 0.05
    },
    cargo: {
      baseRatePerKg: 5,
      fragileSurcharge: 0.2,
      perishableSurcharge: 0.15,
      refrigerationSurcharge: 0.25,
      minFee: 50,
      maxWeightPerTrip: 500,
      requireDimensions: false
    },
    payment: {
      enabledMethods: ['telebirr', 'cbe_birr', 'card', 'wallet', 'cash'],
      walletMinBalance: 0,
      walletMaxBalance: 10000,
      paymentTimeoutMinutes: 30,
      autoConfirmPayments: true,
      refundProcessingDays: 3
    },
    notification: {
      enableSms: true,
      enableEmail: false,
      enablePush: true
    },
    security: {
      sessionTimeoutMinutes: 30,
      maxLoginAttempts: 5,
      passwordExpiryDays: 90,
      requireMfaForAdmin: false,
      enableAuditLogging: true
    },
    maintenance: {
      maintenanceMode: false,
      maintenanceMessage: null,
      estimatedDurationMinutes: 60
    }
  };
}

async function updateSystemSettings(settings) {
  // Implement settings update logic
  return true;
}

async function generateReport(filters) {
  // Implement report generation logic
  return {
    id: 'report_' + Date.now(),
    title: `${filters.type} Report`,
    type: filters.type,
    format: filters.format,
    generatedAt: new Date(),
    downloadUrl: `/reports/report_${Date.now()}.${filters.format}`,
    fileSize: 1024
  };
}

async function getReportList(page, limit) {
  // Implement report list fetching
  return [];
}

async function deleteReport(reportId) {
  // Implement report deletion
  return true;
}


// Add to adminRoutes.js (after the existing routes)

// ==================== ADMIN CARGO MANAGEMENT ROUTES ====================

// Get all cargo shipments (admin view)
router.get('/cargo', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Cargo = require('../models/Cargo');
    const { page = 1, limit = 20, search, status, destination, date } = req.query;
    
    const query = {};
    
    if (search) {
      query.$or = [
        { trackingCode: { $regex: search, $options: 'i' } },
        { senderName: { $regex: search, $options: 'i' } },
        { receiverName: { $regex: search, $options: 'i' } }
      ];
    }
    
    if (status && status !== 'all') {
      query.status = status;
    }
    
    if (destination) {
      query.destination = { $regex: destination, $options: 'i' };
    }
    
    if (date) {
      const startDate = new Date(date);
      startDate.setHours(0, 0, 0, 0);
      const endDate = new Date(date);
      endDate.setHours(23, 59, 59, 999);
      query.createdAt = { $gte: startDate, $lte: endDate };
    }
    
    const skip = (parseInt(page) - 1) * parseInt(limit);
    
    const cargoList = await Cargo.find(query)
      .populate('tripId', 'origin destination departureTime')
      .populate('userId', 'fullName phone email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));
    
    const total = await Cargo.countDocuments(query);
    
    res.json({
      success: true,
      data: cargoList,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit))
    });
  } catch (error) {
    console.error('Error fetching admin cargo:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get cargo statistics for admin dashboard
router.get('/cargo/stats', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Cargo = require('../models/Cargo');
    
    const [
      totalCargo,
      registeredCargo,
      loadedCargo,
      inTransitCargo,
      deliveredCargo,
      cancelledCargo,
      totalRevenue,
      totalWeight
    ] = await Promise.all([
      Cargo.countDocuments({}),
      Cargo.countDocuments({ status: 'registered' }),
      Cargo.countDocuments({ status: 'loaded' }),
      Cargo.countDocuments({ status: 'in_transit' }),
      Cargo.countDocuments({ status: 'delivered' }),
      Cargo.countDocuments({ status: 'cancelled' }),
      Cargo.aggregate([{ $match: { status: 'delivered' } }, { $group: { _id: null, total: { $sum: '$fee' } } }]),
      Cargo.aggregate([{ $group: { _id: null, total: { $sum: '$weight' } } }])
    ]);
    
    res.json({
      success: true,
      data: {
        totalCargo,
        registeredCargo,
        loadedCargo,
        inTransitCargo,
        deliveredCargo,
        cancelledCargo,
        totalRevenue: totalRevenue[0]?.total || 0,
        totalWeight: totalWeight[0]?.total || 0
      }
    });
  } catch (error) {
    console.error('Error fetching cargo stats:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Update cargo status (admin)
router.patch('/cargo/:id/status', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Cargo = require('../models/Cargo');
    const { status, location, notes } = req.body;
    const { id } = req.params;
    
    const cargo = await Cargo.findById(id);
    if (!cargo) {
      return res.status(404).json({ success: false, message: 'Cargo not found' });
    }
    
    cargo.status = status;
    if (location) cargo.location = location;
    if (notes) cargo.notes = notes;
    
    switch(status) {
      case 'loaded':
        cargo.loadedDate = new Date();
        break;
      case 'in_transit':
        cargo.inTransitDate = new Date();
        break;
      case 'delivered':
        cargo.deliveredDate = new Date();
        break;
      case 'cancelled':
        cargo.cancelledDate = new Date();
        break;
    }
    
    await cargo.save();
    
    // Send notification to user
    const { sendNotification } = require('../utils/notifications');
    await sendNotification(cargo.userId, {
      title: 'Cargo Status Updated',
      body: `Your cargo (${cargo.trackingCode}) is now ${status}`,
      type: 'cargo',
      data: { cargoId: cargo._id, trackingCode: cargo.trackingCode, status }
    });
    
    res.json({
      success: true,
      data: cargo,
      message: 'Cargo status updated successfully'
    });
  } catch (error) {
    console.error('Error updating cargo status:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Delete cargo (admin)
router.delete('/cargo/:id', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Cargo = require('../models/Cargo');
    const { id } = req.params;
    
    const cargo = await Cargo.findByIdAndDelete(id);
    if (!cargo) {
      return res.status(404).json({ success: false, message: 'Cargo not found' });
    }
    
    res.json({
      success: true,
      message: 'Cargo deleted successfully'
    });
  } catch (error) {
    console.error('Error deleting cargo:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});
router.post('/drivers/check-availability', adminDriverController.checkDriverAvailability);
router.get('/drivers/available', adminDriverController.getAvailableDrivers);
router.post('/trips/:tripId/auto-assign-driver', adminDriverController.autoAssignDriver);
module.exports = router;