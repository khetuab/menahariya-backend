// src/controllers/favoriteController.js
const Favorite = require('../models/Favorite');
const Trip = require('../models/Trip');

// @desc    Check if a trip is favorited
// @route   GET /api/favorites/check/trip/:tripId
// @access  Private
exports.checkFavorite = async (req, res) => {
  try {
    const { tripId } = req.params;
    const userId = req.user.id;

    const favorite = await Favorite.findOne({
      userId,
      tripId,
      type: 'trip'
    });

    res.json({
      success: true,
      data: {
        isFavorite: !!favorite,
        favoriteId: favorite?._id
      }
    });

  } catch (error) {
    console.error('❌ Error in checkFavorite:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while checking favorite',
      error: error.message
    });
  }
};

// @desc    Add trip to favorites
// @route   POST /api/favorites/trip
// @access  Private
exports.addFavorite = async (req, res) => {
  try {
    const { tripId } = req.body;
    const userId = req.user.id;

    // Check if trip exists
    const trip = await Trip.findById(tripId);
    if (!trip) {
      return res.status(404).json({
        success: false,
        message: 'Trip not found'
      });
    }

    // Check if already favorited
    const existing = await Favorite.findOne({
      userId,
      tripId,
      type: 'trip'
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'Trip already in favorites'
      });
    }

    const favorite = new Favorite({
      userId,
      tripId,
      type: 'trip'
    });

    await favorite.save();

    res.status(201).json({
      success: true,
      data: favorite
    });

  } catch (error) {
    console.error('❌ Error in addFavorite:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while adding to favorites',
      error: error.message
    });
  }
};

// @desc    Remove trip from favorites
// @route   DELETE /api/favorites/trip/:tripId
// @access  Private
exports.removeFavorite = async (req, res) => {
  try {
    const { tripId } = req.params;
    const userId = req.user.id;

    const result = await Favorite.findOneAndDelete({
      userId,
      tripId,
      type: 'trip'
    });

    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'Favorite not found'
      });
    }

    res.json({
      success: true,
      message: 'Removed from favorites'
    });

  } catch (error) {
    console.error('❌ Error in removeFavorite:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while removing from favorites',
      error: error.message
    });
  }
};

// @desc    Get user's favorite trips
// @route   GET /api/favorites/trips
// @access  Private
exports.getFavorites = async (req, res) => {
  try {
    const userId = req.user.id;

    const favorites = await Favorite.find({
      userId,
      type: 'trip'
    }).populate({
      path: 'tripId',
      populate: [
        { path: 'routeId' },
        { path: 'vehicleId' }
      ]
    }).sort({ createdAt: -1 });

    res.json({
      success: true,
      data: favorites.map(f => ({
        ...f.toObject(),
        trip: f.tripId
      }))
    });

  } catch (error) {
    console.error('❌ Error in getFavorites:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching favorites',
      error: error.message
    });
  }
};