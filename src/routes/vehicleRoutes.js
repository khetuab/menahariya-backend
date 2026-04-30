const express = require('express');
const router = express.Router();
const { protect, restrictTo } = require('../middleware/auth');
const vehicleController = require('../controllers/vehicleController');

// All vehicle routes require admin authentication
router.use(protect, restrictTo('admin'));

// Vehicle CRUD routes
router.get('/', vehicleController.getAllVehicles);
router.get('/:id', vehicleController.getVehicleById);
router.post('/', vehicleController.createVehicle);
router.patch('/:id', vehicleController.updateVehicle);
router.delete('/:id', vehicleController.deleteVehicle);

module.exports = router;