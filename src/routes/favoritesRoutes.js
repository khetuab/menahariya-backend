// src/routes/favoriteRoutes.js
const express = require('express');
const router = express.Router();
const favoriteController = require('../controllers/favoriteController');
const auth = require('../middleware/auth');

// Debug to see what's in auth
console.log('🔍 Auth object keys:', Object.keys(auth));

// @route   GET /api/favorites/check/trip/:tripId
// @desc    Check if a trip is favorited
// @access  Private
router.get('/check/trip/:tripId', auth.protect, favoriteController.checkFavorite);

// @route   POST /api/favorites/trip
// @desc    Add trip to favorites
// @access  Private
router.post('/trip', auth.protect, favoriteController.addFavorite);

// @route   DELETE /api/favorites/trip/:tripId
// @desc    Remove trip from favorites
// @access  Private
router.delete('/trip/:tripId', auth.protect, favoriteController.removeFavorite);

// @route   GET /api/favorites/trips
// @desc    Get user's favorite trips
// @access  Private
router.get('/trips', auth.protect, favoriteController.getFavorites);

module.exports = router;