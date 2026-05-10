// backend/src/models/Promotion.js
const mongoose = require('mongoose');

console.log('🔧 Loading Promotion model...');

const promotionSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, required: true },
  imageUrl: { type: String, required: true },
  linkType: { type: String, enum: ['web', 'youtube', 'telegram', 'whatsapp', 'facebook', 'instagram', 'twitter', 'none'], default: 'web' },
  linkUrl: { type: String, default: '' },
  buttonText: { type: String, default: 'Learn More' },
  discountCode: { type: String, default: null },
  discountPercentage: { type: Number, default: 0 },
  validFrom: { type: Date, required: true },
  validUntil: { type: Date, required: true },
  targetAudience: { type: [String], default: ['all'] },
  priority: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
  views: { type: Number, default: 0 },
  clicks: { type: Number, default: 0 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

// Check if model already exists
let Promotion;
try {
  Promotion = mongoose.model('Promotion');
  console.log('📦 Promotion model already exists, reusing');
} catch (error) {
  Promotion = mongoose.model('Promotion', promotionSchema);
  console.log('✅ Promotion model created');
}

module.exports = Promotion;