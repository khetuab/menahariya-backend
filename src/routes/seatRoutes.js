// src/routes/seatRoutes.js
const express = require('express');
const router = express.Router();
const seatController = require('../controllers/seatController');
const auth = require('../middleware/auth'); // This imports the whole auth object

// Debug to see what's in auth
console.log('🔍 Auth object keys:', Object.keys(auth));

// @route   GET /api/seats/available
// @desc    Get available seats for a trip
// @access  Private
router.get('/available', auth.protect, seatController.getAvailableSeats);

// @route   POST /api/seats/lock
// @desc    Lock seats for booking
// @access  Private
router.post('/lock', auth.protect, seatController.lockSeats);

// @route   POST /api/seats/release
// @desc    Release locked seats
// @access  Private
router.post('/release', auth.protect, seatController.releaseSeats);

// @route   GET /api/seats/status/:tripId
// @desc    Get real-time seat status
// @access  Private
router.get('/status/:tripId', auth.protect, seatController.getSeatStatus);

module.exports = router;