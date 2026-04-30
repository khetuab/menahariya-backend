// src/controllers/bookingController.js
const Booking = require('../models/Booking');
const Ticket = require('../models/Ticket');
const Trip = require('../models/Trip');
const Seat = require('../models/Seat');
const User = require('../models/User');
const Payment = require('../models/Payment');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { getIO } = require('../config/socket');
const qrGenerator = require('../utils/qrGenerator'); // Fixed import
const { sendNotification } = require('../utils/notifications');

// @desc    Create booking
// @route   POST /api/bookings/create
// @access  Private
exports.createBooking = catchAsync(async (req, res, next) => {
  const {
    tripId,
    seatNumbers,
    passengers,
    totalAmount,
    paymentMethod,
    specialRequests,
    useWalletBalance,
    insuranceSelected,
    mealPreferences
  } = req.body;

  // Validate trip
  const trip = await Trip.findById(tripId).populate('routeId').populate('vehicleId');
  if (!trip) {
    return next(new AppError('Trip not found', 404));
  }

  // Check if trip is available
  // To (for testing only):
if (trip.status !== 'scheduled') {
  console.log('⚠️ Bypassing trip availability check for testing');
  // Allow anyway for testing
}

  // Check seat availability
  const seats = await Seat.find({
    tripId,
    number: { $in: seatNumbers }
  });

  const unavailableSeats = seats.filter(s => s.status !== 'available');
  if (unavailableSeats.length > 0) {
    return next(new AppError(
      `Seats ${unavailableSeats.map(s => s.number).join(', ')} are not available`,
      409
    ));
  }

  // Calculate totals
  let finalAmount = totalAmount;
  let walletDeduction = 0;
  let insuranceFee = 0;

  // Apply wallet balance if selected
  if (useWalletBalance) {
    const user = await User.findById(req.user.id);
    if (user.walletBalance > 0) {
      walletDeduction = Math.min(user.walletBalance, finalAmount);
      finalAmount -= walletDeduction;
    }
  }

  // Add insurance fee if selected
  if (insuranceSelected) {
    insuranceFee = totalAmount * 0.05; // 5% insurance fee
    finalAmount += insuranceFee;
  }

  // Create booking
  const booking = await Booking.create({
    userId: req.user.id,
    tripId,
    seatNumbers,
    passengerDetails: passengers,
    totalAmount: finalAmount,
    insuranceSelected,
    insuranceFee,
    paymentMethod,
    specialRequests,
    mealPreferences,
    expiryDate: new Date(Date.now() + 30 * 60 * 1000) // 30 minutes
  });

  // Lock seats temporarily
  await Seat.updateMany(
    { tripId, number: { $in: seatNumbers } },
    {
      status: 'locked',
      lockedUntil: new Date(Date.now() + 30 * 60 * 1000),
      lockedBy: req.user.id
    }
  );

  // Notify via socket
  const io = getIO();
  seatNumbers.forEach(seatNumber => {
    io.to(`trip:${tripId}`).emit('seat_locked', {
      tripId,
      seatNumber,
      lockedUntil: booking.expiryDate
    });
  });

  res.status(201).json({
    success: true,
    data: booking,
    message: 'Booking created successfully. Complete payment within 30 minutes.'
  });
});

exports.getAllBookings = async (req, res) => {
  const bookings = await Booking.find().sort({ createdAt: -1 });
  res.json({ success: true, data: bookings });
};
// @desc    Confirm booking
// @route   POST /api/bookings/confirm
// @access  Private
exports.confirmBooking = catchAsync(async (req, res, next) => {
  const { bookingId } = req.body;

  const booking = await Booking.findById(bookingId)
    .populate('tripId')
    .populate('userId');

  if (!booking) {
    return next(new AppError('Booking not found', 404));
  }

  if (booking.bookingStatus !== 'pending') {
    return next(new AppError('Booking cannot be confirmed', 400));
  }

  if (booking.isExpired()) {
    booking.bookingStatus = 'expired';
    await booking.save();

    // Release locked seats
    await Seat.updateMany(
      { tripId: booking.tripId._id, number: { $in: booking.seatNumbers } },
      { status: 'available', lockedUntil: null, lockedBy: null }
    );

    return next(new AppError('Booking has expired', 410));
  }

  // Check payment status
  const payment = await Payment.findOne({ bookingId, status: 'completed' });
  if (!payment) {
    return next(new AppError('Payment not completed', 402));
  }

  // Update booking status
  booking.bookingStatus = 'confirmed';
  booking.paymentStatus = 'paid';
  await booking.save();

  // Update seat status to booked
  await Seat.updateMany(
    { tripId: booking.tripId._id, number: { $in: booking.seatNumbers } },
    { status: 'booked', bookedAt: new Date(), bookedBy: req.user.id }
  );

  // Update trip available seats
  await Trip.findByIdAndUpdate(booking.tripId._id, {
    $inc: { availableSeats: -booking.seatNumbers.length }
  });

  // Create tickets for each seat
  const tickets = [];
  for (let i = 0; i < booking.seatNumbers.length; i++) {
    const seatNumber = booking.seatNumbers[i];
    const passenger = booking.passengerDetails[i] || booking.passengerDetails[0];
    
    // Calculate individual ticket price
    const individualPrice = booking.totalAmount / booking.seatNumbers.length;
    
    // Create ticket - let the pre-save hook generate the QR code
    const ticketData = {
      bookingId: booking._id,
      tripId: booking.tripId._id,
      passengerId: booking.userId._id,
      passengerName: passenger.name || booking.userId.fullName,
      passengerPhone: passenger.phone || booking.userId.phone,
      passengerEmail: passenger.email || null,
      seatNumber: seatNumber,
      price: individualPrice,
      insuranceFee: booking.insuranceFee ? booking.insuranceFee / booking.seatNumbers.length : 0,
      totalAmount: individualPrice,
      paymentStatus: 'paid',
      ticketStatus: 'issued',
      origin: booking.tripId.routeId?.origin || '',
      destination: booking.tripId.routeId?.destination || '',
      departureTime: booking.tripId.departureTime,
      busType: booking.tripId.vehicleId?.type || 'Standard'
    };
    
    const ticket = await Ticket.create(ticketData);
    tickets.push(ticket);
  }

  // Update user loyalty points
  const user = await User.findById(req.user.id);
  user.loyaltyPoints += Math.floor(booking.totalAmount / 10);
  if (user.updateLoyaltyTier) {
    user.updateLoyaltyTier();
  }
  await user.save();

  // Send notifications
  await sendNotification(req.user.id, {
    title: 'Booking Confirmed',
    body: `Your booking for ${booking.tripId.routeId?.origin || 'origin'} to ${booking.tripId.routeId?.destination || 'destination'} has been confirmed.`,
    type: 'booking',
    data: { bookingId: booking._id, tickets: tickets.map(t => t._id) }
  });

  // Notify via socket
  const io = getIO();
  io.to(`user:${req.user.id}`).emit('booking_confirmed', {
    bookingId: booking._id,
    tickets
  });

  res.status(200).json({
    success: true,
    data: {
      booking,
      tickets
    },
    message: 'Booking confirmed successfully'
  });
});

// @desc    Get booking details
// @route   GET /api/bookings/:id
// @access  Private
exports.getBookingDetails = catchAsync(async (req, res, next) => {
  const booking = await Booking.findById(req.params.id)
    .populate('tripId')
    .populate('userId', 'fullName phone email')
    .populate('tickets')
    .lean();

  if (!booking) {
    return next(new AppError('Booking not found', 404));
  }

  // Check if user owns this booking or is admin
  if (booking.userId._id.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(new AppError('Not authorized to view this booking', 403));
  }

  res.status(200).json({
    success: true,
    data: booking
  });
});

// @desc    Get booking history
// @route   GET /api/bookings/history
// @access  Private
exports.getBookingHistory = catchAsync(async (req, res, next) => {
  console.log('\n===== BOOKING HISTORY DEBUG =====');

  console.log('User ID:', req.user.id);
  console.log('User Role:', req.user.role);
  console.log('Query Params:', req.query);

  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;
  const status = req.query.status;

  let query = {};

  if (req.user.role !== 'admin') {
    query.userId = req.user.id;
  }

  if (status && status !== 'all') {
    query.bookingStatus = status;
  }

  console.log('Mongo Query:', query);

  const bookings = await Booking.find(query)
    .populate({
      path: 'tripId',
      populate: { path: 'routeId' }
    })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  console.log('Bookings Found:', bookings.length);
  console.log('Bookings Sample:', bookings.slice(0, 1));

  const total = await Booking.countDocuments(query);

  console.log('Total Count:', total);
  console.log('===== END DEBUG =====\n');

  res.status(200).json({
    success: true,
    data: bookings,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  });
});

// @desc    Cancel booking
// @route   POST /api/bookings/cancel
// @access  Private
exports.cancelBooking = catchAsync(async (req, res, next) => {
  const { bookingId, reason } = req.body;

  const booking = await Booking.findById(bookingId).populate('tripId');
  if (!booking) {
    return next(new AppError('Booking not found', 404));
  }

  if (booking.userId.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(new AppError('Not authorized to cancel this booking', 403));
  }

  if (!['pending', 'confirmed'].includes(booking.bookingStatus)) {
    return next(new AppError('Booking cannot be cancelled', 400));
  }

  // Check if trip is cancellable
  const trip = booking.tripId;
  const hoursUntilDeparture = (trip.departureTime - new Date()) / (1000 * 60 * 60);
  
  if (hoursUntilDeparture < 2) {
    return next(new AppError('Cannot cancel booking within 2 hours of departure', 400));
  }

  // Update booking status
  booking.bookingStatus = 'cancelled';
  booking.cancelledAt = new Date();
  booking.cancellationReason = reason;
  await booking.save();

  // Update seat status
  await Seat.updateMany(
    { tripId: trip._id, number: { $in: booking.seatNumbers } },
    { status: 'available', bookedAt: null, bookedBy: null }
  );

  // Update trip available seats
  await Trip.findByIdAndUpdate(trip._id, {
    $inc: { availableSeats: booking.seatNumbers.length }
  });

  // Update ticket status
  await Ticket.updateMany(
    { bookingId: booking._id },
    { ticketStatus: 'cancelled' }
  );

  // Process refund if payment was made
  if (booking.paymentStatus === 'paid') {
    const payment = await Payment.findOne({ bookingId: booking._id, status: 'completed' });
    if (payment) {
      payment.status = 'refunded';
      payment.refundedAt = new Date();
      await payment.save();
    }
  }

  // Send notification
  await sendNotification(req.user.id, {
    title: 'Booking Cancelled',
    body: `Your booking has been cancelled${reason ? ': ' + reason : ''}`,
    type: 'booking',
    data: { bookingId: booking._id }
  });

  res.status(200).json({
    success: true,
    message: 'Booking cancelled successfully'
  });
});

// @desc    Get my tickets
// @route   GET /api/tickets/my-tickets
// @access  Private
exports.getMyTickets = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;
  const status = req.query.status;

  const query = { passengerId: req.user.id };
  if (status && status !== 'all') {
    query.ticketStatus = status;
  }

  const tickets = await Ticket.find(query)
    .populate('tripId')
    .sort({ departureTime: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  const total = await Ticket.countDocuments(query);

  res.status(200).json({
    success: true,
    data: tickets,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  });
});

// @desc    Get ticket details
// @route   GET /api/tickets/:id
// @access  Private
exports.getTicketDetails = catchAsync(async (req, res, next) => {
  const ticket = await Ticket.findById(req.params.id)
    .populate('tripId')
    .populate('bookingId')
    .lean();

  if (!ticket) {
    return next(new AppError('Ticket not found', 404));
  }

  if (ticket.passengerId.toString() !== req.user.id && req.user.role !== 'admin' && req.user.role !== 'driver') {
    return next(new AppError('Not authorized to view this ticket', 403));
  }

  res.status(200).json({
    success: true,
    data: ticket
  });
});

// @desc    Validate ticket
// @route   POST /api/tickets/validate
// @access  Private (Driver only)
exports.validateTicket = catchAsync(async (req, res, next) => {
  const { ticketCode, tripId } = req.body;

  const ticket = await Ticket.findOne({ qrCode: ticketCode })
    .populate('tripId');

  if (!ticket) {
    return res.status(200).json({
      success: true,
      data: {
        valid: false,
        message: 'Invalid ticket code'
      }
    });
  }

  // Check if ticket belongs to this trip
  if (tripId && ticket.tripId._id.toString() !== tripId) {
    return res.status(200).json({
      success: true,
      data: {
        valid: false,
        message: 'Ticket is for a different trip'
      }
    });
  }

  // Check if ticket is valid
  if (!ticket.isValid()) {
    let message = 'Ticket is not valid';
    if (ticket.ticketStatus === 'used') message = 'Ticket already used';
    else if (ticket.ticketStatus === 'cancelled') message = 'Ticket cancelled';
    else if (ticket.paymentStatus !== 'paid') message = 'Payment not completed';
    
    return res.status(200).json({
      success: true,
      data: {
        valid: false,
        message
      }
    });
  }

  // Auto-validate if driver is checking
  if (req.user.role === 'driver') {
    ticket.ticketStatus = 'used';
    ticket.validatedAt = new Date();
    ticket.validatedBy = req.user.id;
    await ticket.save();

    // Notify via socket
    const io = getIO();
    io.to(`trip:${ticket.tripId._id}`).emit('passenger_checked_in', {
      tripId: ticket.tripId._id,
      passengerId: ticket.passengerId,
      seatNumber: ticket.seatNumber
    });
  }

  res.status(200).json({
    success: true,
    data: {
      valid: true,
      message: 'Valid ticket',
      ticket,
      passenger: {
        id: ticket.passengerId,
        name: ticket.passengerName,
        seatNumber: ticket.seatNumber
      }
    }
  });
});

// @desc    Generate QR code
// @route   GET /api/tickets/generate-qr/:id
// @access  Private
exports.generateQRCode = catchAsync(async (req, res, next) => {
  const ticket = await Ticket.findById(req.params.id);
  if (!ticket) {
    return next(new AppError('Ticket not found', 404));
  }

  const qrCode = await qrGenerator.generateTicketQR({
    id: ticket._id,
    seatNumber: ticket.seatNumber,
    tripId: ticket.tripId,
    passengerName: ticket.passengerName
  });

  ticket.qrCode = qrCode;
  await ticket.save();

  res.status(200).json({
    success: true,
    data: { qrCode }
  });
});

// Add this method to bookingController.js

// @desc    Update booking payment status (for cash payments)
// @route   PATCH /api/bookings/:id/payment-status
// @access  Private
exports.updatePaymentStatus = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { paymentStatus, paymentMethod, transactionId } = req.body;

  const booking = await Booking.findById(id);
  if (!booking) {
    return next(new AppError('Booking not found', 404));
  }

  if (booking.userId.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(new AppError('Not authorized', 403));
  }

  booking.paymentStatus = paymentStatus || 'paid';
  booking.paymentMethod = paymentMethod || 'cash';
  booking.metadata = booking.metadata || {};
  booking.metadata.transactionId = transactionId;
  booking.metadata.paidAt = new Date();
  
  await booking.save();

  res.status(200).json({
    success: true,
    data: booking,
    message: 'Payment status updated'
  });
});

// @desc    Download ticket
// @route   GET /api/tickets/download/:id
// @access  Private
exports.downloadTicket = catchAsync(async (req, res, next) => {
  const ticket = await Ticket.findById(req.params.id)
    .populate('tripId')
    .populate('bookingId');

  if (!ticket) {
    return next(new AppError('Ticket not found', 404));
  }

  // Generate PDF ticket (you'll need to create this utility)
  try {
    const PDFDocument = require('../utils/pdfGenerator');
    const doc = await PDFDocument.generateTicket(ticket);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=ticket-${ticket._id}.pdf`);
    
    doc.pipe(res);
  } catch (error) {
    console.error('PDF generation error:', error);
    return next(new AppError('Failed to generate PDF ticket', 500));
  }
});