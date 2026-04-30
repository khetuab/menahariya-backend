const Vehicle = require('../models/Vehicle');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

// @desc    Get all vehicles with pagination
// @route   GET /api/vehicles
// @access  Private/Admin
exports.getAllVehicles = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const skip = (page - 1) * limit;

  const query = {};
  
  if (req.query.search) {
    query.$or = [
      { plateNumber: { $regex: req.query.search, $options: 'i' } },
      { model: { $regex: req.query.search, $options: 'i' } }
    ];
  }
  
  if (req.query.status) {
    query.status = req.query.status;
  }
  
  if (req.query.type) {
    query.type = req.query.type;
  }

  const total = await Vehicle.countDocuments(query);
  const vehicles = await Vehicle.find(query)
    .populate('driverId', 'fullName phone email')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  res.status(200).json({
    success: true,
    data: vehicles,
    total: total,
    page: page,
    pages: Math.ceil(total / limit)
  });
});

// @desc    Get single vehicle
// @route   GET /api/vehicles/:id
// @access  Private/Admin
exports.getVehicleById = catchAsync(async (req, res, next) => {
  const vehicle = await Vehicle.findById(req.params.id)
    .populate('driverId', 'fullName phone email');
  
  if (!vehicle) {
    return next(new AppError('Vehicle not found', 404));
  }
  
  res.status(200).json({
    success: true,
    data: vehicle
  });
});

// @desc    Create new vehicle
// @route   POST /api/vehicles
// @access  Private/Admin
exports.createVehicle = catchAsync(async (req, res, next) => {
  const {
    plateNumber,
    model,
    type,
    capacity,
    cargoCapacity,
    amenities,
    status,
    driverId,
    lastMaintenance,
    nextMaintenance,
    isActive
  } = req.body;

  // Check if vehicle with same plate number exists
  const existingVehicle = await Vehicle.findOne({ plateNumber });
  if (existingVehicle) {
    return next(new AppError('Vehicle with this plate number already exists', 400));
  }

  const vehicle = await Vehicle.create({
    plateNumber,
    model,
    type: type || 'Standard',
    capacity,
    cargoCapacity: cargoCapacity || 0,
    amenities: amenities || [],
    status: status || 'active',
    driverId,
    lastMaintenance: lastMaintenance ? new Date(lastMaintenance) : null,
    nextMaintenance: nextMaintenance ? new Date(nextMaintenance) : null,
    isActive: isActive !== undefined ? isActive : true
  });

  const populatedVehicle = await Vehicle.findById(vehicle._id)
    .populate('driverId', 'fullName phone email');

  res.status(201).json({
    success: true,
    data: populatedVehicle
  });
});

// @desc    Update vehicle
// @route   PATCH /api/vehicles/:id
// @access  Private/Admin
exports.updateVehicle = catchAsync(async (req, res, next) => {
  const vehicle = await Vehicle.findById(req.params.id);
  
  if (!vehicle) {
    return next(new AppError('Vehicle not found', 404));
  }

  const allowedUpdates = [
    'plateNumber', 'model', 'type', 'capacity', 'cargoCapacity',
    'amenities', 'status', 'driverId', 'lastMaintenance', 
    'nextMaintenance', 'isActive'
  ];
  
  allowedUpdates.forEach(field => {
    if (req.body[field] !== undefined) {
      if (field === 'lastMaintenance' || field === 'nextMaintenance') {
        vehicle[field] = req.body[field] ? new Date(req.body[field]) : null;
      } else {
        vehicle[field] = req.body[field];
      }
    }
  });

  await vehicle.save();

  const updatedVehicle = await Vehicle.findById(vehicle._id)
    .populate('driverId', 'fullName phone email');

  res.status(200).json({
    success: true,
    data: updatedVehicle
  });
});

// @desc    Delete vehicle
// @route   DELETE /api/vehicles/:id
// @access  Private/Admin
exports.deleteVehicle = catchAsync(async (req, res, next) => {
  const vehicle = await Vehicle.findById(req.params.id);
  
  if (!vehicle) {
    return next(new AppError('Vehicle not found', 404));
  }

  // Check if vehicle is assigned to any trips
  const Trip = require('../models/Trip');
  const trips = await Trip.countDocuments({ vehicleId: vehicle._id });
  
  if (trips > 0) {
    return next(new AppError(`Cannot delete vehicle because it is assigned to ${trips} trip(s)`, 400));
  }

  await Vehicle.findByIdAndDelete(req.params.id);

  res.status(200).json({
    success: true,
    message: 'Vehicle deleted successfully'
  });
});