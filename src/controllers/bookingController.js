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
// In bookingController.js

// @desc    Create booking
// @route   POST /api/bookings/create
// @access  Private
// @desc    Create booking
// @route   POST /api/bookings/create
// @access  Private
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

  console.log('========================================');
  console.log('📝 CREATING BOOKING');
  console.log('========================================');
  console.log('📦 Request body:', JSON.stringify(req.body, null, 2));
  console.log('👤 User ID:', req.user.id);

  // Validate required fields
  if (!tripId) {
    console.error('❌ Missing tripId');
    return next(new AppError('Trip ID is required', 400));
  }

  if (!seatNumbers || seatNumbers.length === 0) {
    console.error('❌ Missing seatNumbers');
    return next(new AppError('At least one seat is required', 400));
  }

  if (!passengers || passengers.length === 0) {
    console.error('❌ Missing passengers');
    return next(new AppError('Passenger details are required', 400));
  }

  // Validate trip
  console.log('🔍 Finding trip:', tripId);
  const trip = await Trip.findById(tripId).populate('routeId').populate('vehicleId');
  
  if (!trip) {
    console.error('❌ Trip not found:', tripId);
    return next(new AppError('Trip not found', 404));
  }
  
  console.log('✅ Trip found:', {
    id: trip._id,
    origin: trip.routeId?.origin || trip.origin,
    destination: trip.routeId?.destination || trip.destination,
    status: trip.status
  });

  // Calculate insurance fee if selected
  let finalAmount = totalAmount;
  let insuranceFee = 0;
  
  if (insuranceSelected) {
    insuranceFee = totalAmount * 0.05;
    finalAmount += insuranceFee;
    console.log(`💰 Insurance fee: ${insuranceFee}, Total with insurance: ${finalAmount}`);
  }

  // Prepare passenger details - ensure all required fields
  const passengerDetails = passengers.map(p => ({
    name: p.name,
    phone: p.phone || '',
    email: p.email || null,
    seatNumber: p.seatNumber || seatNumbers[passengers.indexOf(p)]
  }));

  console.log('📝 Creating booking document with fields that match schema...');
  
  // Create booking - ONLY with fields that exist in schema
  const booking = await Booking.create({
    userId: req.user.id,
    tripId: tripId,
    seatNumbers: seatNumbers,
    passengerDetails: passengerDetails,
    totalAmount: finalAmount,
    paymentMethod: paymentMethod || null,
    paymentStatus: 'pending',
    bookingStatus: 'pending',
    insuranceSelected: insuranceSelected || false,
    insuranceFee: insuranceFee,
    mealPreferences: mealPreferences || [],
    specialRequests: specialRequests || null,
    expiryDate: new Date(Date.now() + 30 * 60 * 1000) // 30 minutes
  });

  console.log('✅ Booking created successfully:', {
    id: booking._id,
    bookingStatus: booking.bookingStatus,
    passengerCount: booking.passengerDetails.length,
    totalAmount: booking.totalAmount
  });

  // Lock seats temporarily
  console.log('🔒 Locking seats:', seatNumbers);
  const Seat = require('../models/Seat');
  
  for (const seatNumber of seatNumbers) {
    await Seat.findOneAndUpdate(
      { tripId, number: seatNumber },
      {
        status: 'locked',
        lockedUntil: new Date(Date.now() + 30 * 60 * 1000),
        lockedBy: req.user.id
      },
      { upsert: true }
    );
  }
  console.log('✅ Seats locked successfully');

  // Notify via socket
  try {
    const io = require('../config/socket').getIO();
    if (io) {
      seatNumbers.forEach(seatNumber => {
        io.to(`trip:${tripId}`).emit('seat_locked', {
          tripId,
          seatNumber,
          lockedUntil: booking.expiryDate
        });
      });
      console.log('📡 Socket notifications sent');
    }
  } catch (socketError) {
    console.log('⚠️ Socket notification error:', socketError.message);
  }

  console.log('========================================');
  console.log('✅ BOOKING CREATED SUCCESSFULLY');
  console.log('========================================');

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
// @access  Private// @desc    Confirm booking and create tickets after payment
// @route   POST /api/bookings/confirm
// @access  Private
// @desc    Confirm booking and create tickets after payment
// @route   POST /api/bookings/confirm
// @access  Private
exports.confirmBooking = catchAsync(async (req, res, next) => {
  const { bookingId, paymentReference } = req.body;

  console.log('✅ Confirming booking:', bookingId);

  if (!bookingId) {
    return next(new AppError('Booking ID is required', 400));
  }

  // Find booking
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    return next(new AppError('Booking not found', 404));
  }

  // Check if already confirmed
  if (booking.bookingStatus === 'confirmed') {
    console.log('⚠️ Booking already confirmed:', bookingId);
    return res.status(200).json({
      success: true,
      message: 'Booking already confirmed',
      data: booking
    });
  }

  // Check if expired
  if (booking.isExpired()) {
    return next(new AppError('Booking expired. Please create new booking.', 400));
  }

  // Get trip details
  const Trip = require('../models/Trip');
  const trip = await Trip.findById(booking.tripId).populate('routeId').populate('vehicleId');
  if (!trip) {
    return next(new AppError('Trip not found', 404));
  }

  // Update booking status
  booking.bookingStatus = 'confirmed';
  booking.paymentStatus = 'paid';
  if (paymentReference) {
    // Add payment reference to metadata since it's not in schema
    booking.metadata = booking.metadata || {};
    booking.metadata.paymentReference = paymentReference;
    booking.metadata.confirmedAt = new Date();
  }
  await booking.save();

  console.log('✅ Booking confirmed:', bookingId);

  // Create tickets for each passenger
  const crypto = require('crypto');
  const Ticket = require('../models/Ticket');
  const tickets = [];

  for (let i = 0; i < booking.passengerDetails.length; i++) {
    const passenger = booking.passengerDetails[i];
    const seatNumber = booking.seatNumbers[i];
    
    // Generate unique ticket number
    const ticketNumber = `TKT${Date.now()}${i}${Math.floor(Math.random() * 10000)}`;
    
    // Generate QR code
    const qrData = `${booking.tripId}|${seatNumber}|${booking.userId}|${Date.now()}`;
    const qrCode = crypto.createHash('md5').update(qrData).digest('hex');
    
    const ticket = await Ticket.create({
      ticketNumber: ticketNumber,
      tripId: booking.tripId,
      bookingId: booking._id,
      passengerId: booking.userId,
      passengerName: passenger.name,
      passengerPhone: passenger.phone,
      passengerEmail: passenger.email || null,
      seatNumber: seatNumber,
      price: booking.totalAmount / booking.passengerDetails.length,
      totalAmount: booking.totalAmount,
      insuranceFee: booking.insuranceFee / booking.passengerDetails.length,
      status: 'issued',
      ticketStatus: 'issued',
      paymentStatus: 'paid',
      origin: trip.routeId?.origin || trip.origin,
      destination: trip.routeId?.destination || trip.destination,
      departureTime: trip.departureTime,
      arrivalTime: trip.arrivalTime,
      busType: trip.vehicleId?.type || 'Standard',
      qrCode: qrCode,
      issuedAt: new Date()
    });
    
    tickets.push(ticket);
    console.log(`🎫 Ticket created for ${passenger.name} - Seat ${seatNumber} - Ticket# ${ticketNumber}`);
  }

  // Update booking with ticket IDs (store in metadata since no ticketIds field in schema)
  booking.metadata = booking.metadata || {};
  booking.metadata.ticketIds = tickets.map(t => t._id);
  await booking.save();

  // Update seats to booked status
  const Seat = require('../models/Seat');
  for (const seatNumber of booking.seatNumbers) {
    await Seat.findOneAndUpdate(
      { tripId: booking.tripId, number: seatNumber },
      {
        status: 'booked',
        bookedBy: booking.userId,
        bookedAt: new Date(),
        lockedUntil: null,
        lockedBy: null
      },
      { upsert: true }
    );
  }
  console.log(`✅ Seats ${booking.seatNumbers.join(', ')} updated to booked status`);

  // Send notifications
  try {
    const io = require('../config/socket').getIO();
    if (io) {
      io.to(`user:${booking.userId}`).emit('booking_confirmed', {
        bookingId: booking._id,
        tickets: tickets.map(t => ({ 
          id: t._id, 
          ticketNumber: t.ticketNumber, 
          seatNumber: t.seatNumber,
          passengerName: t.passengerName
        }))
      });
      console.log('📡 Socket notification sent to user');
    }
  } catch (socketError) {
    console.log('⚠️ Socket notification failed:', socketError.message);
  }

  res.status(200).json({
    success: true,
    message: 'Booking confirmed and tickets created successfully',
    data: {
      booking,
      tickets
    }
  });
});

// @desc    Update booking status (Admin only)
// @route   PATCH /api/bookings/admin/bookings/:id/status
// @access  Private/Admin
exports.updateBookingStatus = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { bookingStatus } = req.body;

  const booking = await Booking.findById(id);
  if (!booking) {
    return next(new AppError('Booking not found', 404));
  }

  booking.bookingStatus = bookingStatus;
  await booking.save();

  res.status(200).json({
    success: true,
    data: booking,
    message: 'Booking status updated successfully'
  });
});

// @desc    Update payment status (Admin only)
// @route   PATCH /api/bookings/admin/bookings/:id/payment
// @access  Private/Admin
exports.updatePaymentStatus = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { paymentStatus } = req.body;

  const booking = await Booking.findById(id);
  if (!booking) {
    return next(new AppError('Booking not found', 404));
  }

  booking.paymentStatus = paymentStatus;
  await booking.save();

  res.status(200).json({
    success: true,
    data: booking,
    message: 'Payment status updated successfully'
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