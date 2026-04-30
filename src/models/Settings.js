const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema({
  booking: {
    maxSeatsPerBooking: { type: Number, default: 10 },
    seatLockDurationMinutes: { type: Number, default: 5 },
    cancellationWindowHours: { type: Number, default: 2 },
    cancellationFeePercentage: { type: Number, default: 10 },
    enableInsurance: { type: Boolean, default: true },
    insuranceRate: { type: Number, default: 0.05 }
  },
  cargo: {
    baseRatePerKg: { type: Number, default: 5 },
    fragileSurcharge: { type: Number, default: 0.2 },
    perishableSurcharge: { type: Number, default: 0.15 },
    refrigerationSurcharge: { type: Number, default: 0.25 },
    minFee: { type: Number, default: 50 },
    maxWeightPerTrip: { type: Number, default: 500 },
    requireDimensions: { type: Boolean, default: false }
  },
  payment: {
    enabledMethods: { type: [String], default: ['telebirr', 'cbe_birr', 'wallet', 'cash'] },
    walletMinBalance: { type: Number, default: 0 },
    walletMaxBalance: { type: Number, default: 10000 },
    paymentTimeoutMinutes: { type: Number, default: 30 },
    autoConfirmPayments: { type: Boolean, default: true },
    refundProcessingDays: { type: Number, default: 3 }
  },
  notification: {
    enableSms: { type: Boolean, default: true },
    enableEmail: { type: Boolean, default: false },
    enablePush: { type: Boolean, default: true }
  },
  security: {
    sessionTimeoutMinutes: { type: Number, default: 30 },
    maxLoginAttempts: { type: Number, default: 5 },
    passwordExpiryDays: { type: Number, default: 90 },
    requireMfaForAdmin: { type: Boolean, default: false },
    enableAuditLogging: { type: Boolean, default: true }
  },
  maintenance: {
    maintenanceMode: { type: Boolean, default: false },
    maintenanceMessage: { type: String, default: null },
    estimatedDurationMinutes: { type: Number, default: 60 }
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Singleton pattern - only one settings document
settingsSchema.statics.getInstance = async function() {
  let settings = await this.findOne();
  if (!settings) {
    settings = await this.create({});
  }
  return settings;
};

module.exports = mongoose.model('Settings', settingsSchema);