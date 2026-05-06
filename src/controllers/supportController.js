const SupportTicket = require('../models/SupportTicket');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

// @desc    Submit support request
// @route   POST /api/support/contact
// @access  Public
exports.submitSupportRequest = catchAsync(async (req, res, next) => {
  const { name, email, subject, message, userId } = req.body;

  // Validate required fields
  if (!name || !email || !subject || !message) {
    return next(new AppError('Please provide all required fields', 400));
  }

  // Create support ticket
  const ticket = await SupportTicket.create({
    name,
    email,
    subject,
    message,
    userId: userId || null,
  });

  // TODO: Send email notification to admin (optional)
  // await sendEmailToAdmin(ticket);

  res.status(201).json({
    success: true,
    message: 'Support request submitted successfully',
    data: {
      ticketId: ticket._id,
      status: ticket.status,
      createdAt: ticket.createdAt,
    },
  });
});

// @desc    Get user's support tickets
// @route   GET /api/support/my-tickets
// @access  Private
exports.getMyTickets = catchAsync(async (req, res, next) => {
  const tickets = await SupportTicket.find({ userId: req.user.id })
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    data: tickets,
  });
});

// @desc    Get all support tickets (Admin only)
// @route   GET /api/support/all
// @access  Private/Admin
exports.getAllTickets = catchAsync(async (req, res, next) => {
  const { page = 1, limit = 20, status } = req.query;
  const query = {};

  if (status && status !== 'all') {
    query.status = status;
  }

  const tickets = await SupportTicket.find(query)
    .populate('userId', 'fullName phone email')
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(parseInt(limit));

  const total = await SupportTicket.countDocuments(query);

  res.status(200).json({
    success: true,
    data: tickets,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      pages: Math.ceil(total / limit),
    },
  });
});

// @desc    Update ticket status (Admin only)
// @route   PATCH /api/support/:ticketId/status
// @access  Private/Admin
exports.updateTicketStatus = catchAsync(async (req, res, next) => {
  const { ticketId } = req.params;
  const { status, adminResponse } = req.body;

  const ticket = await SupportTicket.findById(ticketId);
  if (!ticket) {
    return next(new AppError('Ticket not found', 404));
  }

  ticket.status = status || ticket.status;
  
  // If admin added a response
  let newResponseAdded = false;
  if (adminResponse) {
    // Store previous response to track if new
    const previousResponse = ticket.adminResponse;
    ticket.adminResponse = adminResponse;
    newResponseAdded = previousResponse !== adminResponse;
  }
  
  if (status === 'resolved') {
    ticket.resolvedAt = new Date();
  }

  await ticket.save();

  // Send notification to user if there's a new response
  if (newResponseAdded && ticket.userId) {
    // Create notification in database
    const notification = await Notification.create({
      userId: ticket.userId,
      title: 'Support Ticket Update',
      body: `Admin responded to your ticket: "${ticket.subject}"`,
      type: 'support',
      data: {
        ticketId: ticket._id,
        ticketSubject: ticket.subject,
        adminResponse: adminResponse,
      },
      isRead: false,
    });

    // Emit socket event for real-time notification
    try {
      const io = getIO();
      io.to(`user:${ticket.userId}`).emit('new_notification', {
        id: notification._id,
        title: notification.title,
        body: notification.body,
        type: notification.type,
        createdAt: notification.createdAt,
      });
    } catch (socketError) {
      console.error('Socket emission failed:', socketError);
    }
  }

  res.status(200).json({
    success: true,
    message: 'Ticket updated successfully',
    data: ticket,
  });
});

// Add this method to supportController.js

// @desc    Add reply to support ticket
// @route   POST /api/support/:ticketId/reply
// @access  Private (Admin or Ticket Owner)
exports.addReply = catchAsync(async (req, res, next) => {
  const { ticketId } = req.params;
  const { message } = req.body;
  const userId = req.user.id;
  const userRole = req.user.role;

  if (!message || message.trim().isEmpty) {
    return next(new AppError('Reply message is required', 400));
  }

  // Find the ticket
  const ticket = await SupportTicket.findById(ticketId);
  if (!ticket) {
    return next(new AppError('Ticket not found', 404));
  }

  // Check authorization: admin or ticket owner
  const isAdmin = userRole === 'admin';
  const isOwner = ticket.userId && ticket.userId.toString() === userId;

  if (!isAdmin && !isOwner) {
    return next(new AppError('Not authorized to reply to this ticket', 403));
  }

  // Create reply object
  const reply = {
    userId: userId,
    userRole: userRole,
    message: message.trim(),
    createdAt: new Date(),
  };

  // Initialize replies array if it doesn't exist
  if (!ticket.replies) {
    ticket.replies = [];
  }

  ticket.replies.push(reply);

  // Update ticket status if needed
  if (!isAdmin && ticket.status === 'closed') {
    // If user replies to a closed ticket, reopen it
    ticket.status = 'in_progress';
  } else if (isAdmin && ticket.status === 'pending') {
    ticket.status = 'in_progress';
  }

  await ticket.save();

  // Send notification to the other party
  const Notification = require('../models/Notification');
  const { getIO } = require('../config/socket');

  const targetUserId = isAdmin ? ticket.userId : ticket.userId; // For now, notify user
  if (targetUserId) {
    const notification = await Notification.create({
      userId: targetUserId,
      title: `Support Ticket Update: ${ticket.subject}`,
      body: `New reply from ${isAdmin ? 'Admin' : 'You'} on ticket "${ticket.subject}"`,
      type: 'support',
      data: {
        ticketId: ticket._id,
        ticketSubject: ticket.subject,
        replyMessage: message,
        repliedBy: isAdmin ? 'admin' : 'user',
      },
      isRead: false,
    });

    // Emit socket event
    try {
      const io = getIO();
      io.to(`user:${targetUserId}`).emit('new_notification', {
        id: notification._id,
        title: notification.title,
        body: notification.body,
        type: 'support',
        createdAt: notification.createdAt,
      });
    } catch (socketError) {
      console.error('Socket emission failed:', socketError);
    }
  }

  res.status(200).json({
    success: true,
    message: 'Reply added successfully',
    data: {
      reply: reply,
      ticketStatus: ticket.status,
    },
  });
});

// @desc    Get ticket with all replies
// @route   GET /api/support/:ticketId/replies
// @access  Private
exports.getTicketReplies = catchAsync(async (req, res, next) => {
  const { ticketId } = req.params;
  const userId = req.user.id;
  const userRole = req.user.role;

  const ticket = await SupportTicket.findById(ticketId);
  if (!ticket) {
    return next(new AppError('Ticket not found', 404));
  }

  // Check authorization
  const isAdmin = userRole === 'admin';
  const isOwner = ticket.userId && ticket.userId.toString() === userId;

  if (!isAdmin && !isOwner) {
    return next(new AppError('Not authorized to view this ticket', 403));
  }

  // Populate user details for replies
  const User = require('../models/User');
  const repliesWithUserInfo = await Promise.all(
    (ticket.replies || []).map(async (reply) => {
      let userInfo = null;
      if (reply.userId) {
        userInfo = await User.findById(reply.userId).select('fullName role profileImage');
      }
      return {
        ...reply.toObject(),
        user: userInfo,
      };
    })
  );

  res.status(200).json({
    success: true,
    data: {
      ticket: {
        id: ticket._id,
        subject: ticket.subject,
        message: ticket.message,
        status: ticket.status,
        createdAt: ticket.createdAt,
      },
      replies: repliesWithUserInfo,
    },
  });
});