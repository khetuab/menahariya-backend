const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const authController = require('../controllers/authController');
const { validate } = require('../middleware/validation');
const { protect } = require('../middleware/auth');

// Validation rules
// Update the register validation
const registerValidation = [
  body('fullName').notEmpty().withMessage('Full name is required'),
  body('phone')
    .notEmpty()
    .custom((value) => {
      // Remove all non-digits
      const digits = value.replace(/\D/g, '');
      
      // Check for valid Ethiopian formats
      const isValid = 
        (digits.length === 10 && digits.startsWith('09')) || // 0912345678
        (digits.length === 12 && digits.startsWith('251')) || // 251912345678
        (digits.length === 13 && digits.startsWith('251')); // +251912345678 (without +)
      
      if (!isValid) {
        throw new Error('Valid Ethiopian phone number required');
      }
      return true;
    })
    .withMessage('Valid phone number required'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('email').optional().isEmail().withMessage('Valid email required')
];

const loginValidation = [
  body('phone').notEmpty().withMessage('Phone number required'),
  body('password').notEmpty().withMessage('Password required')
];

const otpValidation = [
  body('phone').notEmpty().withMessage('Phone number required'),
  body('otp').isLength({ min: 6, max: 6 }).withMessage('Valid OTP required')
];

const passwordResetValidation = [
  body('phone').notEmpty().withMessage('Phone number required'),
  body('otp').isLength({ min: 6, max: 6 }).withMessage('Valid OTP required'),
  body('newPassword').isLength({ min: 6 }).withMessage('Password must be at least 6 characters')
];

const changePasswordValidation = [
  body('currentPassword').notEmpty().withMessage('Current password required'),
  body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')
];

// Routes - verify all handlers exist in authController
router.post('/register', registerValidation, validate, authController.register);
router.post('/login', loginValidation, validate, authController.login);
router.post('/verify-otp', otpValidation, validate, authController.verifyOTP);
router.post('/resend-otp', body('phone').notEmpty(), validate, authController.resendOTP);
router.post('/forgot-password', body('phone').notEmpty(), validate, authController.forgotPassword);
router.post('/reset-password', passwordResetValidation, validate, authController.resetPassword);
router.post('/change-password', protect, changePasswordValidation, validate, authController.changePassword);
router.post('/refresh', authController.refreshToken);
router.post('/logout', protect, authController.logout);
router.get('/verify', protect, authController.verifyToken);

module.exports = router;