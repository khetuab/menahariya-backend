const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const driverController = require('../controllers/driverController');
const notificationController = require('../controllers/notificationController'); // Add this import
const { protect, restrictTo } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const { uploadMultiple } = require('../middleware/upload');
const Notification = require('../models/Notification'); // Add this if needed for inline handler

// Validation rules
const markCheckedInValidation = [
  body('tripId').notEmpty().withMessage('Trip ID required'),
  body('passengerId').notEmpty().withMessage('Passenger ID required')
];

const markCargoLoadedValidation = [
  body('cargoId').notEmpty().withMessage('Cargo ID required'),
  body('tripId').notEmpty().withMessage('Trip ID required')
];

const updateCargoStatusValidation = [
  body('cargoId').notEmpty().withMessage('Cargo ID required'),
  body('status').isIn(['registered', 'loaded', 'in_transit', 'delivered', 'cancelled']),
  body('location').optional(),
  body('notes').optional()
];

const updateDriverStatusValidation = [
  body('status').isIn(['online', 'offline']).withMessage('Invalid status')
];

const incidentReportValidation = [
  body('tripId').optional(),
  body('type').notEmpty().withMessage('Incident type required'),
  body('severity').isIn(['low', 'medium', 'high', 'critical']).withMessage('Valid severity required'),
  body('title').notEmpty().withMessage('Title required'),
  body('description').notEmpty().withMessage('Description required'),
  body('location').optional()
];

// ==================== DRIVER DASHBOARD ====================
router.get('/today-stats', protect, restrictTo('driver'), driverController.getTodayStats);
router.get('/current-trip', protect, restrictTo('driver'), driverController.getCurrentTrip);
router.get('/assigned-trips', protect, restrictTo('driver'), driverController.getAssignedTrips);
router.get('/stats', protect, restrictTo('driver'), driverController.getDriverStats);

// ==================== NOTIFICATION ROUTES ====================
// Use notificationController (make sure these methods exist in notificationController)
router.get('/notifications', protect, restrictTo('driver'), notificationController.getDriverNotifications);
router.get('/notifications/unread-count', protect, restrictTo('driver'), notificationController.getUnreadCount);
router.get('/trips', protect, restrictTo('driver'), driverController.getDriverTrips);
// Alternative: Use inline handler if notificationController methods don't exist
// router.get('/notifications/unread-count', protect, restrictTo('driver'), async (req, res) => {
//   const Notification = require('../models/Notification');
//   const count = await Notification.countDocuments({ 
//     userId: req.user.id, 
//     isRead: false,
//     type: { $in: ['trip_assigned', 'trip_update', 'system_alert'] }
//   });
//   res.json({ success: true, data: { count } });
// });

// ==================== BOARDING MANAGEMENT ====================
router.get('/boarding-list/:tripId', protect, restrictTo('driver'), driverController.getBoardingList);
router.post('/mark-checked-in', protect, restrictTo('driver'), markCheckedInValidation, validate, driverController.markPassengerCheckedIn);

// ==================== PASSENGER MANIFEST ====================
router.get('/passenger-list/:tripId', protect, restrictTo('driver'), driverController.getPassengerList);

// ==================== CARGO MANAGEMENT ====================
router.get('/cargo-list/:tripId', protect, restrictTo('driver'), driverController.getCargoList);
router.post('/mark-cargo-loaded', protect, restrictTo('driver'), markCargoLoadedValidation, validate, driverController.markCargoLoaded);
router.post('/update-cargo-status', protect, restrictTo('driver'), updateCargoStatusValidation, validate, driverController.updateCargoStatus);

// ==================== DRIVER STATUS ====================
router.post('/update-status', protect, restrictTo('driver'), updateDriverStatusValidation, validate, driverController.updateDriverStatus);

// ==================== INCIDENT REPORTING ====================
router.post('/report-incident', protect, restrictTo('driver'), uploadMultiple('attachments', 5), incidentReportValidation, validate, driverController.reportIncident);

// ==================== TRIP ROUTES (if needed) ====================
// This endpoint might already exist - avoid duplicate
// router.get('/trips', protect, restrictTo('driver'), driverController.getAssignedTrips);

module.exports = router;