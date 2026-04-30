const Trip = require('../models/Trip');
const Booking = require('../models/Booking');

module.exports = (socket, io) => {
  // Join trip room
  socket.on('join_trip_room', (data) => {
    const { tripId } = data;
    socket.join(`trip:${tripId}`);
    console.log(`Socket ${socket.id} joined trip:${tripId}`);
  });

  // Leave trip room
  socket.on('leave_trip_room', (data) => {
    const { tripId } = data;
    socket.leave(`trip:${tripId}`);
    console.log(`Socket ${socket.id} left trip:${tripId}`);
  });

  // Update trip status (driver only)
  socket.on('update_trip_status', async (data) => {
    const { tripId, status, reason } = data;

    // Check if user is driver (should be verified by auth middleware)
    if (socket.userRole !== 'driver') {
      socket.emit('error', { message: 'Only drivers can update trip status' });
      return;
    }

    try {
      const trip = await Trip.findById(tripId);
      
      if (!trip) {
        socket.emit('error', { message: 'Trip not found' });
        return;
      }

      if (trip.driverId.toString() !== socket.userId) {
        socket.emit('error', { message: 'Not authorized to update this trip' });
        return;
      }

      trip.status = status;
      if (status === 'delayed' && reason) {
        trip.metadata = trip.metadata || {};
        trip.metadata.delayReason = reason;
        trip.metadata.delayedAt = new Date();
      }
      await trip.save();

      // Broadcast to all clients in the trip room
      io.to(`trip:${tripId}`).emit('trip_status_updated', {
        tripId,
        status,
        reason,
        updatedAt: new Date()
      });

      console.log(`Trip ${tripId} status updated to ${status}`);
    } catch (error) {
      console.error('Error updating trip status:', error);
      socket.emit('error', { message: 'Failed to update trip status' });
    }
  });

  // Update driver location
  socket.on('driver_location', (data) => {
    const { tripId, lat, lng, timestamp } = data;

    // Broadcast to passengers in the trip room
    io.to(`trip:${tripId}`).emit('driver_location_updated', {
      tripId,
      lat,
      lng,
      timestamp
    });

    console.log(`Driver location updated for trip ${tripId}`);
  });

  // Get trip updates
  socket.on('get_trip_updates', async (data) => {
    const { tripId } = data;

    try {
      const trip = await Trip.findById(tripId)
        .populate('routeId')
        .populate('vehicleId')
        .populate('driverId', 'fullName phone rating');

      if (!trip) {
        socket.emit('error', { message: 'Trip not found' });
        return;
      }

      socket.emit('trip_details', {
        tripId,
        status: trip.status,
        departureTime: trip.departureTime,
        arrivalTime: trip.arrivalTime,
        availableSeats: trip.availableSeats,
        driver: trip.driverId,
        vehicle: trip.vehicleId
      });
    } catch (error) {
      console.error('Error getting trip updates:', error);
      socket.emit('error', { message: 'Failed to get trip updates' });
    }
  });
};