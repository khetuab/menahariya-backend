const express = require('express');
const router = express.Router();
const PaymentMethod = require('../../models/PaymentMethod');
const CargoType = require('../../models/CargoType');
const Amenity = require('../../models/Amenity');

// Get all static data
router.get('/static-data', async (req, res) => {
  try {
    const [paymentMethods, cargoTypes, amenities] = await Promise.all([
      PaymentMethod.find({ isActive: true }),
      CargoType.find({ isActive: true }),
      Amenity.find({ isAvailable: true })
    ]);
    
    res.json({
      success: true,
      data: { paymentMethods, cargoTypes, amenities }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Admin: Add new payment method
router.post('/payment-methods', async (req, res) => {
  try {
    const paymentMethod = new PaymentMethod(req.body);
    await paymentMethod.save();
    res.json({ success: true, data: paymentMethod });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// Admin: Update payment method
router.put('/payment-methods/:id', async (req, res) => {
  try {
    const paymentMethod = await PaymentMethod.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    res.json({ success: true, data: paymentMethod });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// Similar routes for cargo types and amenities...