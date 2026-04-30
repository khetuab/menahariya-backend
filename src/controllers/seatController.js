// src/controllers/seatController.js
const Seat = require('../models/Seat');
const Trip = require('../models/Trip');

// @desc    Get available seats for a trip
// @route   GET /api/seats/available
// @access  Private

exports.getAvailableSeats = async (req, res) => {
  try {
    const { trip_id } = req.query;
    
    if (!trip_id) {
      return res.status(400).json({
        success: false,
        message: 'Trip ID is required'
      });
    }

    console.log(`🔍 Fetching seats for trip: ${trip_id}`);

    // Get trip details
    const trip = await Trip.findById(trip_id)
      .populate('vehicleId')
      .populate('routeId');

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: 'Trip not found'
      });
    }

    // Get seats for this trip
    let seats = await Seat.find({ tripId: trip_id })
      .sort({ row: 1, column: 1 });

    console.log(`📊 Found ${seats.length} seats in database`);

    // If no seats exist, create them
    if (seats.length === 0 && trip.vehicleId) {
      console.log('🪑 No seats found, creating seats for trip...');
      seats = await Seat.createSeatsForTrip(trip_id, trip.vehicleId);
      console.log(`✅ Created ${seats.length} seats`);
    }

    // Get seat layout from vehicle
    const vehicle = trip.vehicleId;
    const layout = vehicle?.seatLayout || {
      rows: 12,
      columns: 4,
      layout: "2+2",
      windowSeats: ["A1", "A4", "B1", "B4"],
      aisleSeats: ["A2", "A3", "B2", "B3"],
      exitSeats: ["A1", "A4", "L1", "L4"]
    };

    res.json({
      success: true,
      data: {
        seats: seats,
        layout: layout, // Make sure layout is included
        tripId: trip_id,
        trip: {
          price: trip.price,
          vehicle: trip.vehicleId
        },
        totalSeats: seats.length,
        availableSeats: seats.filter(s => s.status === 'available').length,
        bookedSeats: seats.filter(s => s.status === 'booked').length,
        lockedSeats: seats.filter(s => s.status === 'locked').length
      }
    });

  } catch (error) {
    console.error('❌ Error in getAvailableSeats:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching seats',
      error: error.message
    });
  }
};

// @desc    Lock seats for booking
// @route   POST /api/seats/lock
// @access  Private
exports.lockSeats = async (req, res) => {
  try {
    const { tripId, seatNumbers, durationMinutes = 5 } = req.body;
    const userId = req.user.id;

    // Find seats that are available
    const seats = await Seat.find({
      tripId,
      number: { $in: seatNumbers },
      status: 'available'
    });

    // Check if all requested seats are available
    if (seats.length !== seatNumbers.length) {
      const foundNumbers = seats.map(s => s.number);
      const notAvailable = seatNumbers.filter(n => !foundNumbers.includes(n));
      
      return res.status(400).json({
        success: false,
        message: 'Some seats are not available',
        data: {
          notAvailable
        }
      });
    }

    // Lock each seat
    const lockedSeats = [];
    for (const seat of seats) {
      seat.status = 'locked';
      seat.lockedBy = userId;
      seat.lockedUntil = new Date(Date.now() + durationMinutes * 60 * 1000);
      await seat.save();
      lockedSeats.push(seat);
    }

    res.json({
      success: true,
      data: {
        seats: lockedSeats,
        lockedUntil: new Date(Date.now() + durationMinutes * 60 * 1000)
      }
    });

  } catch (error) {
    console.error('❌ Error in lockSeats:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while locking seats',
      error: error.message
    });
  }
};

// @desc    Release locked seats
// @route   POST /api/seats/release
// @access  Private
exports.releaseSeats = async (req, res) => {
  try {
    const { tripId, seatNumbers } = req.body;
    const userId = req.user.id;

    // Find seats locked by this user
    const result = await Seat.updateMany(
      {
        tripId,
        number: { $in: seatNumbers },
        status: 'locked',
        lockedBy: userId
      },
      {
        status: 'available',
        lockedBy: null,
        lockedUntil: null
      }
    );

    res.json({
      success: true,
      message: 'Seats released successfully',
      data: {
        modifiedCount: result.modifiedCount
      }
    });

  } catch (error) {
    console.error('❌ Error in releaseSeats:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while releasing seats',
      error: error.message
    });
  }
};

// @desc    Get real-time seat status
// @route   GET /api/seats/status/:tripId
// @access  Private
exports.getSeatStatus = async (req, res) => {
  try {
    const { tripId } = req.params;

    const seats = await Seat.find({ tripId })
      .select('number status lockedUntil lockedBy');

    res.json({
      success: true,
      data: seats
    });

  } catch (error) {
    console.error('❌ Error in getSeatStatus:', error);
    res.status(500).json({
      success: false,
      message: 'Server error while fetching seat status',
      error: error.message
    });
  }
};