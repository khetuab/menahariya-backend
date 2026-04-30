// models/Cargo.js

const mongoose = require('mongoose');

const cargoSchema = new mongoose.Schema({
  trackingCode: {
    type: String,
    unique: true,
    required: true
  },
  tripId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Trip',
    required: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  senderName: {
    type: String,
    required: true
  },
  senderPhone: {
    type: String,
    required: true
  },
  receiverName: {
    type: String,
    required: true
  },
  receiverPhone: {
    type: String,
    required: true
  },
  cargoType: {
    type: String,
    required: true
  },
  weight: {
    type: Number,
    required: true,
    min: 0
  },
  dimensions: String,
  description: String,
  declaredValue: Number,
  fee: {
    type: Number,
    required: true
  },
  isFragile: {
    type: Boolean,
    default: false
  },
  isPerishable: {
    type: Boolean,
    default: false
  },
  needsRefrigeration: {
    type: Boolean,
    default: false
  },
  status: {
    type: String,
    enum: ['registered', 'loaded', 'in_transit', 'delivered', 'cancelled'],
    default: 'registered'
  },
  location: String,
  registeredDate: {
    type: Date,
    default: Date.now
  },
  loadedDate: Date,
  inTransitDate: Date,
  deliveredDate: Date,
  cancelledDate: Date,
  notes: String,
  metadata: {
    type: Map,
    of: mongoose.Schema.Types.Mixed
  },
  // Denormalized fields
  origin: String,
  destination: String,
  departureTime: Date
}, {
  timestamps: true
});

// Remove the pre-save hook that was causing issues
// We'll generate tracking code in the controller instead

// Method to update status
cargoSchema.methods.updateStatus = function(newStatus, location) {
  this.status = newStatus;
  this.location = location;
  
  switch(newStatus) {
    case 'loaded':
      this.loadedDate = new Date();
      break;
    case 'in_transit':
      this.inTransitDate = new Date();
      break;
    case 'delivered':
      this.deliveredDate = new Date();
      break;
    case 'cancelled':
      this.cancelledDate = new Date();
      break;
  }
};

// Indexes - keep only one declaration
// cargoSchema.index({ trackingCode: 1 });
cargoSchema.index({ tripId: 1 });
cargoSchema.index({ userId: 1 });
cargoSchema.index({ status: 1 });
cargoSchema.index({ receiverPhone: 1 });
cargoSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Cargo', cargoSchema);