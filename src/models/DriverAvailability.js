// src/models/DriverAvailability.js

const mongoose = require('mongoose');

// Schema for working hours
const workingHoursSchema = new mongoose.Schema({
  startTime: { 
    type: String, 
    default: '09:00',
    match: /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/
  },
  endTime: { 
    type: String, 
    default: '17:00',
    match: /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/
  },
  isClosed: { 
    type: Boolean, 
    default: false 
  },
  isCustom: { 
    type: Boolean, 
    default: false 
  }
}, { _id: false });

// Main driver availability schema
const driverAvailabilitySchema = new mongoose.Schema({
  driver: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    unique: true
    // Removed index: true to avoid duplicate index warning
  },
  
  workingHours: {
    type: Map,
    of: workingHoursSchema,
    default: {}
  },
  
  customWorkingHours: {
    type: Map,
    of: workingHoursSchema,
    default: {}
  },
  
  restDays: {
    type: Map,
    of: Boolean,
    default: {}
  },
  
  preferredTripTypes: {
    type: Map,
    of: Boolean,
    default: {}
  },
  
  autoAcceptTrips: {
    type: Boolean,
    default: false
  },
  
  maxTripDistance: {
    type: Number,
    default: 100,
    min: 10,
    max: 500
  },
  
  isOnline: {
    type: Boolean,
    default: false
  },
  
  maxConcurrentTrips: {
    type: Number,
    default: 1,
    min: 1,
    max: 5
  },
  
  preferredAreas: [{
    type: String,
    trim: true
  }],
  
  vehiclePreferences: {
    type: Map,
    of: Boolean,
    default: {}
  }
  
}, {
  timestamps: true
});

// Create indexes separately to avoid duplication
driverAvailabilitySchema.index({ driver: 1 });
driverAvailabilitySchema.index({ isOnline: 1 });

module.exports = mongoose.model('DriverAvailability', driverAvailabilitySchema);