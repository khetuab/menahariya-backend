const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    required: true
  },
  ticketId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Ticket'
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  currency: {
    type: String,
    default: 'ETB'
  },
  method: {
    type: String,
    enum: ['telebirr', 'cbe_birr', 'card', 'cash', 'wallet'],
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'processing', 'completed', 'failed', 'refunded'],
    default: 'pending'
  },
  transactionId: String,
  reference: String,
  providerData: {
    type: mongoose.Schema.Types.Mixed
  },
  completedAt: Date,
  refundedAt: Date,
  failureReason: String,
  metadata: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  }
}, {
  timestamps: true
});

// Method to mark as completed
paymentSchema.methods.complete = function(transactionId) {
  this.status = 'completed';
  this.transactionId = transactionId;
  this.completedAt = new Date();
};

// Method to mark as failed
paymentSchema.methods.fail = function(reason) {
  this.status = 'failed';
  this.failureReason = reason;
};

// Method to refund
paymentSchema.methods.refund = function() {
  this.status = 'refunded';
  this.refundedAt = new Date();
};

// Indexes
paymentSchema.index({ bookingId: 1 });
paymentSchema.index({ userId: 1 });
paymentSchema.index({ status: 1 });
paymentSchema.index({ transactionId: 1 });

module.exports = mongoose.model('Payment', paymentSchema);