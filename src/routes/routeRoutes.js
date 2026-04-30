const express = require('express');
const router = express.Router();
const { protect, restrictTo } = require('../middleware/auth');
const tripController = require('../controllers/tripController');

// ============ ROUTE MANAGEMENT ROUTES ============

// Get all routes (with pagination and search)
router.get(
  '/',
  protect,
  restrictTo('admin'),
  tripController.getAllRoutes
);

// Get single route
router.get(
  '/:id',
  protect,
  restrictTo('admin'),
  tripController.getRouteById
);

// Create new route
router.post(
  '/',
  protect,
  restrictTo('admin'),
  tripController.createRoute
);

// Update route
router.patch(
  '/:id',
  protect,
  restrictTo('admin'),
  tripController.updateRoute
);

// Delete route
router.delete(
  '/:id',
  protect,
  restrictTo('admin'),
  tripController.deleteRoute
);

// Toggle route status
router.patch(
  '/:id/status',
  protect,
  restrictTo('admin'),
  tripController.toggleRouteStatus
);

module.exports = router;