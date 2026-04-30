const crypto = require('crypto');
const QRCode = require('qrcode');

// Generate random string
exports.generateRandomString = (length = 10) => {
  return crypto.randomBytes(length).toString('hex').substring(0, length);
};

// Generate OTP
exports.generateOTP = (length = 6) => {
  const digits = '0123456789';
  let otp = '';
  for (let i = 0; i < length; i++) {
    otp += digits[Math.floor(Math.random() * 10)];
  }
  return otp;
};

// Generate QR code
exports.generateQRCode = async (data) => {
  try {
    const qrCode = await QRCode.toDataURL(JSON.stringify(data));
    return qrCode;
  } catch (error) {
    console.error('QR Code generation failed:', error);
    return null;
  }
};

// Format phone number
exports.formatPhoneNumber = (phone) => {
  const digits = phone.replace(/\D/g, '');
  
  if (digits.length === 10 && digits.startsWith('09')) {
    return `+251${digits.substring(1)}`;
  } else if (digits.length === 12 && digits.startsWith('251')) {
    return `+${digits}`;
  } else if (digits.length === 9) {
    return `+251${digits}`;
  }
  return phone;
};

// Calculate distance between two coordinates (Haversine formula)
exports.calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = 
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
    Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

// Format currency
exports.formatCurrency = (amount, currency = 'ETB') => {
  return `${currency} ${amount.toFixed(2)}`;
};

// Paginate results
exports.paginateResults = (page = 1, limit = 10) => {
  const skip = (page - 1) * limit;
  return { skip, limit };
};

// Get pagination metadata
exports.getPaginationMeta = (total, page, limit) => {
  return {
    page: parseInt(page),
    limit: parseInt(limit),
    total,
    pages: Math.ceil(total / limit),
    hasNext: page < Math.ceil(total / limit),
    hasPrev: page > 1
  };
};

// Filter object by allowed fields
exports.filterObj = (obj, ...allowedFields) => {
  const newObj = {};
  Object.keys(obj).forEach(key => {
    if (allowedFields.includes(key)) {
      newObj[key] = obj[key];
    }
  });
  return newObj;
};

// Sleep utility
exports.sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Retry function with exponential backoff
exports.retry = async (fn, maxAttempts = 3, baseDelay = 1000) => {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      return await fn();
    } catch (error) {
      if (i === maxAttempts - 1) throw error;
      const delay = baseDelay * Math.pow(2, i);
      await exports.sleep(delay);
    }
  }
};