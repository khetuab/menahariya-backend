const mongoose = require('mongoose');

const vehicleSchema = new mongoose.Schema({
  plateNumber: {
    type: String,
    required: true,
    unique: true
  },
  model: {
    type: String,
    required: true
  },
  type: {
    type: String,
    enum: ['Standard', 'Executive', 'VIP', 'Luxury'],
    default: 'Standard'
  },
  capacity: {
    type: Number,
    required: true,
    min: 1
  },
  cargoCapacity: {
    type: Number,
    default: 0
  },
  amenities: [{
    type: String
  }],
  seatLayout: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  images: [String],
  status: {
    type: String,
    enum: ['active', 'maintenance', 'inactive'],
    default: 'active'
  },
  driverId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  lastMaintenance: Date,
  nextMaintenance: Date,
  specifications: {
    manufacturer: String,
    year: Number,
    fuelType: String,
    transmission: String,
    features: [String]
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Method to check if vehicle is available
vehicleSchema.methods.isAvailable = function() {
  return this.status === 'active' && this.isActive;
};

// Method to schedule maintenance
vehicleSchema.methods.scheduleMaintenance = function(date) {
  this.nextMaintenance = date;
  this.status = 'maintenance';
};

// Indexes
vehicleSchema.index({ status: 1 });
vehicleSchema.index({ driverId: 1 });

module.exports = mongoose.model('Vehicle', vehicleSchema);