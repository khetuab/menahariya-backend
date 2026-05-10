// backend/src/routes/staffRoutes.js
const express = require('express');
const router = express.Router();
const staffController = require('../controllers/staffController');
const { protect, restrictTo } = require('../middleware/auth');

// All staff routes require authentication
router.use(protect);

// ==================== TICKETING STAFF ROUTES ====================
// IMPORTANT: Specific routes MUST come before dynamic routes

// Stats
router.get('/ticketing/stats', restrictTo('ticketing_staff'), staffController.getTicketingStats);

// Trips - specific routes first
router.get('/ticketing/trips/all', restrictTo('ticketing_staff'), staffController.getAllTripsForStaff);
//router.get('/ticketing/trips/upcoming', restrictTo('ticketing_staff'), staffController.getUpcomingTrips);

// Boarding specific routes
router.get('/ticketing/boarding-list/:tripId', restrictTo('ticketing_staff'), staffController.getBoardingListForStaff);
router.post('/ticketing/mark-checked-in', restrictTo('ticketing_staff'), staffController.markPassengerCheckedInStaff);
router.post('/ticketing/validate-ticket', restrictTo('ticketing_staff'), staffController.validateTicketStaff);

// Bookings
router.get('/ticketing/bookings', restrictTo('ticketing_staff'), staffController.getAllBookings);
router.get('/ticketing/bookings/:id', restrictTo('ticketing_staff'), staffController.getBookingDetails);
router.patch('/ticketing/bookings/:id/payment', restrictTo('ticketing_staff'), staffController.updateBookingPayment);
router.post('/ticketing/bookings/:id/cancel', restrictTo('ticketing_staff'), staffController.cancelBooking);

// Dynamic trip route MUST be LAST
router.get('/ticketing/trips/:id', restrictTo('ticketing_staff'), staffController.getTripDetails);

// ==================== CARGO STAFF ROUTES ====================
router.get('/cargo/stats', restrictTo('cargo_staff'), staffController.getCargoStats);
router.get('/cargo/all', restrictTo('cargo_staff'), staffController.getAllCargo);
router.get('/cargo/:id', restrictTo('cargo_staff'), staffController.getCargoDetails);
router.patch('/cargo/:id/status', restrictTo('cargo_staff'), staffController.updateCargoStatus);
router.get('/cargo/:id/receipt', restrictTo('cargo_staff'), staffController.generateReceipt);

module.exports = router;