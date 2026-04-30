// models/Favorite.js
const mongoose = require('mongoose');

const favoriteSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  tripId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Trip',
    required: true
  },
  type: {
    type: String,
    enum: ['trip', 'route', 'operator'],
    default: 'trip'
  }
}, {
  timestamps: true
});

favoriteSchema.index({ userId: 1, tripId: 1 }, { unique: true });

module.exports = mongoose.model('Favorite', favoriteSchema);