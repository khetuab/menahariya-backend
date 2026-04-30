const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const paymentController = require('../controllers/paymentController');
const { protect, restrictTo } = require('../middleware/auth');
const { validate } = require('../middleware/validation');

// Validation rules
const initiatePaymentValidation = [
  body('bookingId').notEmpty().withMessage('Booking ID required'),
  body('amount').isFloat({ min: 1 }).withMessage('Valid amount required'),
  body('method').isIn(['telebirr', 'cbe_birr', 'card', 'cash', 'wallet']).withMessage('Invalid payment method'),
  body('paymentDetails').optional()
];

const telebirrValidation = [
  body('bookingId').notEmpty().withMessage('Booking ID required'),
  body('amount').isFloat({ min: 1 }).withMessage('Valid amount required'),
  body('phone').isMobilePhone('any').withMessage('Valid phone number required')
];

const cbeBirrValidation = [
  body('bookingId').notEmpty().withMessage('Booking ID required'),
  body('amount').isFloat({ min: 1 }).withMessage('Valid amount required'),
  body('phone').isMobilePhone('any').withMessage('Valid phone number required')
];

const refundValidation = [
  body('paymentId').notEmpty().withMessage('Payment ID required'),
  body('amount').optional().isFloat({ min: 0 }),
  body('reason').optional()
];

// Payment routes
router.post('/initiate', protect, initiatePaymentValidation, validate, paymentController.initiatePayment);
router.post('/telebirr', protect, telebirrValidation, validate, paymentController.telebirrPayment);
router.post('/cbe', protect, cbeBirrValidation, validate, paymentController.cbeBirrPayment);
router.get('/verify/:id', protect, paymentController.verifyPayment);
router.get('/status/:id', protect, paymentController.getPaymentStatus);
router.get('/methods', paymentController.getPaymentMethods);
router.post('/refund', protect, restrictTo('admin'), refundValidation, validate, paymentController.processRefund);
router.get('/history', protect, paymentController.getPaymentHistory);
// Add to paymentRoutes.js
router.post('/cash', protect, paymentController.processCashPayment);

// Wallet routes
router.get('/wallet/balance', protect, paymentController.getWalletBalance);

module.exports = router;