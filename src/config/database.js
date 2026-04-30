const mongoose = require('mongoose');

// Connection options for Mongoose 7+ (deprecated options removed)
const connectionOptions = {
  autoIndex: true, // Build indexes
  maxPoolSize: 10, // Maintain up to 10 socket connections
  serverSelectionTimeoutMS: 5000, // Keep trying to send operations for 5 seconds
  socketTimeoutMS: 45000, // Close sockets after 45 seconds of inactivity
  family: 4 // Use IPv4, skip trying IPv6
};

// Connect to MongoDB with retry logic
const connectDB = async (retryCount = 0) => {
  const maxRetries = 5;
  
  try {
    // Log the connection attempt (without showing password)
    const sanitizedUri = process.env.MONGODB_URI.replace(
      /:([^:@]+)@/,
      ':****@'
    );
    console.log(`🔌 Connecting to MongoDB: ${sanitizedUri}`);
    
    const conn = await mongoose.connect(process.env.MONGODB_URI, connectionOptions);
    
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    console.log(`📦 Database: ${conn.connection.name}`);
    console.log(`🔌 Connection State: ${getConnectionState(conn.connection.readyState)}`);
    
    return conn;
  } catch (error) {
    console.error(`❌ MongoDB Connection Error (Attempt ${retryCount + 1}/${maxRetries}):`, error.message);
    
    if (retryCount < maxRetries - 1) {
      console.log(`⏳ Retrying in 5 seconds...`);
      await new Promise(resolve => setTimeout(resolve, 5000));
      return connectDB(retryCount + 1);
    } else {
      console.error('❌ Max retries reached. Could not connect to MongoDB.');
      throw error;
    }
  }
};

// Helper to get readable connection state
const getConnectionState = (state) => {
  switch (state) {
    case 0: return 'disconnected';
    case 1: return 'connected';
    case 2: return 'connecting';
    case 3: return 'disconnecting';
    default: return 'unknown';
  }
};

// Handle connection events
mongoose.connection.on('connected', () => {
  console.log('📦 Mongoose connected to DB');
});

mongoose.connection.on('error', (err) => {
  console.error('❌ Mongoose connection error:', err);
});

mongoose.connection.on('disconnected', () => {
  console.log('⚠️ Mongoose disconnected');
});

mongoose.connection.on('reconnected', () => {
  console.log('🔄 Mongoose reconnected to DB');
});

mongoose.connection.on('reconnectFailed', () => {
  console.error('❌ Mongoose reconnection failed');
});

// Graceful shutdown for app termination
const gracefulShutdown = async () => {
  try {
    await mongoose.connection.close();
    console.log('Mongoose connection closed due to app termination');
    process.exit(0);
  } catch (err) {
    console.error('Error during graceful shutdown:', err);
    process.exit(1);
  }
};

// Handle app termination
process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);

// Handle nodemon restarts
process.once('SIGUSR2', async () => {
  await gracefulShutdown();
  process.kill(process.pid, 'SIGUSR2');
});

module.exports = connectDB;