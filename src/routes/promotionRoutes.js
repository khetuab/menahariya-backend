// backend/src/routes/promotionRoutes.js
const express = require('express');
const router = express.Router();
const promotionController = require('../controllers/promotionController');

console.log('🔧 Loading promotionRoutes.js...');

// Check if controller methods exist
console.log('📋 promotionController methods:', Object.keys(promotionController));

const { protect, restrictTo } = require('../middleware/auth');

console.log('🔐 Auth middleware loaded');

// User routes
router.get('/active', protect, promotionController.getActivePromotions);
console.log('✅ Route registered: GET /active');

router.post('/:id/view', protect, promotionController.trackView);
console.log('✅ Route registered: POST /:id/view');

router.post('/:id/click', protect, promotionController.trackClick);
console.log('✅ Route registered: POST /:id/click');

// Admin routes
router.get('/admin/promotions', protect, restrictTo('admin'), promotionController.getAllPromotions);
console.log('✅ Route registered: GET /admin/promotions');

router.post('/admin/promotions', protect, restrictTo('admin'), promotionController.createPromotion);
console.log('✅ Route registered: POST /admin/promotions');

router.get('/admin/promotions/:id', protect, restrictTo('admin'), promotionController.getPromotionById);
console.log('✅ Route registered: GET /admin/promotions/:id');

router.put('/admin/promotions/:id', protect, restrictTo('admin'), promotionController.updatePromotion);
console.log('✅ Route registered: PUT /admin/promotions/:id');

router.delete('/admin/promotions/:id', protect, restrictTo('admin'), promotionController.deletePromotion);
console.log('✅ Route registered: DELETE /admin/promotions/:id');

router.patch('/admin/promotions/:id/toggle', protect, restrictTo('admin'), promotionController.togglePromotionStatus);
console.log('✅ Route registered: PATCH /admin/promotions/:id/toggle');

console.log('✅ promotionRoutes.js loaded successfully');

module.exports = router;