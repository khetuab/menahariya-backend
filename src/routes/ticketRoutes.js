const express = require('express');
const router = express.Router();
const ticketController = require('../controllers/ticketController');
const { protect, restrictTo } = require('../middleware/auth');

router.use(protect);

// Static routes first
router.get('/my-tickets', ticketController.getMyTickets);
router.get('/validate/:qrCode', restrictTo('driver', 'admin'), ticketController.validateTicket);

// Dynamic routes last
router.get('/:id', ticketController.getTicketById);
router.get('/download/:id', ticketController.downloadTicket); 
// In ticketRoutes.js
router.post('/validate', protect, restrictTo('driver', 'admin'), ticketController.validateTicket);
router.patch('/:id/use', restrictTo('driver', 'admin'), ticketController.useTicket);
router.patch('/:id/cancel', ticketController.cancelTicket);

module.exports = router;