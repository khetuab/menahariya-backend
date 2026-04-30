const QRCode = require('qrcode');
const crypto = require('crypto');

// Generate QR code from data
exports.generateQRCode = async (data) => {
  try {
    // Convert data to JSON string
    const jsonData = JSON.stringify(data);
    
    // Generate QR code as data URL
    const qrCode = await QRCode.toDataURL(jsonData, {
      errorCorrectionLevel: 'H',
      type: 'image/png',
      quality: 0.92,
      margin: 1,
      color: {
        dark: '#000000',
        light: '#ffffff'
      }
    });
    
    return qrCode;
  } catch (error) {
    console.error('QR Code generation failed:', error);
    throw new Error('Failed to generate QR code');
  }
};

// Generate QR code as buffer (for file download)
exports.generateQRCodeBuffer = async (data) => {
  try {
    const jsonData = JSON.stringify(data);
    
    const buffer = await QRCode.toBuffer(jsonData, {
      errorCorrectionLevel: 'H',
      type: 'png',
      quality: 0.92,
      margin: 1,
      color: {
        dark: '#000000',
        light: '#ffffff'
      }
    });
    
    return buffer;
  } catch (error) {
    console.error('QR Code buffer generation failed:', error);
    throw new Error('Failed to generate QR code buffer');
  }
};

// Generate QR code for ticket
exports.generateTicketQR = async (ticketData) => {
  const qrData = {
    id: ticketData.id || ticketData._id,
    type: 'ticket',
    ticketNumber: ticketData.ticketNumber || ticketData._id,
    seatNumber: ticketData.seatNumber,
    tripId: ticketData.tripId,
    passengerId: ticketData.passengerId,
    departureTime: ticketData.departureTime,
    origin: ticketData.origin,
    destination: ticketData.destination,
    timestamp: new Date().toISOString(),
    hash: generateHash(ticketData)
  };
  
  return exports.generateQRCode(qrData);
};

// Generate QR code for cargo
exports.generateCargoQR = async (cargoData) => {
  const qrData = {
    id: cargoData.id || cargoData._id,
    type: 'cargo',
    trackingCode: cargoData.trackingCode,
    weight: cargoData.weight,
    destination: cargoData.destination,
    receiverName: cargoData.receiverName,
    receiverPhone: cargoData.receiverPhone,
    timestamp: new Date().toISOString(),
    hash: generateHash(cargoData)
  };
  
  return exports.generateQRCode(qrData);
};

// Generate QR code for payment
exports.generatePaymentQR = async (paymentData) => {
  const qrData = {
    id: paymentData.id || paymentData._id,
    type: 'payment',
    amount: paymentData.amount,
    reference: paymentData.reference || paymentData._id,
    timestamp: new Date().toISOString(),
    hash: generateHash(paymentData)
  };
  
  return exports.generateQRCode(qrData);
};

// Generate QR code for boarding pass
exports.generateBoardingQR = async (ticketData) => {
  const qrData = {
    id: ticketData.id || ticketData._id,
    type: 'boarding',
    ticketNumber: ticketData.ticketNumber || ticketData._id,
    seatNumber: ticketData.seatNumber,
    tripId: ticketData.tripId,
    passengerName: ticketData.passengerName,
    departureTime: ticketData.departureTime,
    gate: ticketData.gate || 'Main Gate',
    timestamp: new Date().toISOString(),
    hash: generateHash(ticketData)
  };
  
  return exports.generateQRCode(qrData);
};

// Generate multiple QR codes in batch
exports.generateBatchQR = async (items) => {
  const results = [];
  
  for (const item of items) {
    try {
      let qrCode;
      switch (item.type) {
        case 'ticket':
          qrCode = await exports.generateTicketQR(item.data);
          break;
        case 'cargo':
          qrCode = await exports.generateCargoQR(item.data);
          break;
        case 'payment':
          qrCode = await exports.generatePaymentQR(item.data);
          break;
        default:
          qrCode = await exports.generateQRCode(item.data);
      }
      
      results.push({
        id: item.id,
        type: item.type,
        qrCode
      });
    } catch (error) {
      console.error(`Failed to generate QR for item ${item.id}:`, error);
      results.push({
        id: item.id,
        type: item.type,
        error: error.message
      });
    }
  }
  
  return results;
};

// Verify QR code data
exports.verifyQRData = (qrData, originalData) => {
  try {
    // Check if QR data has hash
    if (!qrData.hash) {
      return false;
    }
    
    // Generate hash from original data
    const expectedHash = generateHash(originalData);
    
    // Compare hashes
    return qrData.hash === expectedHash;
  } catch (error) {
    console.error('QR verification failed:', error);
    return false;
  }
};

// Generate hash for QR data (security)
const generateHash = (data) => {
  const hashData = {
    id: data.id || data._id,
    timestamp: new Date().toISOString().split('T')[0], // Use date only
    secret: process.env.QR_SECRET || 'menahariya-secret'
  };
  
  return crypto
    .createHash('sha256')
    .update(JSON.stringify(hashData))
    .digest('hex')
    .substring(0, 16); // Use first 16 chars for shorter QR
};

// Parse QR code data
exports.parseQRData = (qrString) => {
  try {
    // Check if it's a data URL
    if (qrString.startsWith('data:image')) {
      // Extract base64 data
      const base64Data = qrString.split(',')[1];
      const jsonStr = Buffer.from(base64Data, 'base64').toString();
      return JSON.parse(jsonStr);
    }
    
    // Assume it's JSON string
    return JSON.parse(qrString);
  } catch (error) {
    console.error('Failed to parse QR data:', error);
    return null;
  }
};

// Generate QR code as SVG
exports.generateQRSVG = async (data) => {
  try {
    const jsonData = JSON.stringify(data);
    
    const svg = await QRCode.toString(jsonData, {
      type: 'svg',
      errorCorrectionLevel: 'H',
      margin: 1,
      color: {
        dark: '#000000',
        light: '#ffffff'
      }
    });
    
    return svg;
  } catch (error) {
    console.error('QR SVG generation failed:', error);
    throw new Error('Failed to generate QR SVG');
  }
};

// Generate QR code with custom styling
exports.generateStyledQR = async (data, options = {}) => {
  const {
    size = 300,
    margin = 1,
    darkColor = '#1A5F3E', // Menahariya green
    lightColor = '#ffffff',
    errorCorrection = 'H'
  } = options;
  
  try {
    const jsonData = JSON.stringify(data);
    
    const qrCode = await QRCode.toDataURL(jsonData, {
      errorCorrectionLevel: errorCorrection,
      type: 'image/png',
      quality: 0.92,
      margin,
      width: size,
      color: {
        dark: darkColor,
        light: lightColor
      }
    });
    
    return qrCode;
  } catch (error) {
    console.error('Styled QR generation failed:', error);
    throw new Error('Failed to generate styled QR code');
  }
};

// Generate QR code for ticket with logo
exports.generateTicketQRWithLogo = async (ticketData, logoPath) => {
  try {
    const qrData = {
      id: ticketData.id || ticketData._id,
      type: 'ticket',
      ticketNumber: ticketData.ticketNumber || ticketData._id,
      seatNumber: ticketData.seatNumber,
      tripId: ticketData.tripId,
      passengerName: ticketData.passengerName,
      hash: generateHash(ticketData)
    };
    
    const jsonData = JSON.stringify(qrData);
    
    // Note: Adding logo requires additional library like 'qr-image-with-logo'
    // This is a simplified version
    const qrCode = await QRCode.toDataURL(jsonData, {
      errorCorrectionLevel: 'H',
      type: 'image/png',
      quality: 0.92,
      margin: 2
    });
    
    return qrCode;
  } catch (error) {
    console.error('Ticket QR with logo generation failed:', error);
    throw new Error('Failed to generate ticket QR');
  }
};

// Schedule cleanup of old QR codes (if storing them)
exports.scheduleQRCleanup = () => {
  // This would be used if you're storing QR images on disk
  // Runs every day at midnight
  const schedule = require('node-schedule');
  
  schedule.scheduleJob('0 0 * * *', () => {
    console.log('🧹 Running QR code cleanup job...');
    // Implement cleanup logic here
  });
};