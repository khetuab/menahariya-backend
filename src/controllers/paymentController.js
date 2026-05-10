const Payment = require('../models/Payment');
const Booking = require('../models/Booking');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { getIO } = require('../config/socket');
const { processTelebirrPayment } = require('../utils/telebirr');
const { processCbeBirrPayment } = require('../utils/cbeBirr');
const { sendNotification } = require('../utils/notifications');

// @desc    Initiate payment
// @route   POST /api/payments/initiate
// @access  Private
exports.initiatePayment = catchAsync(async (req, res, next) => {
  const {
    bookingId,
    amount,
    method,
    paymentDetails,
    useWallet
  } = req.body;

  const booking = await Booking.findById(bookingId);
  if (!booking) {
    return next(new AppError('Booking not found', 404));
  }

  if (booking.userId.toString() !== req.user.id) {
    return next(new AppError('Not authorized', 403));
  }

  // Create payment record
  const payment = await Payment.create({
    bookingId,
    userId: req.user.id,
    amount,
    method,
    status: 'pending',
    metadata: paymentDetails
  });

  // Process based on payment method
  let result;
  switch (method) {
    case 'telebirr':
      result = await processTelebirrPayment({
        amount,
        phone: paymentDetails?.phone,
        transactionId: payment._id.toString()
      });
      break;
    case 'cbe_birr':
      result = await processCbeBirrPayment({
        amount,
        phone: paymentDetails?.phone,
        transactionId: payment._id.toString()
      });
      break;
    case 'wallet':
      result = await processWalletPayment(req.user.id, amount, payment, booking);
      break;
    default:
      return next(new AppError('Invalid payment method', 400));
  }

  if (result.success) {
    payment.transactionId = result.transactionId;
    payment.providerData = result.providerData;
    await payment.save();
  }

  res.status(200).json({
    success: true,
    data: {
      paymentId: payment._id,
      ...result
    }
  });
});

// @desc    Process wallet payment
const processWalletPayment = async (userId, amount, payment, booking) => {
  const user = await User.findById(userId);
  
  if (user.walletBalance < amount) {
    payment.status = 'failed';
    payment.failureReason = 'Insufficient wallet balance';
    await payment.save();
    
    return { success: false, message: 'Insufficient wallet balance' };
  }

  // Deduct from wallet
  user.walletBalance -= amount;
  await user.save();

  // Complete payment
  payment.complete(`WALLET-${Date.now()}`);
  await payment.save();

  return { 
    success: true, 
    transactionId: payment.transactionId,
    message: 'Payment successful'
  };
};

// @desc    Telebirr payment
// @route   POST /api/payments/telebirr
// @access  Private
exports.telebirrPayment = catchAsync(async (req, res, next) => {
  const { bookingId, amount, phone } = req.body;

  const payment = await Payment.create({
    bookingId,
    userId: req.user.id,
    amount,
    method: 'telebirr',
    status: 'pending'
  });

  const result = await processTelebirrPayment({
    amount,
    phone,
    transactionId: payment._id.toString()
  });

  if (result.success) {
    payment.transactionId = result.transactionId;
    payment.providerData = result.providerData;
    await payment.save();
  }

  res.status(200).json({
    success: true,
    data: {
      paymentId: payment._id,
      ...result
    }
  });
});

// @desc    CBE Birr payment
// @route   POST /api/payments/cbe
// @access  Private
exports.cbeBirrPayment = catchAsync(async (req, res, next) => {
  const { bookingId, amount, phone } = req.body;

  const payment = await Payment.create({
    bookingId,
    userId: req.user.id,
    amount,
    method: 'cbe_birr',
    status: 'pending'
  });

  const result = await processCbeBirrPayment({
    amount,
    phone,
    transactionId: payment._id.toString()
  });

  if (result.success) {
    payment.transactionId = result.transactionId;
    payment.providerData = result.providerData;
    await payment.save();
  }

  res.status(200).json({
    success: true,
    data: {
      paymentId: payment._id,
      ...result
    }
  });
});

// @desc    Verify payment
// @route   GET /api/payments/verify/:id
// @access  Private
exports.verifyPayment = catchAsync(async (req, res, next) => {
  const payment = await Payment.findById(req.params.id)
    .populate('bookingId');

  if (!payment) {
    return next(new AppError('Payment not found', 404));
  }

  // In a real implementation, you would verify with the payment provider
  // For demo, we'll simulate verification

  if (payment.status === 'pending') {
    // Simulate payment verification
    payment.status = 'completed';
    payment.completedAt = new Date();
    await payment.save();

    // Update booking payment status
    await Booking.findByIdAndUpdate(payment.bookingId._id, {
      paymentStatus: 'paid'
    });

    // Send notification
    await sendNotification(payment.userId, {
      title: 'Payment Successful',
      body: `Your payment of ETB ${payment.amount} has been completed.`,
      type: 'payment',
      data: { paymentId: payment._id }
    });

    // Notify via socket
    const io = getIO();
    io.to(`user:${payment.userId}`).emit('payment_confirmed', {
      paymentId: payment._id,
      status: 'completed'
    });
  }

  res.status(200).json({
    success: true,
    data: {
      status: payment.status,
      completedAt: payment.completedAt,
      transactionId: payment.transactionId
    }
  });
});

// @desc    Get payment status
// @route   GET /api/payments/status/:id
// @access  Private
exports.getPaymentStatus = catchAsync(async (req, res, next) => {
  const payment = await Payment.findById(req.params.id);

  if (!payment) {
    return next(new AppError('Payment not found', 404));
  }

  res.status(200).json({
    success: true,
    data: {
      status: payment.status,
      method: payment.method,
      amount: payment.amount,
      completedAt: payment.completedAt,
      failureReason: payment.failureReason
    }
  });
});

// @desc    Get payment methods
// @route   GET /api/payments/methods
// @access  Public
exports.getPaymentMethods = catchAsync(async (req, res, next) => {
  const methods = [
    {
      id: 'telebirr',
      name: 'Telebirr',
      code: 'telebirr',
      icon: '/icons/telebirr.png',
      minAmount: 1,
      maxAmount: 50000,
      isActive: true
    },
    {
      id: 'cbe_birr',
      name: 'CBE Birr',
      code: 'cbe_birr',
      icon: '/icons/cbe_birr.png',
      minAmount: 1,
      maxAmount: 50000,
      isActive: true
    },
    {
      id: 'card',
      name: 'Card Payment',
      code: 'card',
      icon: '/icons/card.png',
      minAmount: 1,
      maxAmount: 100000,
      isActive: true
    },
    {
      id: 'wallet',
      name: 'Wallet Balance',
      code: 'wallet',
      icon: '/icons/wallet.png',
      isActive: true
    },
    {
      id: 'cash',
      name: 'Pay at Station',
      code: 'cash',
      icon: '/icons/cash.png',
      isActive: true
    }
  ];

  res.status(200).json({
    success: true,
    data: methods
  });
});

// @desc    Process refund
// @route   POST /api/payments/refund
// @access  Private (Admin)
exports.processRefund = catchAsync(async (req, res, next) => {
  const { paymentId, amount, reason } = req.body;

  const payment = await Payment.findById(paymentId).populate('bookingId');
  if (!payment) {
    return next(new AppError('Payment not found', 404));
  }

  if (payment.status !== 'completed') {
    return next(new AppError('Payment cannot be refunded', 400));
  }

  const refundAmount = amount || payment.amount;

  // Process refund with provider
  // In real implementation, you would call the payment provider's refund API

  payment.status = 'refunded';
  payment.refundedAt = new Date();
  payment.metadata = payment.metadata || {};
  payment.metadata.refund = {
    amount: refundAmount,
    reason,
    processedAt: new Date()
  };
  await payment.save();

  // Update booking
  await Booking.findByIdAndUpdate(payment.bookingId._id, {
    paymentStatus: 'refunded'
  });

  // Add money back to wallet if needed
  if (payment.method === 'wallet') {
    await User.findByIdAndUpdate(payment.userId, {
      $inc: { walletBalance: refundAmount }
    });
  }

  // Send notification
  await sendNotification(payment.userId, {
    title: 'Refund Processed',
    body: `Your refund of ETB ${refundAmount} has been processed.`,
    type: 'payment',
    data: { paymentId: payment._id }
  });

  res.status(200).json({
    success: true,
    message: 'Refund processed successfully'
  });
});

// @desc    Get payment history
// @route   GET /api/payments/history
// @access  Private
exports.getPaymentHistory = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;
  const status = req.query.status;

  const query = { userId: req.user.id };
  if (status && status !== 'all') {
    query.status = status;
  }

  const payments = await Payment.find(query)
    .populate('bookingId')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  const total = await Payment.countDocuments(query);

  res.status(200).json({
    success: true,
    data: payments,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  });
});
// Add to paymentController.js

// Add this method to paymentController.js

// @desc    Process cash payment (for testing)
// @route   POST /api/payments/cash
// @access  Private
exports.processCashPayment = catchAsync(async (req, res, next) => {
  const { bookingId, amount, station } = req.body;

  console.log('========================================');
  console.log('💰 PROCESSING CASH PAYMENT');
  console.log('========================================');
  console.log('📦 Request body:', { bookingId, amount, station });

  // Find booking
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    console.error('❌ Booking not found:', bookingId);
    return next(new AppError('Booking not found', 404));
  }

  console.log('✅ Booking found:', {
    id: booking._id,
    status: booking.bookingStatus,
    paymentStatus: booking.paymentStatus,
    passengerCount: booking.passengerDetails?.length,
    seatNumbers: booking.seatNumbers,
    passengerDetails: booking.passengerDetails
  });

  // Check authorization
  if (booking.userId.toString() !== req.user.id && req.user.role !== 'admin') {
    console.error('❌ Unauthorized access');
    return next(new AppError('Not authorized', 403));
  }

  // Check if payment already exists
  let payment = await Payment.findOne({ bookingId });
  
  if (!payment) {
    console.log('📝 Creating new payment record...');
    payment = await Payment.create({
      bookingId,
      userId: req.user.id,
      amount: amount,
      method: 'cash',
      status: 'completed',
      transactionId: `CASH-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
      reference: bookingId,
      completedAt: new Date(),
      metadata: {
        station: station || 'Bus Station',
        paymentType: 'cash',
        isTestPayment: true
      }
    });
    console.log('✅ Payment created:', payment._id);
  } else {
    console.log('📝 Updating existing payment record...');
    payment.status = 'completed';
    payment.amount = amount;
    payment.completedAt = new Date();
    await payment.save();
    console.log('✅ Payment updated:', payment._id);
  }

  // Update booking payment status
  booking.paymentStatus = 'paid';
  booking.paymentMethod = 'cash';
  await booking.save();
  console.log('✅ Booking payment status updated to: paid');

  // ========== CREATE TICKETS FOR ALL PASSENGERS ==========
  console.log('========================================');
  console.log('🎫 CREATING TICKETS FOR BOOKING');
  console.log('========================================');
  
  const Trip = require('../models/Trip');
  const Ticket = require('../models/Ticket');
  const Seat = require('../models/Seat');
  const crypto = require('crypto');
  
  // Get trip details
  const trip = await Trip.findById(booking.tripId).populate('routeId').populate('vehicleId');
  if (!trip) {
    console.error('❌ Trip not found:', booking.tripId);
  } else {
    console.log('✅ Trip found:', {
      id: trip._id,
      origin: trip.routeId?.origin || trip.origin,
      destination: trip.routeId?.destination || trip.destination,
      departureTime: trip.departureTime
    });
  }
  
  // Update booking status to confirmed
  if (booking.bookingStatus !== 'confirmed') {
    booking.bookingStatus = 'confirmed';
    await booking.save();
    console.log('✅ Booking status updated to: confirmed');
  }
  
  // FIRST: Delete any existing tickets for this booking to avoid duplicates
  const existingTickets = await Ticket.find({ bookingId: booking._id });
  if (existingTickets.length > 0) {
    console.log(`🗑️ Deleting ${existingTickets.length} existing tickets before recreating...`);
    await Ticket.deleteMany({ bookingId: booking._id });
  }
  
  // Create fresh tickets for ALL passengers
  const tickets = [];
  const ticketsPerPassenger = booking.totalAmount / booking.passengerDetails.length;
  
  console.log(`📝 Creating ${booking.passengerDetails.length} tickets...`);
  
  for (let i = 0; i < booking.passengerDetails.length; i++) {
    const passenger = booking.passengerDetails[i];
    const seatNumber = booking.seatNumbers[i];
    
    console.log(`\n--- Ticket ${i + 1}/${booking.passengerDetails.length} ---`);
    console.log(`👤 Passenger: ${passenger.name}`);
    console.log(`💺 Seat: ${seatNumber}`);
    console.log(`📞 Phone: ${passenger.phone || 'No phone provided'}`);
    
    // Generate unique ticket number
    const ticketNumber = `TKT${Date.now()}${i}${Math.floor(Math.random() * 10000)}`;
    console.log(`🎫 Ticket Number: ${ticketNumber}`);
    
    // Generate QR code
    const qrData = `${booking.tripId}|${seatNumber}|${booking.userId}|${Date.now()}`;
    const qrCode = crypto.createHash('md5').update(qrData).digest('hex');
    console.log(`📱 QR Code: ${qrCode.substring(0, 10)}...`);
    
    // Ensure phone number has a value (required field)
    const passengerPhone = passenger.phone && passenger.phone.trim() !== '' 
      ? passenger.phone 
      : `09${Math.floor(Math.random() * 90000000) + 10000000}`;
    
    if (!passenger.phone || passenger.phone.trim() === '') {
      console.log(`⚠️ No phone provided, using generated: ${passengerPhone}`);
    }
    
    const ticketData = {
      bookingId: booking._id,
      tripId: booking.tripId,
      passengerId: booking.userId,
      passengerName: passenger.name,
      passengerPhone: passengerPhone,
      passengerEmail: passenger.email || null,
      seatNumber: seatNumber,
      price: ticketsPerPassenger,
      totalAmount: booking.totalAmount,
      insuranceFee: (booking.insuranceFee || 0) / booking.passengerDetails.length,
      paymentStatus: 'paid',
      ticketStatus: 'issued',
      qrCode: qrCode,
      issuedAt: new Date()
    };
    
    // Add optional fields if trip exists
    if (trip) {
      ticketData.origin = trip.routeId?.origin || trip.origin;
      ticketData.destination = trip.routeId?.destination || trip.destination;
      ticketData.departureTime = trip.departureTime;
      ticketData.busType = trip.vehicleId?.type || 'Standard';
      console.log(`📍 Route: ${ticketData.origin} → ${ticketData.destination}`);
    }
    
    try {
      const ticket = await Ticket.create(ticketData);
      tickets.push(ticket);
      console.log(`✅ Ticket created successfully for ${passenger.name} (Seat ${seatNumber})`);
    } catch (ticketError) {
      console.error(`❌ Error creating ticket for ${passenger.name}:`, ticketError.message);
      if (ticketError.errors) {
        Object.keys(ticketError.errors).forEach(key => {
          console.error(`   - ${key}: ${ticketError.errors[key].message}`);
        });
      }
    }
  }
  
  // Update booking with ticket IDs
  if (tickets.length > 0) {
    booking.metadata = booking.metadata || {};
    booking.metadata.ticketIds = tickets.map(t => t._id);
    await booking.save();
    console.log(`\n========================================`);
    console.log(`📊 TICKET CREATION SUMMARY`);
    console.log(`========================================`);
    console.log(`✅ Expected: ${booking.passengerDetails.length} tickets`);
    console.log(`✅ Created: ${tickets.length} tickets`);
    console.log(`❌ Missing: ${booking.passengerDetails.length - tickets.length} tickets`);
    
    if (tickets.length === booking.passengerDetails.length) {
      console.log(`🎉 All tickets created successfully!`);
    } else {
      console.log(`⚠️ Some tickets failed to create. Check errors above.`);
    }
    
    // Update seats to booked status for created tickets
    console.log(`\n🪑 UPDATING SEATS STATUS`);
    console.log(`========================================`);
    
    for (const ticket of tickets) {
      try {
        await Seat.findOneAndUpdate(
          { tripId: booking.tripId, number: ticket.seatNumber },
          {
            status: 'booked',
            bookedBy: booking.userId,
            bookedAt: new Date(),
            lockedUntil: null,
            lockedBy: null
          },
          { upsert: true }
        );
        console.log(`✅ Seat ${ticket.seatNumber} updated to booked`);
      } catch (seatError) {
        console.error(`❌ Error updating seat ${ticket.seatNumber}:`, seatError.message);
      }
    }
  } else {
    console.error(`❌ No tickets were created!`);
  }
  
  // Send notifications
  try {
    const io = require('../config/socket').getIO();
    if (io) {
      io.to(`user:${booking.userId}`).emit('booking_confirmed', {
        bookingId: booking._id,
        ticketsCount: tickets.length,
        message: `${tickets.length} tickets created for your booking!`
      });
      console.log(`📡 Socket notification sent to user ${booking.userId}`);
    }
  } catch (socketError) {
    console.log('⚠️ Socket notification error:', socketError.message);
  }

  console.log('\n========================================');
  console.log('✅ CASH PAYMENT COMPLETED SUCCESSFULLY');
  console.log('========================================');
  console.log(`💰 Amount: ${amount} ETB`);
  console.log(`🎫 Tickets: ${tickets.length}/${booking.passengerDetails.length}`);
  console.log(`📦 Booking ID: ${booking._id}`);
  console.log(`👤 User: ${booking.userId}`);
  console.log('========================================\n');

  res.status(200).json({
    success: true,
    data: {
      payment,
      booking: {
        id: booking._id,
        status: booking.bookingStatus,
        paymentStatus: booking.paymentStatus,
        ticketsCount: tickets.length,
        expectedTickets: booking.passengerDetails.length
      }
    },
    message: `Cash payment recorded successfully. ${tickets.length}/${booking.passengerDetails.length} tickets created.`
  });
});

// @desc    Get wallet balance
// @route   GET /api/wallet/balance
// @access  Private
exports.getWalletBalance = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.id).select('walletBalance loyaltyPoints loyaltyTier');

  res.status(200).json({
    success: true,
    data: {
      balance: user.walletBalance,
      points: user.loyaltyPoints,
      tier: user.loyaltyTier
    }
  });
});