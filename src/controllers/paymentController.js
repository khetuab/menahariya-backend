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

  const booking = await Booking.findById(bookingId);
  if (!booking) {
    return next(new AppError('Booking not found', 404));
  }

  if (booking.userId.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(new AppError('Not authorized', 403));
  }

  // Check if payment already exists
  let payment = await Payment.findOne({ bookingId });
  
  if (!payment) {
    // Create payment record
    payment = await Payment.create({
      bookingId,
      userId: req.user.id,
      amount,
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
  } else {
    // Update existing payment
    payment.status = 'completed';
    payment.amount = amount;
    payment.completedAt = new Date();
    await payment.save();
  }

  // Update booking payment status
  booking.paymentStatus = 'paid';
  booking.paymentMethod = 'cash';
  await booking.save();

  res.status(200).json({
    success: true,
    data: payment,
    message: 'Cash payment recorded successfully'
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