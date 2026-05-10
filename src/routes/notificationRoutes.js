const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const notificationController = require('../controllers/notificationController');
const { protect, restrictTo } = require('../middleware/auth');
const { validate } = require('../middleware/validation');

// Validation rules
const pushTokenValidation = [
  body('token').notEmpty().withMessage('Push token required'),
  body('deviceType').isIn(['android', 'ios', 'web']).withMessage('Valid device type required')
];

const notificationSettingsValidation = [
  body('pushEnabled').optional().isBoolean(),
  body('emailEnabled').optional().isBoolean(),
  body('smsEnabled').optional().isBoolean(),
  body('typeSettings').optional().isObject()
];

router.get('/driver/notifications', 
  protect, 
  restrictTo('driver'), 
  notificationController.getDriverNotifications
);

router.get('/driver/notifications/unread-count', 
  protect, 
  restrictTo('driver'), 
  notificationController.getDriverUnreadCount
);

router.patch('/driver/notifications/mark-all-read', 
  protect, 
  restrictTo('driver'), 
  notificationController.markAllDriverNotificationsAsRead
);

// General notification routes
router.get('/all', protect, notificationController.getAllNotifications);
router.get('/unread', protect, notificationController.getUnreadNotifications);
router.get('/unread/count', protect, notificationController.getUnreadCount);
router.patch('/mark-read/:id', protect, notificationController.markAsRead);
router.patch('/mark-all-read', protect, notificationController.markAllAsRead);
router.delete('/:id', protect, notificationController.deleteNotification);
router.delete('/all', protect, notificationController.deleteAllNotifications);

// Notification settings
router.get('/settings', protect, notificationController.getNotificationSettings);
router.put('/settings', protect, notificationSettingsValidation, validate, notificationController.updateNotificationSettings);

// Push token management
router.post('/register-token', protect, pushTokenValidation, validate, notificationController.registerPushToken);
router.post('/unregister-token', protect, body('token').notEmpty(), validate, notificationController.unregisterPushToken);

// // Driver specific notification routes
// //router.get('/driver/all', protect, restrictTo('driver'), notificationController.getDriverNotifications);
// router.patch('/driver/mark-all-read', protect, restrictTo('driver'), notificationController.markAllDriverNotificationsAsRead);
// // In notificationRoutes.js - Add this route
// router.get('/driver/notifications', protect, restrictTo('driver'), notificationController.getDriverNotifications);
module.exports = router;