const Notification = require('../models/Notification');

module.exports = (socket, io) => {
  // Join user's personal notification room
  socket.on('join_user_room', (data) => {
    const { userId } = data;
    socket.join(`user:${userId}`);
    console.log(`Socket ${socket.id} joined user:${userId}`);
  });

  // Mark notification as read
  socket.on('mark_notification_read', async (data) => {
    const { notificationId } = data;

    try {
      const notification = await Notification.findById(notificationId);
      
      if (!notification) {
        socket.emit('error', { message: 'Notification not found' });
        return;
      }

      if (notification.userId.toString() !== socket.userId) {
        socket.emit('error', { message: 'Not authorized' });
        return;
      }

      notification.isRead = true;
      notification.readAt = new Date();
      await notification.save();

      // Send updated unread count to user
      const unreadCount = await Notification.countDocuments({
        userId: socket.userId,
        isRead: false
      });

      io.to(`user:${socket.userId}`).emit('unread_count_updated', {
        count: unreadCount
      });
    } catch (error) {
      console.error('Error marking notification as read:', error);
      socket.emit('error', { message: 'Failed to mark notification as read' });
    }
  });

  // Mark all notifications as read
  socket.on('mark_all_read', async () => {
    try {
      await Notification.updateMany(
        { userId: socket.userId, isRead: false },
        { isRead: true, readAt: new Date() }
      );

      io.to(`user:${socket.userId}`).emit('unread_count_updated', {
        count: 0
      });
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
      socket.emit('error', { message: 'Failed to mark all as read' });
    }
  });

  // Get unread count
  socket.on('get_unread_count', async () => {
    try {
      const count = await Notification.countDocuments({
        userId: socket.userId,
        isRead: false
      });

      socket.emit('unread_count', { count });
    } catch (error) {
      console.error('Error getting unread count:', error);
      socket.emit('error', { message: 'Failed to get unread count' });
    }
  });

  // Helper function to send notification to user
  const sendNotification = async (userId, notificationData) => {
    try {
      const notification = await Notification.create({
        userId,
        ...notificationData
      });

      io.to(`user:${userId}`).emit('new_notification', notification);

      // Update unread count
      const unreadCount = await Notification.countDocuments({
        userId,
        isRead: false
      });

      io.to(`user:${userId}`).emit('unread_count_updated', {
        count: unreadCount
      });

      return notification;
    } catch (error) {
      console.error('Error sending notification:', error);
      return null;
    }
  };

  // Expose helper function to other handlers
  socket.sendNotification = sendNotification;
};