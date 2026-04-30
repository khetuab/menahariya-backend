const Seat = require('../models/Seat');
const Trip = require('../models/Trip');

module.exports = (socket, io) => {
  // Subscribe to seat updates for a trip
  socket.on('subscribe_seats', async (data) => {
    const { tripId } = data;
    socket.join(`trip:${tripId}`);
    console.log(`Socket ${socket.id} subscribed to trip:${tripId}`);
  });

  // Unsubscribe from seat updates
  socket.on('unsubscribe_seats', (data) => {
    const { tripId } = data;
    socket.leave(`trip:${tripId}`);
    console.log(`Socket ${socket.id} unsubscribed from trip:${tripId}`);
  });

  // Lock seat
  socket.on('lock_seat', async (data) => {
    const { tripId, seatNumber, duration } = data;

    try {
      const seat = await Seat.findOne({ tripId, number: seatNumber.toString() });
      
      if (!seat) {
        socket.emit('error', { message: 'Seat not found' });
        return;
      }

      if (seat.status !== 'available') {
        socket.emit('error', { message: 'Seat is not available' });
        return;
      }

      seat.status = 'locked';
      seat.lockedUntil = new Date(Date.now() + (duration * 60 * 1000));
      seat.lockedBy = socket.userId;
      await seat.save();

      // Broadcast to all clients in the trip room
      io.to(`trip:${tripId}`).emit('seat_locked', {
        tripId,
        seatNumber,
        lockedUntil: seat.lockedUntil,
        lockedBy: socket.userId
      });

      console.log(`Seat ${seatNumber} locked for trip ${tripId}`);
    } catch (error) {
      console.error('Error locking seat:', error);
      socket.emit('error', { message: 'Failed to lock seat' });
    }
  });

  // Release seat
  socket.on('release_seat', async (data) => {
    const { tripId, seatNumber } = data;

    try {
      const seat = await Seat.findOne({ tripId, number: seatNumber.toString() });

      if (!seat) {
        socket.emit('error', { message: 'Seat not found' });
        return;
      }

      if (seat.status === 'locked' && seat.lockedBy === socket.userId) {
        seat.status = 'available';
        seat.lockedUntil = null;
        seat.lockedBy = null;
        await seat.save();

        // Broadcast to all clients in the trip room
        io.to(`trip:${tripId}`).emit('seat_released', {
          tripId,
          seatNumber
        });

        console.log(`Seat ${seatNumber} released for trip ${tripId}`);
      }
    } catch (error) {
      console.error('Error releasing seat:', error);
      socket.emit('error', { message: 'Failed to release seat' });
    }
  });

  // Get seat status
  socket.on('get_seat_status', async (data) => {
    const { tripId, seatNumber } = data;

    try {
      const seat = await Seat.findOne({ tripId, number: seatNumber.toString() });
      
      if (!seat) {
        socket.emit('error', { message: 'Seat not found' });
        return;
      }

      socket.emit('seat_status', {
        tripId,
        seatNumber,
        status: seat.status,
        lockedUntil: seat.lockedUntil
      });
    } catch (error) {
      console.error('Error getting seat status:', error);
      socket.emit('error', { message: 'Failed to get seat status' });
    }
  });
};