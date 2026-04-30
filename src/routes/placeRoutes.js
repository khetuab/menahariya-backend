// placeRoutes.js
const express = require('express');
const router = express.Router();
const Place = require('../models/Places'); // You'll need to create this model

// @desc    Get place suggestions
// @route   GET /api/places/suggest
// @access  Public
router.get('/suggest', async (req, res) => {
  try {
    const { q } = req.query;
    
    if (!q || q.length < 2) {
      return res.json({ success: true, data: [] });
    }

    // Search in places collection (case insensitive)
    const places = await Place.find({
      name: { $regex: q, $options: 'i' }
    }).limit(10);

    res.json({ 
      success: true, 
      data: places.map(p => ({
        id: p._id,
        name: p.name,
        city: p.city,
        station: p.station
      }))
    });
  } catch (error) {
    console.error('Error in place suggestions:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Server error' 
    });
  }
});

module.exports = router;