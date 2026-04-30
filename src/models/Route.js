const mongoose = require('mongoose');

const routeSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  origin: {
    type: String,
    required: true
  },
  destination: {
    type: String,
    required: true
  },
  distance: {
    type: Number,
    required: true,
    min: 0
  },
  duration: {
    type: Number, // in minutes
    required: true,
    min: 0
  },
  stops: {
    type: [String], // Array of strings
    default: [],
    // ✅ Add a setter to convert string to array
    set: function(value) {
      if (typeof value === 'string') {
        return value.split(',').map(s => s.trim()).filter(s => s);
      }
      return value;
    }
  },
  basePrice: {
    type: Number,
    required: true,
    min: 0
  },
  isActive: {
    type: Boolean,
    default: true
  },
  popularity: {
    type: Number,
    default: 0
  },
  metadata: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  }
}, {
  timestamps: true
});

// Virtual for trips count
routeSchema.virtual('tripCount', {
  ref: 'Trip',
  localField: '_id',
  foreignField: 'routeId',
  count: true
});

// Method to calculate price based on demand
routeSchema.methods.calculateDynamicPrice = function(basePrice, demandFactor = 1) {
  return this.basePrice * demandFactor;
};

// Indexes
routeSchema.index({ origin: 1, destination: 1 });
routeSchema.index({ popularity: -1 });

module.exports = mongoose.model('Route', routeSchema);