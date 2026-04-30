const mongoose = require('mongoose');

const seatSchema = new mongoose.Schema({
  tripId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Trip',
    required: [true, 'Trip ID is required'],
    index: true
  },
  number: {
    type: String,
    required: [true, 'Seat number is required'],
    trim: true
  },
  row: {
    type: String,
    required: [true, 'Row is required'],
    trim: true
  },
  column: {
    type: Number,
    required: [true, 'Column is required'],
    min: 1
  },
  status: {
    type: String,
    enum: ['available', 'locked', 'booked', 'selected', 'maintenance'],
    default: 'available',
    index: true
  },
  price: {
    type: Number,
    min: 0,
    default: null // If null, use trip's base price
  },
  passengerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  passengerName: {
    type: String,
    trim: true
  },
  bookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Booking',
    default: null
  },
  ticketId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Ticket',
    default: null
  },
  lockedUntil: {
    type: Date,
    default: null
  },
  lockedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  bookedAt: {
    type: Date,
    default: null
  },
  bookedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  // Seat features
  isWindow: {
    type: Boolean,
    default: false
  },
  isAisle: {
    type: Boolean,
    default: false
  },
  isExit: {
    type: Boolean,
    default: false
  },
  isWheelchairAccessible: {
    type: Boolean,
    default: false
  },
  hasPowerOutlet: {
    type: Boolean,
    default: false
  },
  hasUSB: {
    type: Boolean,
    default: false
  },
  hasExtraLegroom: {
    type: Boolean,
    default: false
  },
  isRecliner: {
    type: Boolean,
    default: true
  },
  // Seat position in layout
  position: {
    x: { type: Number, default: 0 },
    y: { type: Number, default: 0 }
  },
  // Metadata for additional features
  features: {
    type: Map,
    of: mongoose.Schema.Types.Mixed,
    default: {}
  },
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Compound index for tripId + number (unique per trip)
seatSchema.index({ tripId: 1, number: 1 }, { unique: true });

// Index for status queries
seatSchema.index({ tripId: 1, status: 1 });

// Index for lock cleanup jobs
seatSchema.index({ lockedUntil: 1 }, { expireAfterSeconds: 0 });

// Update the updatedAt field on save
seatSchema.pre('save', function(next) {
  this.updatedAt = new Date();
  next();
});

// Virtual for trip details
seatSchema.virtual('trip', {
  ref: 'Trip',
  localField: 'tripId',
  foreignField: '_id',
  justOne: true
});

// Virtual for passenger details
seatSchema.virtual('passenger', {
  ref: 'User',
  localField: 'passengerId',
  foreignField: '_id',
  justOne: true
});

// Virtual for booking details
seatSchema.virtual('booking', {
  ref: 'Booking',
  localField: 'bookingId',
  foreignField: '_id',
  justOne: true
});

// Virtual for ticket details
seatSchema.virtual('ticket', {
  ref: 'Ticket',
  localField: 'ticketId',
  foreignField: '_id',
  justOne: true
});

// Instance methods

// Check if seat is available
seatSchema.methods.isAvailable = function() {
  return this.status === 'available';
};

// Check if seat is locked
seatSchema.methods.isLocked = function() {
  return this.status === 'locked' && this.lockedUntil && this.lockedUntil > new Date();
};

// Check if seat is booked
seatSchema.methods.isBooked = function() {
  return this.status === 'booked';
};

// Check if lock has expired
seatSchema.methods.isLockExpired = function() {
  return this.status === 'locked' && this.lockedUntil && this.lockedUntil <= new Date();
};

// Get effective price (seat price or trip price)
seatSchema.methods.getEffectivePrice = function(tripPrice) {
  return this.price || tripPrice;
};

// Lock seat
seatSchema.methods.lock = function(userId, durationMinutes = 5) {
  if (this.status !== 'available') {
    throw new Error('Seat is not available');
  }
  this.status = 'locked';
  this.lockedUntil = new Date(Date.now() + durationMinutes * 60 * 1000);
  this.lockedBy = userId;
};

// Release lock
seatSchema.methods.release = function(userId) {
  if (this.status === 'locked' && this.lockedBy?.toString() === userId?.toString()) {
    this.status = 'available';
    this.lockedUntil = null;
    this.lockedBy = null;
  }
};

// Book seat
seatSchema.methods.book = function(userId, bookingId, passengerName) {
  if (this.status !== 'locked' || this.lockedBy?.toString() !== userId?.toString()) {
    throw new Error('Seat must be locked by you before booking');
  }
  this.status = 'booked';
  this.passengerId = userId;
  this.passengerName = passengerName;
  this.bookingId = bookingId;
  this.bookedAt = new Date();
  this.bookedBy = userId;
  this.lockedUntil = null;
  this.lockedBy = null;
};

// Cancel booking
seatSchema.methods.cancelBooking = function() {
  if (this.status !== 'booked') {
    throw new Error('Seat is not booked');
  }
  this.status = 'available';
  this.passengerId = null;
  this.passengerName = null;
  this.bookingId = null;
  this.ticketId = null;
  this.bookedAt = null;
  this.bookedBy = null;
};

// Static methods

// Bulk create seats for a trip
seatSchema.statics.createSeatsForTrip = async function(tripId, vehicle) {
  const seats = [];
  const layout = vehicle.seatLayout || { rows: 12, columns: 4 };
  const { rows, columns } = layout;
  
  for (let row = 0; row < rows; row++) {
    const rowLetter = String.fromCharCode(65 + row); // A, B, C, etc.
    for (let col = 1; col <= columns; col++) {
      const seatNumber = `${rowLetter}${col}`;
      const isWindow = col === 1 || col === columns;
      const isAisle = col === Math.floor(columns / 2) || col === Math.floor(columns / 2) + 1;
      
      seats.push({
        tripId,
        number: seatNumber,
        row: rowLetter,
        column: col,
        isWindow,
        isAisle,
        position: { x: col, y: row }
      });
    }
  }
  
  return await this.insertMany(seats);
};

// Release expired locks
seatSchema.statics.releaseExpiredLocks = async function() {
  const result = await this.updateMany(
    {
      status: 'locked',
      lockedUntil: { $lte: new Date() }
    },
    {
      status: 'available',
      lockedUntil: null,
      lockedBy: null
    }
  );
  
  console.log(`🔓 Released ${result.modifiedCount} expired seat locks`);
  return result;
};

// Get seat map for trip
seatSchema.statics.getSeatMap = async function(tripId) {
  const seats = await this.find({ tripId }).sort({ row: 1, column: 1 });
  
  // Group by row
  const seatMap = {};
  seats.forEach(seat => {
    if (!seatMap[seat.row]) {
      seatMap[seat.row] = [];
    }
    seatMap[seat.row].push({
      number: seat.number,
      status: seat.status,
      isWindow: seat.isWindow,
      isAisle: seat.isAisle,
      hasPowerOutlet: seat.hasPowerOutlet,
      hasUSB: seat.hasUSB,
      hasExtraLegroom: seat.hasExtraLegroom
    });
  });
  
  return {
    rows: Object.keys(seatMap).sort(),
    seats: seatMap,
    totalSeats: seats.length,
    availableSeats: seats.filter(s => s.status === 'available').length,
    bookedSeats: seats.filter(s => s.status === 'booked').length,
    lockedSeats: seats.filter(s => s.status === 'locked').length
  };
};

// Indexes (already defined above)
// seatSchema.index({ tripId: 1, number: 1 }, { unique: true });
// seatSchema.index({ tripId: 1, status: 1 });
// seatSchema.index({ lockedUntil: 1 }, { expireAfterSeconds: 0 });

const Seat = mongoose.model('Seat', seatSchema);

module.exports = Seat;