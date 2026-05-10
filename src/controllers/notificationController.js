const Notification = require('../models/Notification');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

// @desc    Get all notifications
// @route   GET /api/notifications/all
// @access  Private
exports.getAllNotifications = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const skip = (page - 1) * limit;
  const type = req.query.type;

  const query = { userId: req.user.id };
  if (type && type !== 'all') {
    query.type = type;
  }

  const notifications = await Notification.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  const total = await Notification.countDocuments(query);
  const unreadCount = await Notification.countDocuments({ 
    userId: req.user.id, 
    isRead: false 
  });

  res.status(200).json({
    success: true,
    data: notifications,
    meta: {
      unreadCount,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    }
  });
});

// @desc    Get unread notifications
// @route   GET /api/notifications/unread
// @access  Private
exports.getUnreadNotifications = catchAsync(async (req, res, next) => {
  const notifications = await Notification.find({
    userId: req.user.id,
    isRead: false
  })
    .sort({ createdAt: -1 })
    .lean();

  res.status(200).json({
    success: true,
    data: notifications
  });
});

// @desc    Get unread count
// @route   GET /api/notifications/unread/count
// @access  Private
exports.getUnreadCount = catchAsync(async (req, res, next) => {
  const count = await Notification.countDocuments({
    userId: req.user.id,
    isRead: false
  });

  res.status(200).json({
    success: true,
    data: { count }
  });
});

// @desc    Mark notification as read
// @route   PATCH /api/notifications/mark-read/:id
// @access  Private
exports.markAsRead = catchAsync(async (req, res, next) => {
  const notification = await Notification.findById(req.params.id);

  if (!notification) {
    return next(new AppError('Notification not found', 404));
  }

  if (notification.userId.toString() !== req.user.id) {
    return next(new AppError('Not authorized', 403));
  }

  notification.markAsRead();
  await notification.save();

  res.status(200).json({
    success: true,
    message: 'Notification marked as read'
  });
});

// @desc    Mark all notifications as read
// @route   PATCH /api/notifications/mark-all-read
// @access  Private
exports.markAllAsRead = catchAsync(async (req, res, next) => {
  await Notification.updateMany(
    { userId: req.user.id, isRead: false },
    { isRead: true, readAt: new Date() }
  );

  res.status(200).json({
    success: true,
    message: 'All notifications marked as read'
  });
});

// @desc    Delete notification
// @route   DELETE /api/notifications/:id
// @access  Private
exports.deleteNotification = catchAsync(async (req, res, next) => {
  const notification = await Notification.findById(req.params.id);

  if (!notification) {
    return next(new AppError('Notification not found', 404));
  }

  if (notification.userId.toString() !== req.user.id) {
    return next(new AppError('Not authorized', 403));
  }

  await notification.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Notification deleted'
  });
});

// @desc    Delete all notifications
// @route   DELETE /api/notifications/all
// @access  Private
exports.deleteAllNotifications = catchAsync(async (req, res, next) => {
  await Notification.deleteMany({ userId: req.user.id });

  res.status(200).json({
    success: true,
    message: 'All notifications deleted'
  });
});

// @desc    Get notification settings
// @route   GET /api/notifications/settings
// @access  Private
exports.getNotificationSettings = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id).select('metadata');

  const defaultSettings = {
    pushEnabled: true,
    emailEnabled: false,
    smsEnabled: false,
    typeSettings: {
      booking: true,
      payment: true,
      trip: true,
      cargo: true,
      promo: false,
      system: true
    }
  };

  const settings = user.metadata?.notificationSettings || defaultSettings;

  res.status(200).json({
    success: true,
    data: settings
  });
});

// @desc    Update notification settings
// @route   PUT /api/notifications/settings
// @access  Private
exports.updateNotificationSettings = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id);

  user.metadata = user.metadata || {};
  user.metadata.notificationSettings = req.body;
  await user.save();

  res.status(200).json({
    success: true,
    data: req.body,
    message: 'Notification settings updated'
  });
});

// @desc    Register push token
// @route   POST /api/notifications/register-token
// @access  Private
exports.registerPushToken = catchAsync(async (req, res, next) => {
  const { token, deviceType } = req.body;

  const user = await User.findById(req.user.id);

  user.metadata = user.metadata || {};
  user.metadata.pushTokens = user.metadata.pushTokens || [];
  
  // Remove old token if exists
  user.metadata.pushTokens = user.metadata.pushTokens.filter(t => t.token !== token);
  
  // Add new token
  user.metadata.pushTokens.push({
    token,
    deviceType,
    createdAt: new Date()
  });

  await user.save();

  res.status(200).json({
    success: true,
    message: 'Push token registered'
  });
});

// @desc    Unregister push token
// @route   POST /api/notifications/unregister-token
// @access  Private
exports.unregisterPushToken = catchAsync(async (req, res, next) => {
  const { token } = req.body;

  const user = await User.findById(req.user.id);

  if (user.metadata?.pushTokens) {
    user.metadata.pushTokens = user.metadata.pushTokens.filter(t => t.token !== token);
    await user.save();
  }

  res.status(200).json({
    success: true,
    message: 'Push token unregistered'
  });
});

// In notificationController.js - Add this if missing

// @desc    Get driver notifications
// @route   GET /api/driver/notifications
// @access  Private/Driver
exports.getDriverNotifications = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const skip = (page - 1) * limit;

  console.log('🔔 Fetching notifications for driver:', req.user.id);

  // Get notifications for this driver
  const notifications = await Notification.find({ 
    userId: req.user.id 
  })
  .sort({ createdAt: -1 })
  .skip(skip)
  .limit(limit)
  .lean();

  const total = await Notification.countDocuments({ 
    userId: req.user.id 
  });

  console.log(`✅ Found ${notifications.length} notifications out of ${total}`);

  // If no notifications, create a welcome notification
  if (total === 0 && page === 1) {
    console.log('📝 Creating welcome notification for new driver');
    
    const welcomeNotification = await Notification.create({
      userId: req.user.id,
      title: 'Welcome to Menahariya!',
      body: 'Thank you for joining our driver team. You can now receive trip assignments.',
      type: 'system_alert',
      isRead: false,
      createdAt: new Date(),
      priority: 'normal'
    });
    
    notifications.push(welcomeNotification);
    
    // Update total
    const newTotal = await Notification.countDocuments({ userId: req.user.id });
    
    return res.status(200).json({
      success: true,
      data: notifications,
      pagination: {
        page: page,
        limit: limit,
        total: newTotal,
        pages: Math.ceil(newTotal / limit)
      }
    });
  }

  res.status(200).json({
    success: true,
    data: notifications,
    pagination: {
      page: page,
      limit: limit,
      total: total,
      pages: Math.ceil(total / limit)
    }
  });
});

// @desc    Get unread count for driver
// @route   GET /api/driver/notifications/unread-count
// @access  Private/Driver
exports.getDriverUnreadCount = catchAsync(async (req, res, next) => {
  const count = await Notification.countDocuments({
    userId: req.user.id,
    isRead: false
  });

  console.log(`🔔 Unread count for driver ${req.user.id}: ${count}`);

  res.status(200).json({
    success: true,
    count: count
  });
});

// @desc    Send notification to users (Admin only)
// @route   POST /api/admin/notifications/send
// @access  Private/Admin
exports.sendAdminNotification = catchAsync(async (req, res, next) => {
  const { title, body, type, priority, target, userIds } = req.body;

  if (!title || !body) {
    return next(new AppError('Title and body are required', 400));
  }

  // Build query based on target audience
  let query = {};
  
  switch (target) {
    case 'passengers':
      query = { role: 'passenger', isActive: true };
      break;
    case 'drivers':
      query = { role: 'driver', isActive: true };
      break;
    case 'staff':
      query = { role: { $in: ['ticketing_staff', 'cargo_staff'] }, isActive: true };
      break;
    case 'specific':
      if (userIds && userIds.length > 0) {
        const ids = userIds.split(',').map(id => id.trim());
        query = { _id: { $in: ids }, isActive: true };
      } else {
        return next(new AppError('Please provide user IDs for specific target', 400));
      }
      break;
    case 'all':
    default:
      query = { isActive: true };
      break;
  }

  // Find all users matching the query
  const User = require('../models/User');
  const users = await User.find(query).select('_id');
  
  if (users.length === 0) {
    return next(new AppError('No users found for the selected target', 404));
  }

  // Create notifications for all users
  const notifications = users.map(user => ({
    userId: user._id,
    title,
    body,
    type: type || 'system',
    priority: priority || 'normal',
    isRead: false,
    data: { sentBy: req.user.id, sentAt: new Date() }
  }));

  const created = await Notification.insertMany(notifications);

  // Emit socket events for real-time notifications
  const io = req.app.get('io');
  users.forEach(user => {
    io.to(`user:${user._id}`).emit('new_notification', {
      title,
      body,
      type: type || 'system',
      priority: priority || 'normal',
      createdAt: new Date()
    });
  });

  res.status(201).json({
    success: true,
    message: `Notification sent to ${created.length} user(s)`,
    data: {
      recipients: created.length,
      target: target
    }
  });
});

// @desc    Get all notifications (Admin view)
// @route   GET /api/admin/notifications/all
// @access  Private/Admin
exports.getAllNotificationsAdmin = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const skip = (page - 1) * limit;
  const type = req.query.type;
  const search = req.query.search;

  let query = {};
  
  if (type && type !== 'all' && type !== '') {
    query.type = type;
  }
  
  if (search) {
    query.$or = [
      { title: { $regex: search, $options: 'i' } },
      { body: { $regex: search, $options: 'i' } }
    ];
  }

  const notifications = await Notification.find(query)
    .populate('userId', 'fullName phone email role')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const total = await Notification.countDocuments(query);

  res.status(200).json({
    success: true,
    data: notifications,
    total: total,
    page: page,
    pages: Math.ceil(total / limit)
  });
});

// @desc    Delete notification (Admin)
// @route   DELETE /api/admin/notifications/:id
// @access  Private/Admin
exports.deleteNotificationAdmin = catchAsync(async (req, res, next) => {
  const notification = await Notification.findById(req.params.id);

  if (!notification) {
    return next(new AppError('Notification not found', 404));
  }

  await notification.deleteOne();

  res.status(200).json({
    success: true,
    message: 'Notification deleted successfully'
  });
});
// @desc    Mark all driver notifications as read
// @route   PATCH /api/driver/notifications/mark-all-read
// @access  Private (Driver only)
exports.markAllDriverNotificationsAsRead = catchAsync(async (req, res, next) => {
  await Notification.updateMany(
    { 
      userId: req.user.id, 
      isRead: false,
      type: { $in: ['trip_assigned', 'trip_update', 'system_alert'] }
    },
    { isRead: true, readAt: new Date() }
  );

  res.status(200).json({
    success: true,
    message: 'All driver notifications marked as read'
  });
});