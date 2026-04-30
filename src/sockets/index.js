const seatHandler = require('./seatHandler');
const tripHandler = require('./tripHandler');
const notificationHandler = require('./notificationHandler');

// Initialize all socket handlers
const initializeSocketHandlers = (io) => {
  io.on('connection', (socket) => {
    console.log(`🔌 New socket connection: ${socket.id}`);

    // Initialize handlers
    seatHandler(socket, io);
    tripHandler(socket, io);
    notificationHandler(socket, io);

    // Handle disconnection
    socket.on('disconnect', () => {
      console.log(`🔌 Socket disconnected: ${socket.id}`);
    });

    // Handle errors
    socket.on('error', (error) => {
      console.error('❌ Socket error:', error);
    });
  });

  return io;
};

module.exports = initializeSocketHandlers;