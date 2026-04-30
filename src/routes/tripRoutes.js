// const express = require('express');
// const router = express.Router();

// // ✅ Import body ALSO
// const { query, body } = require('express-validator');

// const tripController = require('../controllers/tripController');
// const vehicleController = require('../controllers/tripController'); // Reuse tripController
// const userController = require('../controllers/userController'); // Import user controller
// const { protect, restrictTo } = require('../middleware/auth');
// const { validate } = require('../middleware/validation');


// // ---------------- VALIDATIONS ----------------

// // Search validation
// const searchValidation = [
//   query('from').optional(),
//   query('to').optional(),
//   query('date')
//     .optional()
//     .isDate()
//     .withMessage('Valid date required'),

//   query('passengers')
//     .optional()
//     .isInt({ min: 1 })
//     .withMessage('Valid passenger count required'),

//   query('minPrice')
//     .optional()
//     .isFloat({ min: 0 })
//     .withMessage('Valid min price required'),

//   query('maxPrice')
//     .optional()
//     .isFloat({ min: 0 })
//     .withMessage('Valid max price required')
// ];

// // Seat lock / release validation
// const seatLockValidation = [
//   body('tripId')
//     .notEmpty()
//     .withMessage('Trip ID required'),

//   body('seatNumber')
//     .notEmpty()
//     .withMessage('Seat number required'),

//   body('duration')
//     .optional() // ✅ optional for release if you want
//     .isInt({ min: 1, max: 30 })
//     .withMessage('Duration must be between 1–30 minutes')
// ];



// // Add these routes before your existing routes
// // ============ VEHICLE ROUTES ============
// router.get('/vehicles', protect, restrictTo('admin'), vehicleController.getAllVehicles);

// // ============ ROUTE ROUTES ============
// router.get(
//   '/routes',
//   protect,
//   restrictTo('admin'),
//   tripController.getAllRoutes
// );

// // Get single route
// router.get(
//   '/routes/:id',
//   protect,
//   restrictTo('admin'),
//   tripController.getRouteById
// );

// // Create new route
// router.post(
//   '/routes',
//   protect,
//   restrictTo('admin'),
//   tripController.createRoute
// );

// // Update route
// router.patch(
//   '/routes/:id',
//   protect,
//   restrictTo('admin'),
//   tripController.updateRoute
// );

// // Delete route
// router.delete(
//   '/routes/:id',
//   protect,
//   restrictTo('admin'),
//   tripController.deleteRoute
// );

// // Toggle route status
// router.patch(
//   '/routes/:id/status',
//   protect,
//   restrictTo('admin'),
//   tripController.toggleRouteStatus
// );

// // ============ DRIVER ROUTES ============
// router.get('/users/drivers', protect, restrictTo('admin'), userController.getDrivers);

// // ---------------- PUBLIC ROUTES ----------------
// router.get('/search', searchValidation, validate, tripController.searchTrips);
// router.get('/featured', tripController.getFeaturedTrips);
// router.get('/available', tripController.getAvailableTrips);
// router.get('/upcoming', tripController.getUpcomingTrips);
// router.get('/:id', tripController.getTripDetails);
// // ---------------- ROUTE ROUTES ----------------

// router.get('/routes/popular', tripController.getPopularRoutes);
// router.get('/routes/all', tripController.getAllRoutes);
// // ---------------- SEAT ROUTES ----------------

// router.get('/seats/available', tripController.checkSeatAvailability);
// router.get('/seats/map', tripController.getSeatMap);
// // @desc    Get seat availability
// // @route   GET /api/seats/available
// // @access  Public
// router.get('/available', async (req, res) => {
//   try {
//     const { trip_id } = req.query;
    
//     const seats = await Seat.find({ tripId: trip_id }).lean();
    
//     res.json({
//       success: true,
//       data: {
//         total: seats.length,
//         available: seats.filter(s => s.status === 'available').length,
//         booked: seats.filter(s => s.status === 'booked').length,
//         locked: seats.filter(s => s.status === 'locked').length,
//         seats: seats.map(s => ({
//           number: s.number,
//           status: s.status,
//           price: s.price,
//           isWindow: s.isWindow,
//           isAisle: s.isAisle
//         }))
//       }
//     });
//   } catch (error) {
//     res.status(500).json({ success: false, message: error.message });
//   }
// });

// // @desc    Check favorite status
// // @route   GET /api/favorites/check/trip/:tripId
// // @access  Private
// router.get('/check/trip/:tripId', protect, async (req, res) => {
//   try {
//     const user = await User.findById(req.user.id);
//     const isFavorite = user?.metadata?.favorites?.trips?.includes(req.params.tripId) || false;
    
//     res.json({ success: true, data: { isFavorite } });
//   } catch (error) {
//     res.status(500).json({ success: false, message: error.message });
//   }
// });


// // Add this to your tripRoutes.js

// // @desc    Get place suggestions
// // @route   GET /api/places/suggest
// // @access  Public
// router.get('/places/suggest', async (req, res) => {
//   try {
//     const { q } = req.query;
    
//     if (!q || q.length < 2) {
//       return res.json({ success: true, data: [] });
//     }

//     // If you don't have a Place model, query your routes collection
//     const db = req.app.locals.db; // or however you access your DB
    
//     // Get unique origins and destinations from routes
//     const routes = await db.collection('routes').find({
//       $or: [
//         { origin: { $regex: q, $options: 'i' } },
//         { destination: { $regex: q, $options: 'i' } }
//       ]
//     }).toArray();

//     // Create unique places from routes
//     const placesMap = new Map();
    
//     routes.forEach(route => {
//       // Add origin
//       if (!placesMap.has(route.origin)) {
//         placesMap.set(route.origin, {
//           id: route._id,
//           name: route.origin,
//           city: route.origin,
//           station: `${route.origin} Bus Station`
//         });
//       }
//       // Add destination
//       if (!placesMap.has(route.destination)) {
//         placesMap.set(route.destination, {
//           id: route._id + '_dest',
//           name: route.destination,
//           city: route.destination,
//           station: `${route.destination} Bus Station`
//         });
//       }
//     });

//     const places = Array.from(placesMap.values());
    
//     // Filter by query
//     const filtered = places.filter(p => 
//       p.name.toLowerCase().includes(q.toLowerCase())
//     ).slice(0, 10);

//     res.json({ success: true, data: filtered });
//   } catch (error) {
//     console.error('Error in place suggestions:', error);
//     res.status(500).json({ 
//       success: false, 
//       message: 'Server error' 
//     });
//   }
// });




// // ---------------- SEAT ROUTES ----------------

// router.get('/seats/available', tripController.checkSeatAvailability);
// router.get('/seats/map', tripController.getSeatMap);

// router.post(
//   '/seats/lock',
//   protect,
//   seatLockValidation,
//   validate,
//   tripController.lockSeat
// );

// router.post(
//   '/seats/release',
//   protect,
//   seatLockValidation,
//   validate,
//   tripController.releaseSeat
// );

// // Get all trips with filters
// router.get('/', protect, restrictTo('admin'), tripController.getAllTrips);

// // Create new trip
// router.post('/', protect, restrictTo('admin'), tripController.createTrip);

// // Get single trip
// router.get('/:id', tripController.getTripDetails);

// // Update trip
// router.patch('/:id', protect, restrictTo('admin'), tripController.updateTrip);

// // Delete trip
// router.delete('/:id', protect, restrictTo('admin'), tripController.deleteTrip);

// // Cancel trip
// router.post('/:id/cancel', protect, restrictTo('admin'), tripController.cancelTrip);


// // ---------------- ADMIN ROUTES ----------------

// router.post('/admin/create', protect, restrictTo('admin'), (req, res) => {
//   res.status(201).json({ message: 'Trip created' });
// });

// router.patch('/admin/:id', protect, restrictTo('admin'), (req, res) => {
//   res.status(200).json({ message: 'Trip updated' });
// });

// router.delete('/admin/:id', protect, restrictTo('admin'), (req, res) => {
//   res.status(200).json({ message: 'Trip deleted' });
// });


// module.exports = router;


const express = require('express');
const router = express.Router();

const { query, body } = require('express-validator');
const tripController = require('../controllers/tripController');
const vehicleController = require('../controllers/tripController');
const userController = require('../controllers/userController');
const { protect, restrictTo } = require('../middleware/auth');
const { validate } = require('../middleware/validation');

// ==================== VALIDATIONS ====================
const searchValidation = [
  query('from').optional(),
  query('to').optional(),
  query('date').optional().isDate().withMessage('Valid date required'),
  query('passengers').optional().isInt({ min: 1 }).withMessage('Valid passenger count required'),
  query('minPrice').optional().isFloat({ min: 0 }).withMessage('Valid min price required'),
  query('maxPrice').optional().isFloat({ min: 0 }).withMessage('Valid max price required')
];

const seatLockValidation = [
  body('tripId').notEmpty().withMessage('Trip ID required'),
  body('seatNumber').notEmpty().withMessage('Seat number required'),
  body('duration').optional().isInt({ min: 1, max: 30 }).withMessage('Duration must be between 1–30 minutes')
];

// ==================== PUBLIC ROUTES (No auth required) ====================
router.get('/search', searchValidation, validate, tripController.searchTrips);
router.get('/featured', tripController.getFeaturedTrips);
router.get('/available', tripController.getAvailableTrips);
router.get('/upcoming', tripController.getUpcomingTrips);

// Route routes - IMPORTANT: These MUST come before /:id
router.get('/routes/popular', tripController.getPopularRoutes);
router.get('/routes/all', tripController.getAllRoutes);
router.get('/routes', protect, restrictTo('admin'), tripController.getAllRoutes); // Admin routes

// Seat routes - public
router.get('/seats/available', tripController.checkSeatAvailability);
router.get('/seats/map', tripController.getSeatMap);
router.get('/available-seats', async (req, res) => {
  try {
    const { trip_id } = req.query;
    const Seat = require('../models/Seat');
    const seats = await Seat.find({ tripId: trip_id }).lean();
    res.json({
      success: true,
      data: {
        total: seats.length,
        available: seats.filter(s => s.status === 'available').length,
        booked: seats.filter(s => s.status === 'booked').length,
        locked: seats.filter(s => s.status === 'locked').length,
        seats: seats.map(s => ({ number: s.number, status: s.status, price: s.price, isWindow: s.isWindow, isAisle: s.isAisle }))
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Place suggestions - public
router.get('/places/suggest', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.length < 2) {
      return res.json({ success: true, data: [] });
    }
    const Place = require('../models/Place');
    const places = await Place.find({ name: { $regex: q, $options: 'i' }, isActive: true })
      .sort({ popularity: -1 })
      .limit(10);
    const formattedPlaces = places.map(place => ({
      id: place._id,
      name: place.name,
      city: place.city,
      station: place.station
    }));
    res.json({ success: true, data: formattedPlaces });
  } catch (error) {
    console.error('Error in place suggestions:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// IMPORTANT: Single trip by ID - This must come AFTER all specific routes
router.get('/:id', tripController.getTripDetails);

// ==================== PROTECTED ROUTES (Auth required) ====================
router.use(protect);

// Check favorite status
router.get('/check/trip/:tripId', async (req, res) => {
  try {
    const User = require('../models/User');
    const user = await User.findById(req.user.id);
    const isFavorite = user?.metadata?.favorites?.trips?.includes(req.params.tripId) || false;
    res.json({ success: true, data: { isFavorite } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// ==================== ADMIN ROUTES ====================
// Vehicle routes
router.get('/vehicles', restrictTo('admin'), vehicleController.getAllVehicles);

// Route management routes
router.get('/routes', restrictTo('admin'), tripController.getAllRoutes);
router.get('/routes/:id', restrictTo('admin'), tripController.getRouteById);
router.post('/routes', restrictTo('admin'), tripController.createRoute);
router.patch('/routes/:id', restrictTo('admin'), tripController.updateRoute);
router.delete('/routes/:id', restrictTo('admin'), tripController.deleteRoute);
router.patch('/routes/:id/status', restrictTo('admin'), tripController.toggleRouteStatus);

// Driver routes
router.get('/users/drivers', restrictTo('admin'), userController.getDrivers);

// Seat lock/release routes
router.post('/seats/lock', seatLockValidation, validate, tripController.lockSeat);
router.post('/seats/release', seatLockValidation, validate, tripController.releaseSeat);

// Trip management routes
router.get('/', restrictTo('admin'), tripController.getAllTrips);
router.post('/', restrictTo('admin'), tripController.createTrip);
router.patch('/:id', restrictTo('admin'), tripController.updateTrip);
router.delete('/:id', restrictTo('admin'), tripController.deleteTrip);
router.post('/:id/cancel', restrictTo('admin'), tripController.cancelTrip);

// Admin convenience routes
router.post('/admin/create', restrictTo('admin'), (req, res) => {
  res.status(201).json({ message: 'Trip created' });
});
router.patch('/admin/:id', restrictTo('admin'), (req, res) => {
  res.status(200).json({ message: 'Trip updated' });
});
router.delete('/admin/:id', restrictTo('admin'), (req, res) => {
  res.status(200).json({ message: 'Trip deleted' });
});

module.exports = router;