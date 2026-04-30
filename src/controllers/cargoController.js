// controllers/cargoController.js

const Cargo = require('../models/Cargo');
const Trip = require('../models/Trip');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { getIO } = require('../config/socket');
const { sendNotification } = require('../utils/notifications');
const crypto = require('crypto'); // Add this import

// Cargo types configuration
const CARGO_TYPES = [
  {
    id: 'general',
    name: 'General Goods',
    baseRate: 5, // ETB per kg
    minFee: 50,
    icon: 'general',
    description: 'General merchandise and goods'
  },
  {
    id: 'electronics',
    name: 'Electronics',
    baseRate: 10,
    minFee: 100,
    icon: 'electronics',
    description: 'Electronic devices and equipment'
  },
  {
    id: 'furniture',
    name: 'Furniture',
    baseRate: 8,
    minFee: 200,
    icon: 'furniture',
    description: 'Furniture and large items'
  },
  {
    id: 'perishables',
    name: 'Perishables',
    baseRate: 12,
    minFee: 80,
    icon: 'perishables',
    description: 'Food items, flowers, etc.'
  },
  {
    id: 'documents',
    name: 'Documents',
    baseRate: 2,
    minFee: 30,
    icon: 'documents',
    description: 'Papers, documents, envelopes'
  },
  {
    id: 'clothing',
    name: 'Clothing',
    baseRate: 4,
    minFee: 40,
    icon: 'clothing',
    description: 'Clothes and textiles'
  }
];

// Helper function to generate tracking code
const generateTrackingCode = () => {
  const prefix = 'CRG';
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = crypto.randomBytes(3).toString('hex').toUpperCase();
  const date = new Date();
  const year = date.getFullYear().toString().slice(-2);
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  
  return `${prefix}${year}${month}${day}-${timestamp}-${random}`;
};

// @desc    Register cargo
// @route   POST /api/cargo/register
// @access  Private
exports.registerCargo = catchAsync(async (req, res, next) => {
  const {
    senderName,
    senderPhone,
    receiverName,
    receiverPhone,
    tripId,
    cargoTypeId,
    weight,
    dimensions,
    description,
    declaredValue,
    isFragile,
    isPerishable,
    needsRefrigeration
  } = req.body;

  console.log('📦 Registering cargo with data:', req.body);

  // Validate required fields
  if (!senderName || !senderPhone || !receiverName || !receiverPhone) {
    return next(new AppError('Sender and receiver information is required', 400));
  }

  if (!tripId) {
    return next(new AppError('Trip ID is required', 400));
  }

  if (!cargoTypeId) {
    return next(new AppError('Cargo type is required', 400));
  }

  if (!weight || weight <= 0) {
    return next(new AppError('Valid weight is required', 400));
  }

  // Validate trip
  const trip = await Trip.findById(tripId).populate('routeId');
  if (!trip) {
    return next(new AppError('Trip not found', 404));
  }

  // Check if trip has cargoCapacity field
  if (!trip.cargoCapacity) {
    console.log('⚠️ Trip has no cargoCapacity defined, skipping capacity check');
  } else {
    // Check cargo capacity
    const currentWeight = trip.currentCargoWeight || 0;
    if (currentWeight + weight > trip.cargoCapacity) {
      return next(new AppError(`Cargo weight exceeds available capacity. Available: ${trip.cargoCapacity - currentWeight} kg`, 400));
    }
  }

  // Calculate fee
  const cargoType = CARGO_TYPES.find(t => t.id === cargoTypeId);
  if (!cargoType) {
    return next(new AppError('Invalid cargo type', 400));
  }

  let fee = weight * cargoType.baseRate;

  // Apply surcharges
  if (isFragile) fee *= 1.2;
  if (isPerishable) fee *= 1.15;
  if (needsRefrigeration) fee *= 1.25;

  // Apply minimum fee
  if (fee < cargoType.minFee) fee = cargoType.minFee;

  // Round to 2 decimal places
  fee = Math.round(fee * 100) / 100;

  // Generate tracking code
  const trackingCode = generateTrackingCode();
  console.log('🔑 Generated tracking code:', trackingCode);

  // Create cargo object with tracking code
  const cargoData = {
    trackingCode, // Add tracking code explicitly
    senderName,
    senderPhone: senderPhone.replace(/\D/g, ''), // Remove non-digits
    receiverName,
    receiverPhone: receiverPhone.replace(/\D/g, ''), // Remove non-digits
    tripId,
    cargoType: cargoType.name,
    weight,
    dimensions: dimensions || undefined,
    description: description || undefined,
    declaredValue: declaredValue || undefined,
    fee,
    isFragile: isFragile || false,
    isPerishable: isPerishable || false,
    needsRefrigeration: needsRefrigeration || false,
    userId: req.user.id,
    origin: trip.routeId?.origin || trip.origin,
    destination: trip.routeId?.destination || trip.destination,
    departureTime: trip.departureTime,
    status: 'registered',
    registeredDate: new Date()
  };

  console.log('📦 Creating cargo with data:', cargoData);

  // Create cargo
  const cargo = await Cargo.create(cargoData);

  console.log('✅ Cargo created successfully:', cargo._id, 'Tracking code:', cargo.trackingCode);

  // Update trip cargo weight (if cargoCapacity exists)
  if (trip.cargoCapacity) {
    trip.currentCargoWeight = (trip.currentCargoWeight || 0) + weight;
    await trip.save();
  }

  // Send notification
  try {
    await sendNotification(req.user.id, {
      title: 'Cargo Registered',
      body: `Your cargo has been registered. Tracking code: ${cargo.trackingCode}`,
      type: 'cargo',
      data: { cargoId: cargo._id, trackingCode: cargo.trackingCode }
    });
  } catch (notifError) {
    console.error('Failed to send notification:', notifError);
    // Don't fail the request if notification fails
  }

  // Emit socket event
  try {
    const io = getIO();
    io.to(`user:${req.user.id}`).emit('cargo_registered', {
      cargoId: cargo._id,
      trackingCode: cargo.trackingCode
    });
  } catch (socketError) {
    console.error('Failed to emit socket event:', socketError);
  }

  res.status(201).json({
    success: true,
    data: cargo,
    message: 'Cargo registered successfully'
  });
});

// ... rest of your controller functions (trackCargo, calculateFee, etc.) remain the same

// @desc    Track cargo
// @route   GET /api/cargo/track
// @access  Public
exports.trackCargo = catchAsync(async (req, res, next) => {
  const { code } = req.query;

  if (!code) {
    return next(new AppError('Tracking code is required', 400));
  }

  const cargo = await Cargo.findOne({ trackingCode: code })
    .populate('tripId')
    .lean();

  if (!cargo) {
    return next(new AppError('Cargo not found', 404));
  }

  res.status(200).json({
    success: true,
    data: cargo
  });
});

// @desc    Calculate cargo fee
// @route   POST /api/cargo/calculate-fee
// @access  Public
exports.calculateFee = catchAsync(async (req, res, next) => {
  const {
    cargoTypeId,
    weight,
    isFragile,
    isPerishable,
    needsRefrigeration
  } = req.body;

  if (!cargoTypeId) {
    return next(new AppError('Cargo type is required', 400));
  }

  if (!weight || weight <= 0) {
    return next(new AppError('Valid weight is required', 400));
  }

  const cargoType = CARGO_TYPES.find(t => t.id === cargoTypeId);
  if (!cargoType) {
    return next(new AppError('Invalid cargo type', 400));
  }

  let fee = weight * cargoType.baseRate;

  // Apply surcharges
  const fragileSurcharge = isFragile ? (weight * cargoType.baseRate * 0.2) : 0;
  const perishableSurcharge = isPerishable ? (weight * cargoType.baseRate * 0.15) : 0;
  const refrigerationSurcharge = needsRefrigeration ? (weight * cargoType.baseRate * 0.25) : 0;

  fee = fee + fragileSurcharge + perishableSurcharge + refrigerationSurcharge;

  // Apply minimum fee
  if (fee < cargoType.minFee) fee = cargoType.minFee;

  // Round to 2 decimal places
  fee = Math.round(fee * 100) / 100;

  res.status(200).json({
    success: true,
    data: {
      fee: fee,
      breakdown: {
        baseRate: cargoType.baseRate,
        weightCharge: Math.round(weight * cargoType.baseRate * 100) / 100,
        fragileSurcharge: Math.round(fragileSurcharge * 100) / 100,
        perishableSurcharge: Math.round(perishableSurcharge * 100) / 100,
        refrigerationSurcharge: Math.round(refrigerationSurcharge * 100) / 100
      }
    }
  });
});

// @desc    Get cargo types
// @route   GET /api/cargo/types
// @access  Public
exports.getCargoTypes = catchAsync(async (req, res, next) => {
  res.status(200).json({
    success: true,
    data: CARGO_TYPES
  });
});

// @desc    Get cargo history
// @route   GET /api/cargo/history
// @access  Private
exports.getCargoHistory = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;
  const status = req.query.status;

  const query = { userId: req.user.id };
  if (status && status !== 'all') {
    query.status = status;
  }

  const cargoList = await Cargo.find(query)
    .populate('tripId')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  const total = await Cargo.countDocuments(query);

  res.status(200).json({
    success: true,
    data: cargoList,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  });
});

// @desc    Get cargo details
// @route   GET /api/cargo/:id
// @access  Private
exports.getCargoDetails = catchAsync(async (req, res, next) => {
  const cargo = await Cargo.findById(req.params.id)
    .populate('tripId')
    .lean();

  if (!cargo) {
    return next(new AppError('Cargo not found', 404));
  }

  // Check if user owns this cargo
  if (cargo.userId.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(new AppError('Not authorized to view this cargo', 403));
  }

  res.status(200).json({
    success: true,
    data: cargo
  });
});

// @desc    Get cargo receipt
// @route   GET /api/cargo/receipt/:id
// @access  Private
exports.getCargoReceipt = catchAsync(async (req, res, next) => {
  const cargo = await Cargo.findById(req.params.id)
    .populate('tripId')
    .lean();

  if (!cargo) {
    return next(new AppError('Cargo not found', 404));
  }

  // Check if user owns this cargo
  if (cargo.userId.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(new AppError('Not authorized to view this receipt', 403));
  }

  const receipt = {
    receiptNumber: `RCP-${Date.now().toString().slice(-8)}-${cargo.trackingCode}`,
    cargo,
    amount: cargo.fee,
    paymentMethod: 'cash', // This should come from payment record
    paymentStatus: 'paid',
    issuedAt: new Date(),
    qrCode: `CRG-${cargo._id}` // Generate actual QR code
  };

  res.status(200).json({
    success: true,
    data: receipt
  });
});

// @desc    Update cargo status
// @route   PATCH /api/cargo/:id/status
// @access  Private (Driver/Admin)
exports.updateCargoStatus = catchAsync(async (req, res, next) => {
  const { status, location } = req.body;
  const { id } = req.params;

  const cargo = await Cargo.findById(id);
  if (!cargo) {
    return next(new AppError('Cargo not found', 404));
  }

  cargo.updateStatus(status, location);
  await cargo.save();

  // Notify user
  await sendNotification(cargo.userId, {
    title: 'Cargo Status Updated',
    body: `Your cargo (${cargo.trackingCode}) is now ${status}`,
    type: 'cargo',
    data: { cargoId: cargo._id, trackingCode: cargo.trackingCode, status }
  });

  res.status(200).json({
    success: true,
    data: cargo
  });
});