// src/routes/driverRoutes.js

const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const driverController = require('../controllers/driverController');
const notificationController = require('../controllers/notificationController');
const driverAvailabilityController = require('../controllers/driverAvailabilityController');
const { protect, restrictTo } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const { uploadMultiple } = require('../middleware/upload');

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

// ==================== APPLY AUTH MIDDLEWARE ====================
router.use(protect);
router.use(restrictTo('driver'));

// ==================== DRIVER DASHBOARD ====================
router.get('/today-stats', driverController.getTodayStats);
router.get('/current-trip', driverController.getCurrentTrip);
router.get('/assigned-trips', driverController.getAssignedTrips);

// ==================== STATISTICS ====================
router.get('/stats', driverController.getDriverStats);

// ==================== NOTIFICATION ROUTES ====================
router.get('/notifications', notificationController.getDriverNotifications);
router.get('/notifications/unread-count', notificationController.getUnreadCount);

// ==================== TRIP MANAGEMENT ====================
router.get('/trips', driverController.getDriverTrips);
router.get('/trip/:tripId', driverController.getTripDetails);
router.patch('/trip/:tripId/status', driverController.updateTripStatus);

// ==================== AVAILABILITY SETTINGS ====================
router.get('/availability-settings', driverAvailabilityController.getAvailabilitySettings);
router.post('/availability-settings', driverAvailabilityController.updateAvailabilitySettings);
router.post('/update-status', updateDriverStatusValidation, validate, driverAvailabilityController.updateDriverStatus);

// ==================== BOARDING MANAGEMENT ====================
router.get('/boarding-list/:tripId', driverController.getBoardingList);
router.post('/mark-checked-in', markCheckedInValidation, validate, driverController.markPassengerCheckedIn);

// ==================== PASSENGER MANIFEST ====================
router.get('/passenger-list/:tripId', driverController.getPassengerList);

// ==================== CARGO MANAGEMENT ====================
router.get('/cargo-list/:tripId', driverController.getCargoList);
router.post('/mark-cargo-loaded', markCargoLoadedValidation, validate, driverController.markCargoLoaded);
router.post('/update-cargo-status', updateCargoStatusValidation, validate, driverController.updateCargoStatus);

// ==================== INCIDENT REPORTING ====================
router.post('/report-incident', uploadMultiple('attachments', 5), incidentReportValidation, validate, driverController.reportIncident);
router.get('/trips/history', protect, driverController.getTripHistory);
module.exports = router;