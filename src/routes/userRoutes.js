const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const userController = require('../controllers/userController');
const { protect, restrictTo } = require('../middleware/auth');
const { validate } = require('../middleware/validation');
const { uploadSingle } = require('../middleware/upload');

// Validation rules
const updateProfileValidation = [
  body('fullName').optional().notEmpty().withMessage('Full name cannot be empty'),
  body('email').optional().isEmail().withMessage('Valid email required'),
  body('address').optional(),
  body('city').optional(),
  body('dateOfBirth').optional().isDate().withMessage('Valid date required'),
  body('gender').optional().isIn(['male', 'female', 'other']).withMessage('Invalid gender')
];

const preferencesValidation = [
  body('notificationsEnabled').optional().isBoolean(),
  body('darkMode').optional().isBoolean(),
  body('language').optional().isIn(['en', 'am']),
  body('saveHistory').optional().isBoolean(),
  body('autoDownloadTickets').optional().isBoolean(),
  body('receivePromotions').optional().isBoolean()
];

// Profile routes
router.get('/profile', protect, userController.getCurrentUser);
router.patch('/update-profile', protect, updateProfileValidation, validate, userController.updateProfile);
router.post('/update-avatar', protect, uploadSingle('avatar'), userController.uploadAvatar);

// User data routes
router.get('/preferences', protect, userController.getUserPreferences);
router.put('/preferences', protect, preferencesValidation, validate, userController.updateUserPreferences);
router.get('/statistics', protect, userController.getUserStatistics);
router.get('/:id', protect, userController.getUserById);
router.get('/', userController.getAllUsers);
router.patch('/:id', userController.updateUserById);
router.post('/', userController.createUser);
router.get('/drivers', protect, restrictTo('admin'), userController.getDrivers);
// Account management
router.delete('/account', protect, body('password').notEmpty(), validate, userController.deleteAccount);

// Favorites
router.post('/favorites/toggle', protect, userController.toggleFavorite);
router.get('/favorites', protect, userController.getFavorites);

// Admin only routes
router.get('/admin/all', protect, restrictTo('admin'), (req, res) => {
  res.status(200).json({ message: 'Admin access granted' });
});

module.exports = router;