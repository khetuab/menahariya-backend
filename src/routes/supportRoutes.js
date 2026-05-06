const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const supportController = require('../controllers/supportController');
const { protect, restrictTo } = require('../middleware/auth');
const { validate } = require('../middleware/validation');

// Validation rules
const contactValidation = [
  body('name').notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Valid email is required'),
  body('subject').notEmpty().withMessage('Subject is required'),
  body('message').notEmpty().withMessage('Message is required'),
];

// Public route
router.post('/contact', contactValidation, validate, supportController.submitSupportRequest);

// Protected routes
router.get('/my-tickets', protect, supportController.getMyTickets);
router.get('/all', protect, restrictTo('admin'), supportController.getAllTickets);
router.patch('/:ticketId/status', protect, restrictTo('admin'), supportController.updateTicketStatus);
// Add these routes
router.post('/:ticketId/reply', protect, supportController.addReply);
router.get('/:ticketId/replies', protect, supportController.getTicketReplies);

module.exports = router;