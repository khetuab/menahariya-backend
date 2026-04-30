// backend/src/models/Ticket.js

const mongoose = require('mongoose');
const crypto = require('crypto');

const ticketSchema = new mongoose.Schema({
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    required: true
  },
  tripId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Trip',
    required: true
  },
  passengerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  passengerName: {
    type: String,
    required: true
  },
  passengerPhone: {
    type: String,
    required: true
  },
  passengerEmail: String,
  seatNumber: {
    type: String,
    required: true
  },
  price: {
    type: Number,
    required: true
  },
  insuranceFee: Number,
  serviceFee: Number,
  totalAmount: {
    type: Number,
    required: true
  },
  paymentStatus: {
    type: String,
    enum: ['pending', 'paid', 'refunded'],
    default: 'pending'
  },
  ticketStatus: {
    type: String,
    enum: ['issued', 'used', 'cancelled', 'expired'],
    default: 'issued'
  },
  qrCode: {
    type: String,
    unique: true,
    sparse: true,
    index: true
  },
  issuedAt: {
    type: Date,
    default: Date.now
  },
  validatedAt: Date,
  validatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  hasCargo: {
    type: Boolean,
    default: false
  },
  cargoId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Cargo'
  },
  origin: String,
  destination: String,
  departureTime: Date,
  busType: String,
  metadata: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  }
}, {
  timestamps: true
});

// ✅ CORRECT pre-save middleware - NO async, just regular function
ticketSchema.pre('save', function () {
  if (!this.qrCode) {
    this.qrCode = crypto.randomBytes(16).toString('hex');
  }
});

// Method to check if ticket is valid
ticketSchema.methods.isValid = function() {
  return this.ticketStatus === 'issued' && 
         this.paymentStatus === 'paid';
};

// Method to validate ticket
ticketSchema.methods.validate = function(driverId) {
  if (!this.isValid()) {
    throw new Error('Ticket is not valid');
  }
  this.ticketStatus = 'used';
  this.validatedAt = new Date();
  this.validatedBy = driverId;
};

// Indexes
ticketSchema.index({ bookingId: 1 });
ticketSchema.index({ tripId: 1 });
ticketSchema.index({ passengerId: 1 });
ticketSchema.index({ qrCode: 1 });
ticketSchema.index({ ticketStatus: 1 });

module.exports = mongoose.model('Ticket', ticketSchema);