// src/utils/notifications.js

const Notification = require('../models/Notification');
const User = require('../models/User');
const { getIO } = require('../config/socket');

/**
 * Send a notification to a user
 * @param {string} userId - The user ID to send notification to
 * @param {Object} notificationData - The notification data
 * @param {string} notificationData.title - Notification title
 * @param {string} notificationData.body - Notification body
 * @param {string} notificationData.type - Notification type (booking, payment, trip, cargo, promo, system)
 * @param {Object} notificationData.data - Additional data to store with notification
 * @param {string} notificationData.imageUrl - Optional image URL
 * @param {string} notificationData.actionUrl - Optional action URL
 * @param {string} notificationData.priority - Priority level (high, normal, low)
 * @returns {Promise<Object>} - The created notification
 */
exports.sendNotification = async (userId, notificationData) => {
  try {
    // Create notification in database
    const notification = await Notification.create({
      userId,
      title: notificationData.title,
      body: notificationData.body,
      type: notificationData.type || 'system',
      data: notificationData.data || {},
      imageUrl: notificationData.imageUrl,
      actionUrl: notificationData.actionUrl,
      priority: notificationData.priority || 'normal',
      isRead: false
    });

    // Get user's push tokens for push notifications
    const user = await User.findById(userId);
    
    // Send real-time notification via socket
    const io = getIO();
    io.to(`user:${userId}`).emit('new_notification', notification);

    // Send push notification if user has push tokens
    if (user && user.metadata && user.metadata.pushTokens && user.metadata.pushTokens.length > 0) {
      await exports.sendPushNotification(user.metadata.pushTokens, {
        title: notificationData.title,
        body: notificationData.body,
        data: notificationData.data,
        imageUrl: notificationData.imageUrl
      });
    }

    // Send email notification if enabled
    if (user && user.email && user.metadata?.notificationSettings?.emailEnabled) {
      await exports.sendEmailNotification(user.email, notificationData);
    }

    // Send SMS notification if enabled
    if (user && user.phone && user.metadata?.notificationSettings?.smsEnabled) {
      await exports.sendSMSNotification(user.phone, notificationData);
    }

    return notification;
  } catch (error) {
    console.error('Error sending notification:', error);
    return null;
  }
};

/**
 * Send push notification to user's devices
 * @param {Array} pushTokens - Array of push tokens
 * @param {Object} notificationData - Notification data
 */
exports.sendPushNotification = async (pushTokens, notificationData) => {
  try {
    // This would integrate with Firebase Cloud Messaging or similar
    // For now, just log
    console.log(`📱 Push notification would be sent to ${pushTokens.length} devices:`, notificationData);
    
    // Example implementation with Firebase:
    // const admin = require('firebase-admin');
    // const message = {
    //   notification: {
    //     title: notificationData.title,
    //     body: notificationData.body
    //   },
    //   data: notificationData.data,
    //   tokens: pushTokens.map(t => t.token)
    // };
    // await admin.messaging().sendEachForMulticast(message);
  } catch (error) {
    console.error('Error sending push notification:', error);
  }
};

/**
 * Send email notification
 * @param {string} email - Recipient email
 * @param {Object} notificationData - Notification data
 */
exports.sendEmailNotification = async (email, notificationData) => {
  try {
    // This would integrate with nodemailer
    const nodemailer = require('nodemailer');
    
    // Create transporter (configure with your email service)
    const transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || 'smtp.gmail.com',
      port: process.env.EMAIL_PORT || 587,
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
      }
    });

    const mailOptions = {
      from: `"Menahariya Smart" <${process.env.EMAIL_USER}>`,
      to: email,
      subject: notificationData.title,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #1A5F3E;">${notificationData.title}</h2>
          <p style="font-size: 16px;">${notificationData.body}</p>
          ${notificationData.imageUrl ? `<img src="${notificationData.imageUrl}" style="max-width: 100%; margin: 20px 0;">` : ''}
          <hr style="border: 1px solid #eee;">
          <p style="color: #666; font-size: 12px;">© 2025 Menahariya Smart. All rights reserved.</p>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    console.log(`📧 Email sent to ${email}`);
  } catch (error) {
    console.error('Error sending email notification:', error);
  }
};

/**
 * Send SMS notification
 * @param {string} phone - Recipient phone number
 * @param {Object} notificationData - Notification data
 */
exports.sendSMSNotification = async (phone, notificationData) => {
  try {
    // This would integrate with Twilio or similar SMS service
    const twilio = require('twilio');
    
    if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
      const client = twilio(
        process.env.TWILIO_ACCOUNT_SID,
        process.env.TWILIO_AUTH_TOKEN
      );

      const message = await client.messages.create({
        body: `${notificationData.title}: ${notificationData.body}`,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: phone
      });

      console.log(`📱 SMS sent to ${phone}: ${message.sid}`);
    } else {
      // Development mode - just log
      console.log(`📱 SMS would be sent to ${phone}: ${notificationData.title} - ${notificationData.body}`);
    }
  } catch (error) {
    console.error('Error sending SMS notification:', error);
  }
};

/**
 * Send bulk notifications to multiple users
 * @param {Array} userIds - Array of user IDs
 * @param {Object} notificationData - Notification data
 */
exports.sendBulkNotification = async (userIds, notificationData) => {
  try {
    const notifications = [];
    
    for (const userId of userIds) {
      const notification = await exports.sendNotification(userId, notificationData);
      notifications.push(notification);
    }

    return notifications;
  } catch (error) {
    console.error('Error sending bulk notifications:', error);
    return [];
  }
};

/**
 * Send notification to all drivers
 * @param {Object} notificationData - Notification data
 */
exports.notifyAllDrivers = async (notificationData) => {
  try {
    const drivers = await User.find({ role: 'driver', isActive: true }).select('_id');
    const driverIds = drivers.map(d => d._id);
    
    return await exports.sendBulkNotification(driverIds, notificationData);
  } catch (error) {
    console.error('Error notifying drivers:', error);
    return [];
  }
};

/**
 * Send notification to all admins
 * @param {Object} notificationData - Notification data
 */
exports.notifyAllAdmins = async (notificationData) => {
  try {
    const admins = await User.find({ role: 'admin', isActive: true }).select('_id');
    const adminIds = admins.map(a => a._id);
    
    return await exports.sendBulkNotification(adminIds, notificationData);
  } catch (error) {
    console.error('Error notifying admins:', error);
    return [];
  }
};

/**
 * Get unread notification count for a user
 * @param {string} userId - User ID
 */
exports.getUnreadCount = async (userId) => {
  try {
    const count = await Notification.countDocuments({
      userId,
      isRead: false
    });
    return count;
  } catch (error) {
    console.error('Error getting unread count:', error);
    return 0;
  }
};

/**
 * Mark notification as read
 * @param {string} notificationId - Notification ID
 * @param {string} userId - User ID
 */
exports.markAsRead = async (notificationId, userId) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: notificationId, userId },
      { isRead: true, readAt: new Date() },
      { new: true }
    );

    if (notification) {
      const io = getIO();
      io.to(`user:${userId}`).emit('notification_read', { notificationId });
    }

    return notification;
  } catch (error) {
    console.error('Error marking notification as read:', error);
    return null;
  }
};

/**
 * Mark all notifications as read for a user
 * @param {string} userId - User ID
 */
exports.markAllAsRead = async (userId) => {
  try {
    await Notification.updateMany(
      { userId, isRead: false },
      { isRead: true, readAt: new Date() }
    );

    const io = getIO();
    io.to(`user:${userId}`).emit('all_notifications_read');

    return true;
  } catch (error) {
    console.error('Error marking all as read:', error);
    return false;
  }
};

/**
 * Delete old notifications (cleanup job)
 * @param {number} days - Delete notifications older than this many days
 */
exports.cleanupOldNotifications = async (days = 30) => {
  try {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    const result = await Notification.deleteMany({
      createdAt: { $lt: cutoffDate },
      isRead: true // Only delete read notifications
    });

    console.log(`🧹 Cleaned up ${result.deletedCount} old notifications`);
    return result.deletedCount;
  } catch (error) {
    console.error('Error cleaning up notifications:', error);
    return 0;
  }
};