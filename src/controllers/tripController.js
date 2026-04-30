const Trip = require('../models/Trip');
const Route = require('../models/Route');
const Vehicle = require('../models/Vehicle');
const Seat = require('../models/Seat');
const Booking = require('../models/Booking');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

// @desc    Search trips
// @route   GET /api/trips/search
// @access  Public
exports.searchTrips = catchAsync(async (req, res, next) => {
  const {
    from,
    to,
    date,
    passengers = 1,
    minPrice,
    maxPrice,
    busTypes,
    amenities,
    sortBy = 'departureTime',
    timeRange
  } = req.query;

  // Build query
  const query = { status: { $ne: 'cancelled' } };

  // Date range
  if (date) {
    const startDate = new Date(date);
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date(date);
    endDate.setHours(23, 59, 59, 999);
    
    query.departureTime = { $gte: startDate, $lte: endDate };
  }

  // Price range
  if (minPrice || maxPrice) {
    query.price = {};
    if (minPrice) query.price.$gte = Number(minPrice);
    if (maxPrice) query.price.$lte = Number(maxPrice);
  }

  // Time range
  if (timeRange) {
    const [start, end] = timeRange.split('-').map(Number);
    query.$expr = {
      $and: [
        { $gte: [{ $hour: '$departureTime' }, start] },
        { $lte: [{ $hour: '$departureTime' }, end] }
      ]
    };
  }

  // Execute query with pagination
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  let trips = await Trip.find(query)
    .populate('routeId')
    .populate('vehicleId')
    .populate('driverId', 'fullName rating')
    .sort({ [sortBy]: 1 })
    .skip(skip)
    .limit(limit)
    .lean();

  // Filter by bus types
  if (busTypes) {
    const types = busTypes.split(',');
    trips = trips.filter(trip => 
      types.includes(trip.vehicleId?.type)
    );
  }

  // Filter by amenities
  if (amenities) {
    const amenityList = amenities.split(',');
    trips = trips.filter(trip =>
      amenityList.every(a => trip.amenities?.includes(a))
    );
  }

  // Filter by available seats
  trips = trips.filter(trip => trip.availableSeats >= passengers);

  const total = trips.length;

  res.status(200).json({
    success: true,
    data: trips,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  });
});

// @desc    Get trip details
// @route   GET /api/trips/:id
// @access  Public
exports.getTripDetails = catchAsync(async (req, res, next) => {
  const trip = await Trip.findById(req.params.id)
    .populate('routeId')
    .populate('vehicleId')
    .populate('driverId', 'fullName phone rating profileImage')
    .lean();

  if (!trip) {
    return next(new AppError('Trip not found', 404));
  }

  // Get seat layout and availability
  const seats = await Seat.find({ tripId: trip._id }).lean();

  // Get reviews
  const reviews = await Booking.aggregate([
    { $match: { tripId: trip._id, bookingStatus: 'completed' } },
    { $unwind: '$reviews' },
    { $project: {
        userName: '$reviews.userName',
        rating: '$reviews.rating',
        comment: '$reviews.comment',
        date: '$reviews.createdAt'
      }
    },
    { $sort: { date: -1 } },
    { $limit: 10 }
  ]);

  // Calculate average rating
  const ratingStats = await Booking.aggregate([
    { $match: { tripId: trip._id, bookingStatus: 'completed' } },
    { $unwind: '$reviews' },
    { $group: {
        _id: null,
        averageRating: { $avg: '$reviews.rating' },
        totalReviews: { $sum: 1 }
      }
    }
  ]);

  res.status(200).json({
    success: true,
    data: {
      trip,
      seats,
      reviews,
      averageRating: ratingStats[0]?.averageRating || 0,
      totalReviews: ratingStats[0]?.totalReviews || 0,
      amenities: trip.vehicleId?.amenities || []
    }
  });
});

// @desc    Get popular routes
// @route   GET /api/routes/popular
// @access  Public
exports.getPopularRoutes = catchAsync(async (req, res, next) => {
  const limit = parseInt(req.query.limit) || 5;

  const routes = await Route.aggregate([
    { $match: { isActive: true } },
    { $lookup: {
        from: 'trips',
        localField: '_id',
        foreignField: 'routeId',
        as: 'trips'
      }
    },
    { $addFields: {
        popularity: { $size: '$trips' },
        searchCount: { $ifNull: ['$searchCount', 0] }
      }
    },
    { $sort: { popularity: -1, searchCount: -1 } },
    { $limit: limit }
  ]);

  res.status(200).json({
    success: true,
    data: routes
  });
});

// @desc    Get all routes
// @route   GET /api/routes/all
// @access  Public
// @desc    Get all routes with pagination and search
// @route   GET /api/routes
// @access  Private/Admin

exports.getAllRoutes = catchAsync(async (req, res, next) => {
  const Route = require('../models/Route');
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const skip = (page - 1) * limit;

  // Build query
  const query = {};
  
  if (req.query.search) {
    query.$or = [
      { name: { $regex: req.query.search, $options: 'i' } },
      { origin: { $regex: req.query.search, $options: 'i' } },
      { destination: { $regex: req.query.search, $options: 'i' } }
    ];
  }

  const total = await Route.countDocuments(query);
  const routes = await Route.find(query)
    .sort({ name: 1 })
    .skip(skip)
    .limit(limit)
    .lean();

  res.status(200).json({
    success: true,
    data: routes,
    total: total,
    page: page,
    pages: Math.ceil(total / limit)
  });
});

// @desc    Get single route by ID
// @route   GET /api/routes/:id
// @access  Private/Admin
exports.getRouteById = catchAsync(async (req, res, next) => {
  const Route = require('../models/Route');
  const route = await Route.findById(req.params.id).lean();
  
  if (!route) {
    return next(new AppError('Route not found', 404));
  }
  
  res.status(200).json({
    success: true,
    data: route
  });
});

// @desc    Create new route
// @route   POST /api/routes
// @access  Private/Admin
exports.createRoute = catchAsync(async (req, res, next) => {
  const Route = require('../models/Route');
  const {
    name,
    origin,
    destination,
    distance,
    duration,
    basePrice,
    stops,
    isActive
  } = req.body;

  // Validate required fields
  if (!name || !origin || !destination || !distance || !duration || !basePrice) {
    return next(new AppError('Please provide all required fields', 400));
  }

  // Check if route already exists
  const existingRoute = await Route.findOne({ name });
  if (existingRoute) {
    return next(new AppError('Route with this name already exists', 400));
  }

  const route = await Route.create({
    name,
    origin,
    destination,
    distance,
    duration,
    basePrice,
    stops: stops || [],
    isActive: isActive !== undefined ? isActive : true
  });

  res.status(201).json({
    success: true,
    data: route
  });
});

// @desc    Update route
// @route   PATCH /api/routes/:id
// @access  Private/Admin
exports.updateRoute = catchAsync(async (req, res, next) => {
  const Route = require('../models/Route');
  const route = await Route.findById(req.params.id);
  
  if (!route) {
    return next(new AppError('Route not found', 404));
  }

  const allowedUpdates = ['name', 'origin', 'destination', 'distance', 'duration', 'basePrice', 'stops'];
  allowedUpdates.forEach(field => {
    if (req.body[field] !== undefined) {
      route[field] = req.body[field];
    }
  });

  await route.save();

  res.status(200).json({
    success: true,
    data: route
  });
});

// @desc    Delete route
// @route   DELETE /api/routes/:id
// @access  Private/Admin
exports.deleteRoute = catchAsync(async (req, res, next) => {
  const Route = require('../models/Route');
  const route = await Route.findById(req.params.id);
  
  if (!route) {
    return next(new AppError('Route not found', 404));
  }

  // Check if route is used in any trips
  const Trip = require('../models/Trip');
  const trips = await Trip.countDocuments({ routeId: route._id });
  
  if (trips > 0) {
    return next(new AppError(`Cannot delete route because it is used in ${trips} trip(s)`, 400));
  }

  await Route.findByIdAndDelete(req.params.id);

  res.status(200).json({
    success: true,
    message: 'Route deleted successfully'
  });
});

// @desc    Toggle route status (activate/deactivate)
// @route   PATCH /api/routes/:id/status
// @access  Private/Admin
exports.toggleRouteStatus = catchAsync(async (req, res, next) => {
  const Route = require('../models/Route');
  const { isActive } = req.body;
  
  const route = await Route.findById(req.params.id);
  
  if (!route) {
    return next(new AppError('Route not found', 404));
  }

  route.isActive = isActive;
  await route.save();

  res.status(200).json({
    success: true,
    data: route,
    message: isActive ? 'Route activated successfully' : 'Route deactivated successfully'
  });
});



// @desc    Get featured trips
// @route   GET /api/trips/featured
// @access  Public
exports.getFeaturedTrips = catchAsync(async (req, res, next) => {
  const limit = parseInt(req.query.limit) || 5;

  const trips = await Trip.find({
    status: 'scheduled',
    departureTime: { $gt: new Date() }
  })
    .populate('routeId')
    .populate('vehicleId')
    .sort({ availableSeats: -1, departureTime: 1 })
    .limit(limit)
    .lean();

  res.status(200).json({
    success: true,
    data: trips
  });
});

// @desc    Get available trips
// @route   GET /api/trips/available
// @access  Public
exports.getAvailableTrips = catchAsync(async (req, res, next) => {
  const { from, to, date } = req.query;

  const startDate = new Date(date);
  startDate.setHours(0, 0, 0, 0);
  const endDate = new Date(date);
  endDate.setHours(23, 59, 59, 999);

  const trips = await Trip.find({
    departureTime: { $gte: startDate, $lte: endDate },
    status: { $ne: 'cancelled' },
    availableSeats: { $gt: 0 }
  })
    .populate({
      path: 'routeId',
      match: { origin: from, destination: to }
    })
    .populate('vehicleId')
    .lean();

  // Filter out trips where route didn't match
  const filteredTrips = trips.filter(trip => trip.routeId !== null);

  res.status(200).json({
    success: true,
    data: filteredTrips
  });
});

// @desc    Get upcoming trips
// @route   GET /api/trips/upcoming
// @access  Private
exports.getUpcomingTrips = catchAsync(async (req, res, next) => {
  const limit = parseInt(req.query.limit) || 10;

  const trips = await Trip.find({
    departureTime: { $gt: new Date() },
    status: { $in: ['scheduled', 'delayed'] }
  })
    .populate('routeId')
    .populate('vehicleId')
    .sort({ departureTime: 1 })
    .limit(limit)
    .lean();

  res.status(200).json({
    success: true,
    data: trips
  });
});

// @desc    Check seat availability
// @route   GET /api/seats/available
// @access  Public
exports.checkSeatAvailability = catchAsync(async (req, res, next) => {
  const { trip_id } = req.query;

  const trip = await Trip.findById(trip_id);
  if (!trip) {
    return next(new AppError('Trip not found', 404));
  }

  const seats = await Seat.find({ tripId: trip_id }).lean();

  const available = seats.filter(s => s.status === 'available').length;

  res.status(200).json({
    success: true,
    data: {
      total: seats.length,
      available,
      booked: seats.filter(s => s.status === 'booked').length,
      locked: seats.filter(s => s.status === 'locked').length,
      seats: seats.map(s => ({
        number: s.number,
        status: s.status,
        price: s.price || trip.price,
        isWindow: s.isWindow,
        isAisle: s.isAisle
      }))
    }
  });
});

// @desc    Get seat map
// @route   GET /api/seats/map
// @access  Public
exports.getSeatMap = catchAsync(async (req, res, next) => {
  const { trip_id } = req.query;

  const trip = await Trip.findById(trip_id).populate('vehicleId');
  if (!trip) {
    return next(new AppError('Trip not found', 404));
  }

  const seats = await Seat.find({ tripId: trip_id }).lean();

  const layout = trip.vehicleId?.seatLayout || {
    rows: 12,
    columns: 4,
    layout: {}
  };

  res.status(200).json({
    success: true,
    data: {
      layout,
      seats: seats.map(s => ({
        id: s._id,
        number: s.number,
        row: s.row,
        column: s.column,
        status: s.status,
        price: s.price || trip.price,
        isWindow: s.isWindow,
        isAisle: s.isAisle
      }))
    }
  });
});

// @desc    Lock seat (temporary)
// @route   POST /api/seats/lock
// @access  Private
exports.lockSeat = catchAsync(async (req, res, next) => {
  const { tripId, seatNumber, duration } = req.body;

  const seat = await Seat.findOne({ tripId, number: seatNumber });
  if (!seat) {
    return next(new AppError('Seat not found', 404));
  }

  if (seat.status !== 'available') {
    return next(new AppError('Seat is not available', 400));
  }

  seat.status = 'locked';
  seat.lockedUntil = new Date(Date.now() + (duration * 60 * 1000));
  seat.lockedBy = req.user.id;
  await seat.save();

  // Notify other users via socket
  const io = req.app.get('io');
  io.to(`trip:${tripId}`).emit('seat_locked', {
    tripId,
    seatNumber,
    lockedUntil: seat.lockedUntil
  });

  res.status(200).json({
    success: true,
    message: 'Seat locked successfully'
  });
});

// @desc    Create new trip (Admin only)
// @route   POST /api/trips
// @access  Private/Admin
exports.createTrip = catchAsync(async (req, res, next) => {
  const {
    routeId,
    vehicleId,
    driverId,
    departureTime,
    arrivalTime,
    price,
    totalSeats,
    notes
  } = req.body;

  // Validate required fields
  if (!routeId || !vehicleId || !driverId || !departureTime || !arrivalTime || !price || !totalSeats) {
    return next(new AppError('Please provide all required fields', 400));
  }

  // Get vehicle to verify capacity
  const vehicle = await Vehicle.findById(vehicleId);
  if (!vehicle) {
    return next(new AppError('Vehicle not found', 404));
  }

  // Create trip
  const trip = await Trip.create({
    routeId,
    vehicleId,
    driverId,
    departureTime: new Date(departureTime),
    arrivalTime: new Date(arrivalTime),
    price,
    totalSeats: totalSeats,
    availableSeats: totalSeats,
    notes
  });

  // Generate seats for this trip
  const Seat = require('../models/Seat');
  const seats = [];
  for (let i = 1; i <= totalSeats; i++) {
    seats.push({
      tripId: trip._id,
      number: i.toString(),
      row: Math.ceil(i / 4),
      column: ((i - 1) % 4) + 1,
      status: 'available',
      price: price,
      isWindow: (i % 4 === 0 || i % 4 === 1),
      isAisle: (i % 4 === 2 || i % 4 === 3)
    });
  }
  await Seat.insertMany(seats);

  const populatedTrip = await Trip.findById(trip._id)
    .populate('routeId')
    .populate('vehicleId')
    .populate('driverId', 'fullName phone');

  res.status(201).json({
    success: true,
    data: populatedTrip
  });
});

// @desc    Update trip (Admin only)
// @route   PATCH /api/trips/:id
// @access  Private/Admin
exports.updateTrip = catchAsync(async (req, res, next) => {
  const trip = await Trip.findById(req.params.id);
  
  if (!trip) {
    return next(new AppError('Trip not found', 404));
  }

  const allowedUpdates = [
    'departureTime', 'arrivalTime', 'price', 'status', 'driverId', 'vehicleId', 'notes'
  ];
  
  allowedUpdates.forEach(field => {
    if (req.body[field] !== undefined) {
      trip[field] = req.body[field];
    }
  });

  await trip.save();

  const updatedTrip = await Trip.findById(trip._id)
    .populate('routeId')
    .populate('vehicleId')
    .populate('driverId', 'fullName phone');

  res.status(200).json({
    success: true,
    data: updatedTrip
  });
});

// @desc    Delete trip (Admin only)
// @route   DELETE /api/trips/:id
// @access  Private/Admin
exports.deleteTrip = catchAsync(async (req, res, next) => {
  const trip = await Trip.findById(req.params.id);
  
  if (!trip) {
    return next(new AppError('Trip not found', 404));
  }

  // Check if there are any bookings
  const Booking = require('../models/Booking');
  const bookings = await Booking.countDocuments({ tripId: trip._id });
  
  if (bookings > 0) {
    // Soft delete - just mark as cancelled
    trip.status = 'cancelled';
    await trip.save();
    
    res.status(200).json({
      success: true,
      message: 'Trip cancelled successfully'
    });
  } else {
    // Hard delete
    await Trip.findByIdAndDelete(req.params.id);
    // Also delete associated seats
    const Seat = require('../models/Seat');
    await Seat.deleteMany({ tripId: trip._id });
    
    res.status(200).json({
      success: true,
      message: 'Trip deleted successfully'
    });
  }
});
// @desc    Cancel trip
// @route   POST /api/trips/:id/cancel
// @access  Private/Admin
exports.cancelTrip = catchAsync(async (req, res, next) => {
  const { reason } = req.body;
  const trip = await Trip.findById(req.params.id);
  
  if (!trip) {
    return next(new AppError('Trip not found', 404));
  }
  
  if (trip.status === 'completed' || trip.status === 'cancelled') {
    return next(new AppError('Cannot cancel this trip', 400));
  }
  
  trip.status = 'cancelled';
  trip.notes = reason || trip.notes;
  await trip.save();
  
  // Cancel all bookings for this trip
  const Booking = require('../models/Booking');
  await Booking.updateMany(
    { tripId: trip._id, status: 'confirmed' },
    { status: 'cancelled', cancellationReason: reason }
  );
  
  // Release all seats
  const Seat = require('../models/Seat');
  await Seat.updateMany(
    { tripId: trip._id },
    { status: 'available', lockedUntil: null, lockedBy: null }
  );
  
  res.status(200).json({
    success: true,
    message: 'Trip cancelled successfully'
  });
});

// @desc    Get all vehicles
// @route   GET /api/vehicles
// @access  Private/Admin
exports.getAllVehicles = catchAsync(async (req, res, next) => {
  const vehicles = await Vehicle.find()
    .sort({ createdAt: -1 });
  
  res.status(200).json({
    success: true,
    data: vehicles
  });
});

// Add these to your tripController.js file

// @desc    Get all vehicles (Admin only)
// @route   GET /api/vehicles
// @access  Private/Admin
exports.getAllVehicles = catchAsync(async (req, res, next) => {
  const Vehicle = require('../models/Vehicle');
  const vehicles = await Vehicle.find()
    .sort({ createdAt: -1 });
  
  res.status(200).json({
    success: true,
    data: vehicles
  });
});

// @desc    Get all routes (Admin only)
// @route   GET /api/routes
// @access  Private/Admin
exports.getAllAdminRoutes = catchAsync(async (req, res, next) => {
  const Route = require('../models/Route');
  const routes = await Route.find({ isActive: true })
    .sort({ name: 1 });
  
  res.status(200).json({
    success: true,
    data: routes
  });
});

exports.getAllTrips = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const skip = (page - 1) * limit;

  // Build query
  const query = {};
  
  if (req.query.status) {
    query.status = req.query.status;
  }
  
  if (req.query.search) {
    query.$or = [
      { 'routeId.origin': { $regex: req.query.search, $options: 'i' } },
      { 'routeId.destination': { $regex: req.query.search, $options: 'i' } }
    ];
  }
  
  if (req.query.date) {
    const startDate = new Date(req.query.date);
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date(req.query.date);
    endDate.setHours(23, 59, 59, 999);
    query.departureTime = { $gte: startDate, $lte: endDate };
  }

  // Get total count
  const total = await Trip.countDocuments(query);

  // Get trips with population
  const trips = await Trip.find(query)
    .populate('routeId')
    .populate('vehicleId')
    .populate('driverId', 'fullName phone email')
    .sort({ departureTime: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  res.status(200).json({
    success: true,
    data: trips,
    total: total,
    page: page,
    pages: Math.ceil(total / limit)
  });
});

// @desc    Release seat
// @route   POST /api/seats/release
// @access  Private
exports.releaseSeat = catchAsync(async (req, res, next) => {
  const { tripId, seatNumber } = req.body;

  const seat = await Seat.findOne({ tripId, number: seatNumber });
  if (!seat) {
    return next(new AppError('Seat not found', 404));
  }

  if (seat.status === 'locked' && seat.lockedBy === req.user.id) {
    seat.status = 'available';
    seat.lockedUntil = null;
    seat.lockedBy = null;
    await seat.save();

    // Notify other users via socket
    const io = req.app.get('io');
    io.to(`trip:${tripId}`).emit('seat_released', {
      tripId,
      seatNumber
    });
  }

  res.status(200).json({
    success: true,
    message: 'Seat released successfully'
  });
});