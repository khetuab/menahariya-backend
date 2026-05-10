// src/models/User.js

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  fullName: {
    type: String,
    required: [true, 'Full name is required'],
    trim: true,
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    unique: true,
    trim: true,
  },
  email: {
    type: String,
    trim: true,
    lowercase: true,
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters'],
    select: false,
  },
  profileImage: {
    type: String,
    default: null,
  },
  role: {
    type: String,
    enum: ['passenger', 'driver', 'admin', 'ticketing_staff', 'cargo_staff'],
    default: 'passenger',
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  isVerified: {
    type: Boolean,
    default: false,
  },
  twoFactorEnabled: {
    type: Boolean,
    default: false,
  },
  twoFactorSecret: {
    type: String,
    select: false,
  },
  twoFactorTempSecret: {
    type: String,
    select: false,
  },
  twoFactorMethod: {
    type: String,
    enum: ['authenticator', 'sms', 'email'],
    default: 'authenticator',
  },
  twoFactorBackupCodes: [
    {
      code: String,
      used: { type: Boolean, default: false },
    },
  ],
  otp: {
    code: String,
    expiresAt: Date,
  },
  lastLogin: {
    type: Date,
    default: Date.now
  },
  preferences: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  
  // Driver specific fields
  licenseNumber: String,
  licenseExpiry: Date,
  rating: { type: Number, default: 0, min: 0, max: 5 },
  totalTrips: { type: Number, default: 0 },
  isAvailable: { type: Boolean, default: true },
  
  // ADD THESE MISSING DRIVER FIELDS
  isOnline: { 
    type: Boolean, 
    default: false 
  },
  lastStatusUpdate: { 
    type: Date, 
    default: null 
  },
  totalDistance: { 
    type: Number, 
    default: 0 
  },
  totalReviews: { 
    type: Number, 
    default: 0 
  },
  driverSince: { 
    type: Date, 
    default: Date.now 
  },
  
  // Passenger specific fields
  walletBalance: { type: Number, default: 0, min: 0 },
  loyaltyPoints: { type: Number, default: 0 },
  loyaltyTier: { type: String, enum: ['Bronze', 'Silver', 'Gold', 'Platinum'], default: 'Bronze' },
  
  // Common fields
  address: String,
  city: String,
  dateOfBirth: Date,
  gender: { type: String, enum: ['male', 'female', 'other'] },
  metadata: { type: Map, of: mongoose.Schema.Types.Mixed },
}, {
  timestamps: true,
});

// Pre-save middleware
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Generate OTP
userSchema.methods.generateOTP = function() {
  const otp = Math.floor(100000 + Math.random() ,900000).toString();
  this.otp = {
    code: otp,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000)
  };
  return otp;
};

// Verify OTP
userSchema.methods.verifyOTP = function(code) {
  return this.otp && 
         this.otp.code === code && 
         this.otp.expiresAt > new Date();
};

// Update loyalty tier
userSchema.methods.updateLoyaltyTier = function() {
  if (this.loyaltyPoints >= 10000) this.loyaltyTier = 'Platinum';
  else if (this.loyaltyPoints >= 5000) this.loyaltyTier = 'Gold';
  else if (this.loyaltyPoints >= 1000) this.loyaltyTier = 'Silver';
  else this.loyaltyTier = 'Bronze';
};

module.exports = mongoose.model('User', userSchema);