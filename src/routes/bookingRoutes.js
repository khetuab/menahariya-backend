const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const bookingController = require('../controllers/bookingController');
const { protect, restrictTo } = require('../middleware/auth');
const { validate } = require('../middleware/validation');

// Validation rules
const createBookingValidation = [
  body('tripId').notEmpty().withMessage('Trip ID required'),
  body('seatNumbers').isArray({ min: 1 }).withMessage('At least one seat required'),
  body('passengers').isArray().withMessage('Passenger details required'),
  body('totalAmount').isFloat({ min: 0 }).withMessage('Valid amount required'),
  body('paymentMethod').optional().isIn(['telebirr', 'cbe_birr', 'card', 'cash', 'wallet']),
  body('useWalletBalance').optional().isBoolean(),
  body('insuranceSelected').optional().isBoolean()
];

const cancelBookingValidation = [
  body('bookingId').notEmpty().withMessage('Booking ID required'),
  body('reason').optional()
];

const ticketValidation = [
  body('ticketCode').notEmpty().withMessage('Ticket code required'),
  body('tripId').optional()
];

// ==================== ADMIN BOOKING ROUTES ====================
// These must come BEFORE the /:id route

// Get all bookings (admin)
router.get('/admin/bookings', protect, restrictTo('admin'), bookingController.getAllBookings);

// Update booking status (admin)
router.patch('/admin/bookings/:id/status', protect, restrictTo('admin'), bookingController.updateBookingStatus);

// Update payment status (admin)
router.patch('/admin/bookings/:id/payment', protect, restrictTo('admin'), bookingController.updatePaymentStatus);

// ==================== USER BOOKING ROUTES ====================

// Booking routes
router.post('/create', protect, createBookingValidation, validate, bookingController.createBooking);
router.post('/confirm', protect, body('bookingId').notEmpty(), validate, bookingController.confirmBooking);
router.get('/history', protect, bookingController.getBookingHistory);
router.post('/cancel', protect, cancelBookingValidation, validate, bookingController.cancelBooking);

// Ticket routes
router.get('/tickets/my-tickets', protect, bookingController.getMyTickets);
router.get('/tickets/:id', protect, bookingController.getTicketDetails);
router.post('/tickets/validate', protect, ticketValidation, validate, bookingController.validateTicket);
router.get('/tickets/generate-qr/:id', protect, bookingController.generateQRCode);
router.get('/tickets/download/:id', protect, bookingController.downloadTicket);

// Single booking by ID (must be LAST)
router.get('/:id', protect, bookingController.getBookingDetails);

module.exports = router;