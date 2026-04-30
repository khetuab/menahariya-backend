const mongoose = require('mongoose');

const tripSchema = new mongoose.Schema({
  routeId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Route',
    required: true
  },
  vehicleId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Vehicle',
    required: true
  },
  driverId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  departureTime: {
    type: Date,
    required: true
  },
  arrivalTime: {
    type: Date,
    required: true
  },
  price: {
    type: Number,
    required: true,
    min: 0
  },
  availableSeats: {
    type: Number,
    required: true,
    min: 0
  },
  totalSeats: {
    type: Number,
    required: true
  },
  status: {
    type: String,
    enum: ['scheduled', 'delayed', 'departed', 'in_transit', 'completed', 'cancelled'],
    default: 'scheduled'
  },
  amenities: [{
    type: String
  }],
  seatLayout: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  cargoCapacity: {
    type: Number,
    default: 0
  },
  currentCargoWeight: {
    type: Number,
    default: 0
  },
  maxSeatsPerBooking: {
    type: Number,
    default: 10
  },
  notes: String,
  metadata: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for passengers count
tripSchema.virtual('passengerCount', {
  ref: 'Booking',
  localField: '_id',
  foreignField: 'tripId',
  count: true,
  match: { status: 'confirmed' }
});

// Virtual for cargo count
tripSchema.virtual('cargoCount', {
  ref: 'Cargo',
  localField: '_id',
  foreignField: 'tripId',
  count: true
});

// Virtual for seats
tripSchema.virtual('seats', {
  ref: 'Seat',
  localField: '_id',
  foreignField: 'tripId'
});

// Method to check if trip is cancellable
tripSchema.methods.isCancellable = function() {
  if (this.status === 'cancelled' || this.status === 'completed') return false;
  const hoursUntilDeparture = (this.departureTime - new Date()) / (1000 * 60 * 60);
  return hoursUntilDeparture > 2;
};

// Method to check if boarding is open
tripSchema.methods.isBoardable = function() {
  const now = new Date();
  const minutesUntilDeparture = (this.departureTime - now) / (1000 * 60);
  return this.status === 'scheduled' && minutesUntilDeparture <= 30 && minutesUntilDeparture > -60;
};

// Method to update status based on time
tripSchema.methods.updateStatusBasedOnTime = function() {
  const now = new Date();
  
  if (this.status === 'cancelled' || this.status === 'completed') return;
  
  if (now > this.arrivalTime) {
    this.status = 'completed';
  } else if (now > this.departureTime) {
    this.status = 'in_transit';
  }
};

// Indexes
tripSchema.index({ routeId: 1 });
tripSchema.index({ driverId: 1 });
tripSchema.index({ vehicleId: 1 });
tripSchema.index({ departureTime: 1 });
tripSchema.index({ status: 1 });
tripSchema.index({ 'route.origin': 1, 'route.destination': 1, departureTime: 1 });

module.exports = mongoose.model('Trip', tripSchema);