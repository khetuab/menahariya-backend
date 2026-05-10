// src/controllers/driverController.js

const Trip = require('../models/Trip');
const User = require('../models/User');
const Booking = require('../models/Booking');
const Cargo = require('../models/Cargo');
const Ticket = require('../models/Ticket');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { getIO } = require('../config/socket');
const { sendNotification } = require('../utils/notifications');

// @desc    Get driver today stats
// @route   GET /api/driver/today-stats
// @access  Private (Driver only)
exports.getTodayStats = catchAsync(async (req, res, next) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);

  const trips = await Trip.find({
    driverId: req.user.id,
    departureTime: { $gte: today, $lt: tomorrow }
  });

  const completedTrips = trips.filter(t => t.status === 'completed').length;
  const bookings = await Booking.find({
  tripId: { $in: trips.map(t => t._id) },
  bookingStatus: 'confirmed'
}).lean();

let totalPassengers = 0;

for (const booking of bookings) {
  // Count seats/passengers inside each booking
  totalPassengers += booking.seatNumbers?.length || 0;
}

  const totalCargo = await Cargo.countDocuments({
    tripId: { $in: trips.map(t => t._id) },
    status: { $in: ['registered', 'loaded'] }
  });

  res.status(200).json({
    success: true,
    data: {
      todayTrips: trips.length,
      completedTrips,
      totalPassengers,
      totalCargo
    }
  });
});

// @desc    Get driver current trip
// @route   GET /api/driver/current-trip
// @access  Private (Driver only)
exports.getCurrentTrip = catchAsync(async (req, res, next) => {
  const trip = await Trip.findOne({
    driverId: req.user.id,
    status: { $in: ['scheduled', 'delayed', 'departed', 'in_transit'] },
    departureTime: { $gte: new Date() }
  })
    .populate('routeId')
    .populate('vehicleId')
    .sort({ departureTime: 1 });

  if (!trip) {
    return res.status(200).json({
      success: true,
      data: null
    });
  }

  res.status(200).json({
    success: true,
    data: trip
  });
});

// @desc    Get driver assigned trips
// @route   GET /api/driver/assigned-trips
// @access  Private (Driver only)
exports.getAssignedTrips = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;
  const status = req.query.status;

  const query = { driverId: req.user.id };
  if (status && status !== 'all') {
    query.status = status;
  }

  const trips = await Trip.find(query)
    .populate('routeId')
    .populate('vehicleId')
    .sort({ departureTime: 1 })
    .skip(skip)
    .limit(limit)
    .lean();

  const total = await Trip.countDocuments(query);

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

// @desc    Get boarding list for a trip
// @route   GET /api/driver/boarding-list/:tripId
// @access  Private/Driver
// @desc    Get boarding list for a trip
// @route   GET /api/driver/boarding-list/:tripId
// @access  Private/Driver
exports.getBoardingList = catchAsync(async (req, res, next) => {
  const { tripId } = req.params;
  
  console.log('========================================');
  console.log('📋 FETCHING BOARDING LIST');
  console.log('========================================');
  console.log(`🚌 Trip ID: ${tripId}`);
  console.log(`👤 Driver ID: ${req.user.id}`);
  
  // First, verify the trip exists and belongs to this driver
  const trip = await Trip.findById(tripId);
  if (!trip) {
    console.error('❌ Trip not found:', tripId);
    return next(new AppError('Trip not found', 404));
  }
  
  // Check if this trip is assigned to the driver
  if (trip.driverId.toString() !== req.user.id) {
    console.error('❌ Unauthorized - Trip belongs to driver:', trip.driverId);
    return next(new AppError('Not authorized to view this trip', 403));
  }
  
  console.log('✅ Trip verified:', {
    id: trip._id,
    origin: trip.origin,
    destination: trip.destination,
    driverId: trip.driverId
  });
  
  // Find all tickets for this trip
  const Ticket = require('../models/Ticket');
  const tickets = await Ticket.find({ 
    tripId: tripId,
    ticketStatus: { $in: ['issued', 'used'] }  // Include both issued and used
  }).lean();
  
  console.log(`📋 Found ${tickets.length} tickets for trip ${tripId}`);
  
  if (tickets.length > 0) {
    console.log('📊 Ticket summary:');
    tickets.forEach((ticket, index) => {
      console.log(`  ${index + 1}. ${ticket.passengerName} - Seat ${ticket.seatNumber} - Status: ${ticket.ticketStatus}`);
    });
  }
  
  // Transform tickets into passenger list format
  const passengers = tickets.map(ticket => ({
    id: ticket._id.toString(),
    ticketId: ticket._id,
    ticketNumber: ticket.ticketNumber,
    name: ticket.passengerName,
    phone: ticket.passengerPhone,
    email: ticket.passengerEmail || '',
    seatNumber: ticket.seatNumber,
    checkedIn: ticket.ticketStatus === 'used',
    checkedInTime: ticket.validatedAt,
    hasCargo: ticket.hasCargo || false,
    qrCode: ticket.qrCode
  }));
  
  // Sort by seat number
  passengers.sort((a, b) => {
    const seatA = parseInt(a.seatNumber) || 0;
    const seatB = parseInt(b.seatNumber) || 0;
    return seatA - seatB;
  });
  
  console.log(`✅ Returning ${passengers.length} passengers for boarding`);
  console.log(`📊 Checked in: ${passengers.filter(p => p.checkedIn).length}`);
  console.log(`⏳ Pending: ${passengers.filter(p => !p.checkedIn).length}`);
  console.log('========================================\n');
  
  res.status(200).json({
    success: true,
    data: passengers,
    metadata: {
      totalPassengers: passengers.length,
      checkedIn: passengers.filter(p => p.checkedIn).length,
      pending: passengers.filter(p => !p.checkedIn).length,
      tripDetails: {
        origin: trip.origin,
        destination: trip.destination,
        departureTime: trip.departureTime
      }
    }
  });
});


// @desc    Get passenger list for trip
// @route   GET /api/driver/passenger-list/:tripId
// @access  Private (Driver only)
exports.getPassengerList = catchAsync(async (req, res, next) => {
  const { tripId } = req.params;

  const tickets = await Ticket.find({ tripId })
    .populate('passengerId', 'fullName phone email')
    .lean();

  const passengers = tickets.map(ticket => ({
    id: ticket._id,
    name: ticket.passengerName,
    phone: ticket.passengerPhone,
    email: ticket.passengerEmail,
    seatNumber: ticket.seatNumber,
    checkedIn: ticket.ticketStatus === 'used',
    checkedInTime: ticket.validatedAt,
    hasCargo: ticket.hasCargo
  }));

  res.status(200).json({
    success: true,
    data: passengers
  });
});

// backend/src/controllers/driverController.js

// @desc    Mark passenger checked in
// @route   POST /api/driver/mark-checked-in
// @access  Private (Driver only)
// backend/src/controllers/driverController.js

exports.markPassengerCheckedIn = catchAsync(async (req, res, next) => {
  const { tripId, passengerId } = req.body;

  console.log('✈️ Marking passenger checked in:', { tripId, passengerId });

  if (!tripId || !passengerId) {
    return next(new AppError('Trip ID and Passenger ID are required', 400));
  }

  // Find the ticket - try multiple ways
  let ticket = null;
  
  // Try by ID first
  if (passengerId.length == 24) {
    try {
      ticket = await Ticket.findById(passengerId);
    } catch (e) {
      console.log('Not a valid ObjectId');
    }
  }
  
  // Try by QR code
  if (!ticket) {
    ticket = await Ticket.findOne({ qrCode: passengerId });
  }
  
  // Try by passengerName or other fields
  if (!ticket) {
    ticket = await Ticket.findOne({ passengerId: passengerId });
  }

  if (!ticket) {
    return next(new AppError('Ticket not found', 404));
  }

  // Verify ticket belongs to this trip
  if (ticket.tripId.toString() !== tripId) {
    return next(new AppError('Ticket does not belong to this trip', 400));
  }

  // Check if already checked in
  if (ticket.ticketStatus === 'used') {
    return next(new AppError('Passenger already checked in', 400));
  }

  // Update ticket status
  ticket.ticketStatus = 'used';
  ticket.validatedAt = new Date();
  ticket.validatedBy = req.user.id;
  await ticket.save();

  // Update seat status if seat exists
  const Seat = require('../models/Seat');
  await Seat.updateOne(
    { tripId: tripId, number: ticket.seatNumber },
    { status: 'booked', bookedAt: new Date(), bookedBy: req.user.id }
  );

  // Notify via socket
  const io = getIO();
  io.to(`trip:${tripId}`).emit('passenger_checked_in', {
    tripId,
    passengerId: ticket._id,
    passengerName: ticket.passengerName,
    seatNumber: ticket.seatNumber,
    timestamp: new Date()
  });

  res.status(200).json({
    success: true,
    message: 'Passenger checked in successfully',
    data: ticket
  });
});

// @desc    Get cargo list for trip
// @route   GET /api/driver/cargo-list/:tripId
// @access  Private (Driver only)
exports.getCargoList = catchAsync(async (req, res, next) => {
  const { tripId } = req.params;

  const cargoList = await Cargo.find({ tripId }).lean();

  res.status(200).json({
    success: true,
    data: cargoList
  });
});

// @desc    Mark cargo as loaded
// @route   POST /api/driver/mark-cargo-loaded
// @access  Private (Driver only)
exports.markCargoLoaded = catchAsync(async (req, res, next) => {
  const { cargoId, tripId } = req.body;

  const cargo = await Cargo.findById(cargoId);
  if (!cargo) {
    return next(new AppError('Cargo not found', 404));
  }

  cargo.status = 'loaded';
  cargo.loadedDate = new Date();
  await cargo.save();

  // Notify via socket
  const io = getIO();
  io.to(`trip:${tripId}`).emit('cargo_loaded', {
    cargoId,
    tripId,
    timestamp: new Date()
  });

  res.status(200).json({
    success: true,
    message: 'Cargo marked as loaded'
  });
});

// @desc    Update cargo status
// @route   POST /api/driver/update-cargo-status
// @access  Private (Driver only)
exports.updateCargoStatus = catchAsync(async (req, res, next) => {
  const { cargoId, status, location, notes } = req.body;

  const cargo = await Cargo.findById(cargoId);
  if (!cargo) {
    return next(new AppError('Cargo not found', 404));
  }

  // Update status with timestamp
  cargo.status = status;
  if (location) cargo.location = location;
  if (notes) cargo.notes = notes;
  
  switch(status) {
    case 'loaded':
      cargo.loadedDate = new Date();
      break;
    case 'in_transit':
      cargo.inTransitDate = new Date();
      break;
    case 'delivered':
      cargo.deliveredDate = new Date();
      break;
    case 'cancelled':
      cargo.cancelledDate = new Date();
      break;
  }
  
  await cargo.save();

  // Send notification to sender/receiver
  await sendNotification(cargo.userId, {
    title: 'Cargo Status Updated',
    body: `Your cargo status is now: ${status}`,
    type: 'cargo',
    data: { cargoId, trackingCode: cargo.trackingCode, status }
  });

  res.status(200).json({
    success: true,
    message: 'Cargo status updated'
  });
});

// @desc    Update driver status
// @route   POST /api/driver/update-status
// @access  Private (Driver only)
exports.updateDriverStatus = catchAsync(async (req, res, next) => {
  const { status } = req.body;

  await User.findByIdAndUpdate(req.user.id, {
    isAvailable: status === 'online'
  });

  res.status(200).json({
    success: true,
    message: `Driver status updated to ${status}`
  });
});

// @desc    Get driver statistics
// @route   GET /api/driver/stats
// @access  Private (Driver only)
exports.getDriverStats = catchAsync(async (req, res, next) => {
  const totalTrips = await Trip.countDocuments({ driverId: req.user.id });
  const completedTrips = await Trip.countDocuments({ 
    driverId: req.user.id, 
    status: 'completed' 
  });

  // Calculate total distance (would need route data)
  const totalDistance = 0; // Placeholder

  // Calculate average rating
  const user = await User.findById(req.user.id);
  const rating = user.rating || 0;

  const totalReviews = 0; // Placeholder

  res.status(200).json({
    success: true,
    data: {
      totalTrips,
      completedTrips,
      totalDistance,
      rating,
      totalReviews
    }
  });
});

// @desc    Report incident
// @route   POST /api/driver/report-incident
// @access  Private (Driver only)
exports.reportIncident = catchAsync(async (req, res, next) => {
  const {
    tripId,
    type,
    severity,
    title,
    description,
    location
  } = req.body;

  // Handle file uploads if any
  const attachments = req.files?.map(file => file.path) || [];

  const incident = {
    tripId,
    driverId: req.user.id,
    type,
    severity,
    title,
    description,
    location,
    attachments,
    timestamp: new Date(),
    status: 'reported'
  };

  // Save to database (create Incident model if needed)
  // For now, just send notification to admin

  // Notify admins via socket
  const io = getIO();
  io.to('admin_room').emit('incident_reported', incident);

  // Also send notification to admins
  await sendNotification('admin', {
    title: 'New Incident Reported',
    body: `${title} - ${description.substring(0, 100)}...`,
    type: 'system',
    data: incident
  });

  res.status(200).json({
    success: true,
    message: 'Incident reported successfully',
    data: incident
  });
});

// @desc    Get trip details for driver
// @route   GET /api/driver/trip/:tripId
// @access  Private (Driver only)
exports.getTripDetails = catchAsync(async (req, res, next) => {
  const { tripId } = req.params;

  const trip = await Trip.findById(tripId)
    .populate('routeId')
    .populate('vehicleId')
    .lean();

  if (!trip) {
    return next(new AppError('Trip not found', 404));
  }

  // Verify driver owns this trip
  if (trip.driverId.toString() !== req.user.id) {
    return next(new AppError('Not authorized to view this trip', 403));
  }

  // Get passenger count
  const passengerCount = await Booking.countDocuments({
    tripId,
    bookingStatus: 'confirmed'
  });

  // Get cargo count
  const cargoCount = await Cargo.countDocuments({ tripId });

  res.status(200).json({
    success: true,
    data: {
      ...trip,
      passengerCount,
      cargoCount
    }
  });
});


// @desc    Get driver trips (alias for assigned trips)
// @route   GET /api/driver/trips
// @access  Private (Driver only)
exports.getDriverTrips = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;
  const status = req.query.status;

  const query = { driverId: req.user.id };
  if (status && status !== 'all') {
    query.status = status;
  }

  const trips = await Trip.find(query)
    .populate('routeId')
    .populate('vehicleId')
    .sort({ departureTime: 1 })
    .skip(skip)
    .limit(limit)
    .lean();

  const total = await Trip.countDocuments(query);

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

// @desc    Update trip status (driver)
// @route   PATCH /api/driver/trip/:tripId/status
// @access  Private (Driver only)
exports.updateTripStatus = catchAsync(async (req, res, next) => {
  const { tripId } = req.params;
  const { status, reason } = req.body;

  const trip = await Trip.findById(tripId);
  if (!trip) {
    return next(new AppError('Trip not found', 404));
  }

  // Verify driver owns this trip
  if (trip.driverId.toString() !== req.user.id) {
    return next(new AppError('Not authorized to update this trip', 403));
  }

  // Update status
  trip.status = status;
  
  if (status === 'delayed' && reason) {
    trip.metadata = trip.metadata || {};
    trip.metadata.delayReason = reason;
    trip.metadata.delayedAt = new Date();
  }
  
  await trip.save();

  // Notify via socket
  const io = getIO();
  io.to(`trip:${tripId}`).emit('trip_status_updated', {
    tripId,
    status,
    reason,
    updatedAt: new Date()
  });

  // Notify passengers
  const bookings = await Booking.find({ tripId, bookingStatus: 'confirmed' });
  for (const booking of bookings) {
    await sendNotification(booking.userId, {
      title: 'Trip Status Updated',
      body: `Your trip status is now: ${status}${reason ? ': ' + reason : ''}`,
      type: 'trip',
      data: { tripId, status }
    });
  }

  res.status(200).json({
    success: true,
    message: 'Trip status updated successfully',
    data: { status }
  });
});

// @desc    Get driver trip history (all trips)
// @route   GET /api/driver/trips/history
// @access  Private (Driver only)
exports.getTripHistory = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const skip = (page - 1) * limit;
  const status = req.query.status;
  const search = req.query.search;

  console.log('📋 Fetching trip history for driver:', req.user.id);
  console.log('📊 Query params:', { page, limit, status, search });

  // Build query
  let query = { driverId: req.user.id };
  
  if (status && status !== 'all') {
    query.status = status;
  }

  // Get trips with populated data
  let tripsQuery = Trip.find(query)
    .populate('routeId')
    .populate('vehicleId')
    .sort({ departureTime: -1 }) // Most recent first
    .skip(skip)
    .limit(limit);

  // Apply search if provided
  if (search && search.trim()) {
    const searchRegex = new RegExp(search, 'i');
    tripsQuery = tripsQuery.or([
      { 'routeId.origin': searchRegex },
      { 'routeId.destination': searchRegex },
      { origin: searchRegex },
      { destination: searchRegex }
    ]);
  }

  const trips = await tripsQuery.lean();
  const total = await Trip.countDocuments(query);

  console.log(`✅ Found ${trips.length} trips for driver`);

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