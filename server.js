const express = require('express');
const mongoose = require('mongoose');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');
const path = require('path');
require('dotenv').config();

// Import socket configuration
const { initSocket } = require('./src/config/socket');

// Import routes
const authRoutes = require('./src/routes/authRoutes');
const ticketRoutes = require('./src/routes/ticketRoutes');
const placeRoutes = require('./src/routes/placeRoutes');
const userRoutes = require('./src/routes/userRoutes');
const tripRoutes = require('./src/routes/tripRoutes');
const bookingRoutes = require('./src/routes/bookingRoutes');
const paymentRoutes = require('./src/routes/paymentRoutes');
const cargoRoutes = require('./src/routes/cargoRoutes');
const driverRoutes = require('./src/routes/driverRoutes');
const notificationRoutes = require('./src/routes/notificationRoutes');
const adminRoutes = require('./src/routes/adminRoutes');
const routeRoutes = require('./src/routes/routeRoutes');
const vehicleRoutes = require('./src/routes/vehicleRoutes');
const supportRoutes = require('./src/routes/supportRoutes');
const staffRoutes = require('./src/routes/staffRoutes');
const promotionRoutes = require('./src/routes/promotionRoutes');

// Import middleware
const { errorHandler } = require('./src/middleware/errorHandler');

const app = express();
const server = http.createServer(app);

// Initialize Socket.IO
const io = initSocket(server);

// Make io accessible to routes
app.set('io', io);

// Security middleware
app.use(helmet());

// ==================== CORS CONFIGURATION ====================
// Define allowed origins
const allowedOrigins = [
  'http://localhost:5000',
  'http://127.0.0.1:5000',
  'http://10.165.199.200:5000',
  'http://10.194.117.152:5000',
  'http://10.187.203.200:5000',
  'http://10.156.108.200:5000',
  'http://192.168.137.1:5000',
  'http://10.194.117.58:5000',
  'https://menahariya-backend.onrender.com',
  process.env.CLIENT_URL
].filter(Boolean); // Remove any null/undefined values

// CORS middleware with proper origin validation
app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps, curl, Postman)
    if (!origin) return callback(null, true);
    
    if (allowedOrigins.indexOf(origin) !== -1 || process.env.NODE_ENV === 'development') {
      callback(null, true);
    } else {
      console.log('❌ Blocked origin:', origin);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  optionsSuccessStatus: 200
}));

// Custom middleware to ensure CORS headers are set
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization, X-Device-ID, X-Request-ID');
  }
  
  // Handle OPTIONS method immediately
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

app.use((err, req, res, next) => {
  console.error(err);

  res.status(err.statusCode || 500).json({
    success: false,
    message: err.message || 'Server Error',
  });
});

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW) * 60 * 1000 || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX) || 100,
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Compression
app.use(compression());
app.use('/api/tickets', ticketRoutes);

// Logging
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Static files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ==================== API Routes ====================
console.log('📋 Registering API routes...');
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/places', placeRoutes);
app.use('/api/trips', tripRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/seats', require('./src/routes/seatRoutes'));
app.use('/api/favorites', require('./src/routes/favoritesRoutes'));
app.use('/api/payments', paymentRoutes);
app.use('/api/cargo', cargoRoutes);
app.use('/api/driver', driverRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/routes', routeRoutes);
app.use('/api/vehicles', vehicleRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/', promotionRoutes);
// In server.js, after all routes are mounted, add this debug:
console.log('\n🔍 Checking promotion routes registration...');
console.log('Promotion routes file loaded:', !!promotionRoutes);
console.log('Promotion routes registered at: /api/promotions');

// Health check route
app.get('/health', (req, res) => {
  const dbState = mongoose.connection.readyState;
  const dbStatus = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting'
  };

  res.status(200).json({
    success: true,
    message: 'Server is running',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
    database: {
      status: dbStatus[dbState] || 'unknown',
      name: mongoose.connection.name,
      host: mongoose.connection.host
    }
  });
});

// ==================== FIXED: Route debugging after routes are mounted ====================
// We need to wait for next tick to ensure routes are mounted
if (process.env.NODE_ENV === 'development') {
  process.nextTick(() => {
    console.log('\n📋 Registered Routes:');
    
    if (app._router && app._router.stack) {
      function printRoutes(stack, basePath = '') {
        stack.forEach((layer) => {
          if (layer.route) {
            const methods = Object.keys(layer.route.methods).join(', ').toUpperCase();
            console.log(`  ${methods} ${basePath}${layer.route.path}`);
          } else if (layer.name === 'router' && layer.handle.stack) {
            // Extract the base path from the layer's regexp
            const pathPart = layer.regexp.source
              .replace('\\/?(?=\\/|$)', '')
              .replace(/\\\//g, '/')
              .replace(/\^/g, '')
              .replace(/\?/g, '')
              .replace(/\(\?:\(\[\^\\\/\]\+\?\)\)/g, ':param');
            printRoutes(layer.handle.stack, basePath + pathPart);
          }
        });
      }
      
      printRoutes(app._router.stack);
      console.log('');
    } else {
      console.log('  No routes found or router not initialized');
    }
  });
}

// 404 handler for unmatched routes
app.use((req, res) => {
  console.log(`❌ 404 Not Found: ${req.method} ${req.originalUrl}`);
  res.status(404).json({
    success: false,
    message: `Cannot find ${req.method} ${req.originalUrl} on this server`
  });
});

// Error handling middleware
app.use(errorHandler);

// Database connection function
const connectDB = require('./src/config/database');

// Start server
const PORT = process.env.PORT || 3000;

// Helper function to get local IP
function getLocalIP() {
  try {
    const nets = require('os').networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name]) {
        if (net.family === 'IPv4' && !net.internal) {
          return net.address;
        }
      }
    }
  } catch (e) {
    // Ignore errors
  }
  return 'localhost';
}

// Connect to database and start server
const startServer = async () => {
  try {
    await connectDB();
    
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`\n🚀 Server running on port ${PORT}`);
      console.log(`📡 Environment: ${process.env.NODE_ENV}`);
      console.log(`🔗 Local URL: http://localhost:${PORT}/api`);
      console.log(`🌐 Network URL: http://${getLocalIP()}:${PORT}/api`);
      console.log(`🔌 Socket.IO ready for connections`);
      console.log(`💾 Database: ${mongoose.connection.name} on ${mongoose.connection.host}`);
      console.log(`📋 CORS allowed origins:`, allowedOrigins);
      console.log('');
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

// Graceful shutdown handlers
process.on('SIGTERM', () => {
  console.log('👋 SIGTERM received. Closing HTTP server and database connection...');
  server.close(() => {
    mongoose.connection.close(false).then(() => {
      console.log('✅ Server and database connection closed');
      process.exit(0);
    });
  });
});

process.on('SIGINT', () => {
  console.log('👋 SIGINT received. Closing HTTP server and database connection...');
  server.close(() => {
    mongoose.connection.close(false).then(() => {
      console.log('✅ Server and database connection closed');
      process.exit(0);
    });
  });
});

process.on('unhandledRejection', (err) => {
  console.error('❌ UNHANDLED REJECTION:', err);
  server.close(() => process.exit(1));
});

process.on('uncaughtException', (err) => {
  console.error('❌ UNCAUGHT EXCEPTION:', err);
  server.close(() => process.exit(1));
});