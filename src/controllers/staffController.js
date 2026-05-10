// backend/src/controllers/staffController.js
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const Booking = require('../models/Booking');
const Trip = require('../models/Trip');
const Cargo = require('../models/Cargo');
const Ticket = require('../models/Ticket');

// ==================== TICKETING STAFF CONTROLLERS ====================

exports.getTicketingStats = catchAsync(async (req, res, next) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const [todayBookings, pendingBookings, todayRevenue, activeTrips] = await Promise.all([
    Booking.countDocuments({ createdAt: { $gte: today } }),
    Booking.countDocuments({ paymentStatus: 'pending' }),
    Booking.aggregate([
      { $match: { createdAt: { $gte: today }, paymentStatus: 'paid' } },
      { $group: { _id: null, total: { $sum: '$totalAmount' } } }
    ]),
    Trip.countDocuments({ status: 'scheduled', departureTime: { $gt: new Date() } })
  ]);

  res.status(200).json({
    success: true,
    data: {
      todayBookings: todayBookings || 0,
      pendingBookings: pendingBookings || 0,
      todayRevenue: todayRevenue[0]?.total || 0,
      activeTrips: activeTrips || 0
    }
  });
});

exports.getAllBookings = catchAsync(async (req, res, next) => {
  const { page = 1, limit = 20, status, search } = req.query;
  const query = {};
  
  if (status && status !== 'all') query.bookingStatus = status;
  if (search) {
    query.$or = [
      { 'passengerDetails.name': { $regex: search, $options: 'i' } },
      { 'passengerDetails.phone': { $regex: search, $options: 'i' } }
    ];
  }
  
  const bookings = await Booking.find(query)
    .populate('tripId', 'origin destination departureTime')
    .populate('userId', 'fullName phone')
    .sort({ createdAt: -1 })
    .skip((parseInt(page) - 1) * parseInt(limit))
    .limit(parseInt(limit));
  
  const total = await Booking.countDocuments(query);
  
  res.status(200).json({
    success: true,
    data: bookings,
    pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) }
  });
});

exports.getBookingDetails = catchAsync(async (req, res, next) => {
  const booking = await Booking.findById(req.params.id)
    .populate('tripId')
    .populate('userId', 'fullName phone email');
  
  if (!booking) return next(new AppError('Booking not found', 404));
  
  res.status(200).json({ success: true, data: booking });
});

exports.updateBookingPayment = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { paymentStatus, paymentMethod, transactionId } = req.body;
  
  const booking = await Booking.findById(id);
  if (!booking) return next(new AppError('Booking not found', 404));
  
  booking.paymentStatus = paymentStatus || 'paid';
  booking.paymentMethod = paymentMethod || 'cash';
  booking.metadata = { ...booking.metadata, transactionId, paidAt: new Date() };
  await booking.save();
  
  res.status(200).json({ success: true, data: booking, message: 'Payment status updated' });
});

exports.cancelBooking = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { reason } = req.body;
  
  const booking = await Booking.findById(id);
  if (!booking) return next(new AppError('Booking not found', 404));
  if (booking.bookingStatus === 'confirmed') return next(new AppError('Cannot cancel confirmed booking', 400));
  
  booking.bookingStatus = 'cancelled';
  booking.cancellationReason = reason || 'Cancelled by staff';
  await booking.save();
  
  res.status(200).json({ success: true, message: 'Booking cancelled successfully' });
});

exports.getAllTrips = catchAsync(async (req, res, next) => {
  const { page = 1, limit = 20, status, date } = req.query;
  const query = {};
  
  if (status && status !== 'all') query.status = status;
  if (date) {
    const startDate = new Date(date);
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date(date);
    endDate.setHours(23, 59, 59, 999);
    query.departureTime = { $gte: startDate, $lte: endDate };
  }
  
  const trips = await Trip.find(query)
    .populate('routeId')
    .populate('vehicleId')
    .populate('driverId', 'fullName phone')
    .sort({ departureTime: 1 })
    .skip((parseInt(page) - 1) * parseInt(limit))
    .limit(parseInt(limit));
  
  const total = await Trip.countDocuments(query);
  
  res.status(200).json({
    success: true,
    data: trips,
    pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) }
  });
});

exports.getTripDetails = catchAsync(async (req, res, next) => {
  const trip = await Trip.findById(req.params.id)
    .populate('routeId')
    .populate('vehicleId')
    .populate('driverId', 'fullName phone');
  
  if (!trip) return next(new AppError('Trip not found', 404));
  
  res.status(200).json({ success: true, data: trip });
});

// ==================== CARGO STAFF CONTROLLERS ====================

exports.getCargoStats = catchAsync(async (req, res, next) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const [todayCargo, pendingCargo, inTransitCargo, deliveredToday] = await Promise.all([
    Cargo.countDocuments({ registeredDate: { $gte: today } }),
    Cargo.countDocuments({ status: 'registered' }),
    Cargo.countDocuments({ status: 'in_transit' }),
    Cargo.countDocuments({ status: 'delivered', deliveredDate: { $gte: today } })
  ]);
  
  res.status(200).json({
    success: true,
    data: {
      todayCargo: todayCargo || 0,
      pendingCargo: pendingCargo || 0,
      inTransitCargo: inTransitCargo || 0,
      deliveredToday: deliveredToday || 0
    }
  });
});

exports.getAllCargo = catchAsync(async (req, res, next) => {
  const { page = 1, limit = 20, status, search } = req.query;
  const query = {};
  
  if (status && status !== 'all') query.status = status;
  if (search) {
    query.$or = [
      { trackingCode: { $regex: search, $options: 'i' } },
      { senderName: { $regex: search, $options: 'i' } },
      { receiverName: { $regex: search, $options: 'i' } }
    ];
  }
  
  const cargoList = await Cargo.find(query)
    .populate('tripId', 'origin destination departureTime')
    .sort({ createdAt: -1 })
    .skip((parseInt(page) - 1) * parseInt(limit))
    .limit(parseInt(limit));
  
  const total = await Cargo.countDocuments(query);
  
  res.status(200).json({
    success: true,
    data: cargoList,
    pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) }
  });
});

exports.getCargoDetails = catchAsync(async (req, res, next) => {
  const cargo = await Cargo.findById(req.params.id).populate('tripId');
  if (!cargo) return next(new AppError('Cargo not found', 404));
  
  res.status(200).json({ success: true, data: cargo });
});

exports.updateCargoStatus = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { status, location, notes } = req.body;
  
  const cargo = await Cargo.findById(id);
  if (!cargo) return next(new AppError('Cargo not found', 404));
  
  cargo.status = status;
  if (location) cargo.location = location;
  if (notes) cargo.notes = notes;
  
  switch(status) {
    case 'loaded': cargo.loadedDate = new Date(); break;
    case 'in_transit': cargo.inTransitDate = new Date(); break;
    case 'delivered': cargo.deliveredDate = new Date(); break;
    case 'cancelled': cargo.cancelledDate = new Date(); break;
  }
  
  await cargo.save();
  
  res.status(200).json({ success: true, data: cargo, message: 'Cargo status updated' });
});

exports.generateReceipt = catchAsync(async (req, res, next) => {
  const cargo = await Cargo.findById(req.params.id);
  if (!cargo) return next(new AppError('Cargo not found', 404));
  
  const receipt = {
    receiptNumber: `RCP-${Date.now()}`,
    trackingCode: cargo.trackingCode,
    senderName: cargo.senderName,
    receiverName: cargo.receiverName,
    weight: cargo.weight,
    fee: cargo.fee,
    status: cargo.status,
    registeredDate: cargo.registeredDate,
    origin: cargo.origin,
    destination: cargo.destination
  };
  
  res.status(200).json({ success: true, data: receipt });
});

// Add to staffController.js

// @desc    Get all trips for staff (no permission issues)
exports.getAllTripsForStaff = catchAsync(async (req, res, next) => {
  const { page = 1, limit = 20, status, date } = req.query;
  const query = { status: { $in: ['scheduled', 'in_progress', 'completed'] } };
  
  if (status && status !== 'all') query.status = status;
  if (date) {
    const startDate = new Date(date);
    startDate.setHours(0, 0, 0, 0);
    const endDate = new Date(date);
    endDate.setHours(23, 59, 59, 999);
    query.departureTime = { $gte: startDate, $lte: endDate };
  }
  
  const trips = await Trip.find(query)
    .populate('routeId')
    .populate('vehicleId')
    .sort({ departureTime: 1 })
    .skip((parseInt(page) - 1) * parseInt(limit))
    .limit(parseInt(limit));
  
  const total = await Trip.countDocuments(query);
  
  res.status(200).json({
    success: true,
    data: trips,
    pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) }
  });
});

// @desc    Get boarding list for a trip (staff version)
exports.getBoardingListForStaff = catchAsync(async (req, res, next) => {
  const { tripId } = req.params;
  
  console.log('📋 Staff fetching boarding list for trip:', tripId);
  
  // Verify trip exists
  const trip = await Trip.findById(tripId);
  if (!trip) {
    return next(new AppError('Trip not found', 404));
  }
  
  // Get tickets/booking for this trip
  const Ticket = require('../models/Ticket');
  const tickets = await Ticket.find({ 
    tripId: tripId,
    ticketStatus: { $in: ['issued', 'used'] }
  }).lean();
  
  console.log(`📋 Found ${tickets.length} tickets for trip ${tripId}`);
  
  // Transform tickets into passenger list format
  const passengers = tickets.map(ticket => ({
    id: ticket._id.toString(),
    ticketId: ticket._id,
    ticketNumber: ticket.ticketNumber || ticket._id.toString().slice(-8).toUpperCase(),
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
  
  res.status(200).json({
    success: true,
    data: passengers,
    metadata: {
      totalPassengers: passengers.length,
      checkedIn: passengers.filter(p => p.checkedIn).length,
      pending: passengers.filter(p => !p.checkedIn).length,
      tripDetails: {
        id: trip._id,
        origin: trip.origin,
        destination: trip.destination,
        departureTime: trip.departureTime
      }
    }
  });
});

// @desc    Mark passenger checked in (staff version)
exports.markPassengerCheckedInStaff = catchAsync(async (req, res, next) => {
  const { tripId, passengerId } = req.body;
  
  console.log('✈️ Staff marking passenger checked in:', { tripId, passengerId });
  
  if (!tripId || !passengerId) {
    return next(new AppError('Trip ID and Passenger ID are required', 400));
  }
  
  // Find the ticket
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
  
  res.status(200).json({
    success: true,
    message: 'Passenger checked in successfully',
    data: {
      id: ticket._id,
      name: ticket.passengerName,
      seatNumber: ticket.seatNumber,
      checkedIn: true,
      checkedInTime: ticket.validatedAt
    }
  });
});

// @desc    Validate ticket by code (staff version)
exports.validateTicketStaff = catchAsync(async (req, res, next) => {
  const { ticketCode, tripId } = req.body;
  
  console.log('🔍 Staff validating ticket:', { ticketCode, tripId });
  
  if (!ticketCode) {
    return res.status(200).json({
      success: true,
      data: { valid: false, message: 'Ticket code is required' }
    });
  }
  
  // Try multiple ways to find the ticket
  let ticket = null;
  
  // Try by QR code
  ticket = await Ticket.findOne({ qrCode: ticketCode });
  
  // Try by ID
  if (!ticket && ticketCode.length == 24) {
    try {
      ticket = await Ticket.findById(ticketCode);
    } catch (e) {}
  }
  
  // Try by ticket number
  if (!ticket) {
    ticket = await Ticket.findOne({ ticketNumber: ticketCode });
  }
  
  if (!ticket) {
    return res.status(200).json({
      success: true,
      data: { valid: false, message: 'Invalid ticket code' }
    });
  }
  
  // Check if ticket belongs to this trip
  if (tripId && ticket.tripId.toString() !== tripId) {
    return res.status(200).json({
      success: true,
      data: { valid: false, message: 'Ticket is for a different trip' }
    });
  }
  
  // Check ticket status
  if (ticket.ticketStatus === 'used') {
    return res.status(200).json({
      success: true,
      data: { valid: false, message: 'Ticket already used' }
    });
  }
  
  if (ticket.ticketStatus === 'cancelled') {
    return res.status(200).json({
      success: true,
      data: { valid: false, message: 'Ticket has been cancelled' }
    });
  }
  
  if (ticket.paymentStatus !== 'paid') {
    return res.status(200).json({
      success: true,
      data: { valid: false, message: 'Payment not completed for this ticket' }
    });
  }
  
  res.status(200).json({
    success: true,
    data: {
      valid: true,
      message: 'Valid ticket',
      passenger: {
        id: ticket._id,
        name: ticket.passengerName,
        phone: ticket.passengerPhone,
        seatNumber: ticket.seatNumber,
        ticketNumber: ticket._id.toString().slice(-8).toUpperCase()
      },
      trip: {
        id: ticket.tripId,
        origin: ticket.origin,
        destination: ticket.destination
      }
    }
  });
});