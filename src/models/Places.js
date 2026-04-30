const mongoose = require('mongoose');

const placeSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true
  },
  city: String,
  station: String,
  popularity: {
    type: Number,
    default: 0
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

placeSchema.index({ name: 'text' });

module.exports = mongoose.model('Place', placeSchema); 