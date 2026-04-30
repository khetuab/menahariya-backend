// src/models/ActivityLog.js

const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema({
  adminId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  action: {
    type: String,
    required: true,
    enum: [
      'login',
      'logout',
      'profile_update',
      'profile_image_upload',
      'profile_image_remove',
      'password_change',
      'user_create',
      'user_update',
      'user_delete',
      'trip_create',
      'trip_update',
      'trip_delete',
      'trip_cancel',
      'vehicle_create',
      'vehicle_update',
      'vehicle_delete',
      'route_create',
      'route_update',
      'route_delete',
      'notification_send',
      'settings_update',
      'backup_create',
      'report_generate',
      'export_data'
    ]
  },
  details: {
    type: String,
    required: true
  },
  ipAddress: {
    type: String
  },
  userAgent: {
    type: String
  },
  metadata: {
    type: mongoose.Schema.Types.Mixed
  }
}, {
  timestamps: true
});

// Indexes
activityLogSchema.index({ adminId: 1 });
activityLogSchema.index({ createdAt: -1 });
activityLogSchema.index({ action: 1 });

module.exports = mongoose.model('ActivityLog', activityLogSchema);