const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  tripId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Trip',
    required: true
  },
  seatNumbers: [{
    type: String,
    required: true
  }],
  passengerDetails: [{
    name: String,
    phone: String,
    email: String,
    seatNumber: String
  }],
  totalAmount: {
    type: Number,
    required: true,
    min: 0
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'failed', 'refunded'],
    default: 'pending'
  },
  bookingStatus: {
    type: String,
    enum: ['pending', 'confirmed', 'cancelled', 'expired'],
    default: 'pending'
  },
  paymentMethod: {
    type: String,
    enum: ['telebirr', 'cbe_birr', 'card', 'cash', 'wallet']
  },
  insuranceSelected: {
    type: Boolean,
    default: false
  },
  insuranceFee: {
    type: Number,
    default: 0
  },
  serviceFee: {
    type: Number,
    default: 0
  },
  mealPreferences: [String],
  specialRequests: String,
  expiryDate: {
    type: Date,
    default: () => new Date(+new Date() + 30*60*1000) // 30 minutes
  },
  cancelledAt: Date,
  cancellationReason: String,
  metadata: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for tickets
bookingSchema.virtual('tickets', {
  ref: 'Ticket',
  localField: '_id',
  foreignField: 'bookingId'
});

// Auto-expire pending bookings
//bookingSchema.index({ expiryDate: 1 }, { expireAfterSeconds: 0 });

// Method to check if booking is expired
bookingSchema.methods.isExpired = function() {
  return this.bookingStatus === 'pending' && this.expiryDate < new Date();
};

// Method to calculate total with insurance
bookingSchema.methods.calculateTotal = function() {
  let total = this.totalAmount;
  if (this.insuranceSelected) {
    total += this.insuranceFee;
  }
  return total;
};

// Indexes
bookingSchema.index({ userId: 1 });
bookingSchema.index({ tripId: 1 });
bookingSchema.index({ bookingStatus: 1 });
bookingSchema.index({ paymentStatus: 1 });
bookingSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Booking', bookingSchema);