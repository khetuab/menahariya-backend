const { validationResult } = require('express-validator');
const AppError = require('../utils/AppError');

// Validation middleware
exports.validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const errorMessages = errors.array().map(err => ({
      field: err.param,
      message: err.msg
    }));

    return next(new AppError('Validation failed', 400, errorMessages));
  }
  next();
};

// Custom validators
exports.validators = {
  // Phone number validator for Ethiopian numbers
  isEthiopianPhone: (value) => {
    const phoneRegex = /^(09|2519|\+2519)\d{8}$/;
    if (!phoneRegex.test(value)) {
      throw new Error('Please enter a valid Ethiopian phone number');
    }
    return true;
  },

  // Ethiopian license plate validator
  isLicensePlate: (value) => {
    const plateRegex = /^[A-Z]{2}-\d{4}-[A-Z]{2}$/;
    if (!plateRegex.test(value)) {
      throw new Error('Please enter a valid license plate (e.g., AA-1234-ET)');
    }
    return true;
  },

  // Date in future validator
  isFutureDate: (value) => {
    const date = new Date(value);
    if (date <= new Date()) {
      throw new Error('Date must be in the future');
    }
    return true;
  },

  // Array length validator
  arrayLength: (min, max) => (value) => {
    if (!Array.isArray(value)) {
      throw new Error('Must be an array');
    }
    if (value.length < min || value.length > max) {
      throw new Error(`Array must have between ${min} and ${max} items`);
    }
    return true;
  },

  // Seat number validator
  isSeatNumber: (value) => {
    const seatRegex = /^[A-Z]\d+$/;
    if (!seatRegex.test(value)) {
      throw new Error('Please enter a valid seat number (e.g., A1, B12)');
    }
    return true;
  }
};

// Sanitization middleware
exports.sanitize = {
  // Trim whitespace
  trim: (req, res, next) => {
    const trimValue = (obj) => {
      Object.keys(obj).forEach(key => {
        if (typeof obj[key] === 'string') {
          obj[key] = obj[key].trim();
        } else if (typeof obj[key] === 'object' && obj[key] !== null) {
          trimValue(obj[key]);
        }
      });
    };

    trimValue(req.body);
    trimValue(req.query);
    next();
  },

  // Escape HTML
  escapeHtml: (req, res, next) => {
    const escape = (str) => {
      return str.replace(/[&<>"]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        if (m === '"') return '&quot;';
        return m;
      });
    };

    const escapeObj = (obj) => {
      Object.keys(obj).forEach(key => {
        if (typeof obj[key] === 'string') {
          obj[key] = escape(obj[key]);
        } else if (typeof obj[key] === 'object' && obj[key] !== null) {
          escapeObj(obj[key]);
        }
      });
    };

    escapeObj(req.body);
    next();
  },

  // Normalize phone numbers
  normalizePhone: (req, res, next) => {
    const normalize = (phone) => {
      if (!phone) return phone;
      // Remove non-digits
      let digits = phone.replace(/\D/g, '');
      
      // Format Ethiopian numbers
      if (digits.startsWith('09') && digits.length === 10) {
        return '251' + digits.substring(1);
      } else if (digits.startsWith('2519') && digits.length === 12) {
        return digits;
      } else if (digits.startsWith('9') && digits.length === 9) {
        return '251' + digits;
      }
      return phone;
    };

    if (req.body.phone) req.body.phone = normalize(req.body.phone);
    if (req.body.senderPhone) req.body.senderPhone = normalize(req.body.senderPhone);
    if (req.body.receiverPhone) req.body.receiverPhone = normalize(req.body.receiverPhone);
    
    next();
  }
};