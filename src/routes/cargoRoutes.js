const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const cargoController = require('../controllers/cargoController');
const { protect, restrictTo } = require('../middleware/auth');
const { validate } = require('../middleware/validation');

// Validation rules
const registerCargoValidation = [
  body('senderName').notEmpty().withMessage('Sender name required'),
  body('senderPhone').isMobilePhone('any').withMessage('Valid sender phone required'),
  body('receiverName').notEmpty().withMessage('Receiver name required'),
  body('receiverPhone').isMobilePhone('any').withMessage('Valid receiver phone required'),
  body('tripId').notEmpty().withMessage('Trip ID required'),
  body('cargoTypeId').notEmpty().withMessage('Cargo type required'),
  body('weight').isFloat({ min: 0.1 }).withMessage('Valid weight required'),
  body('isFragile').optional().isBoolean(),
  body('isPerishable').optional().isBoolean(),
  body('needsRefrigeration').optional().isBoolean()
];

const trackCargoValidation = [
  body('trackingCode').notEmpty().withMessage('Tracking code required')
];

const calculateFeeValidation = [
  body('tripId').notEmpty().withMessage('Trip ID required'),
  body('cargoTypeId').notEmpty().withMessage('Cargo type required'),
  body('weight').isFloat({ min: 0.1 }).withMessage('Valid weight required'),
  body('isFragile').optional().isBoolean(),
  body('isPerishable').optional().isBoolean(),
  body('needsRefrigeration').optional().isBoolean()
];

// Public routes
router.get('/types', cargoController.getCargoTypes);
router.get('/track', cargoController.trackCargo);
router.post('/calculate-fee', calculateFeeValidation, validate, cargoController.calculateFee);

// Protected routes
router.post('/register', protect, registerCargoValidation, validate, cargoController.registerCargo);
router.get('/history', protect, cargoController.getCargoHistory);
router.get('/receipt/:id', protect, cargoController.getCargoReceipt);
router.get('/:id', protect, cargoController.getCargoDetails);

module.exports = router;