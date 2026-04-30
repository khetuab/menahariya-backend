// src/controllers/ticketController.js

const Ticket = require('../models/Ticket');
const Booking = require('../models/Booking');
const Trip = require('../models/Trip');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

// @desc    Get user's tickets
// @route   GET /api/tickets/my-tickets
// @access  Private
exports.getMyTickets = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  console.log(`🔍 Fetching tickets for user: ${req.user.id}`);

  // Find tickets for the logged-in user
  const tickets = await Ticket.find({ passengerId: req.user.id })
    .populate({
      path: 'tripId',
      populate: [
        { path: 'routeId' },
        { path: 'vehicleId' }
      ]
    })
    .populate('bookingId')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();

  const total = await Ticket.countDocuments({ passengerId: req.user.id });

  console.log(`✅ Found ${tickets.length} tickets for user`);

  // Format tickets for response
  const formattedTickets = tickets.map(ticket => ({
    id: ticket._id,
    ticketNumber: ticket._id.toString().slice(-8).toUpperCase(),
    bookingId: ticket.bookingId?._id,
    passengerId: ticket.passengerId,
    passengerName: ticket.passengerName,
    passengerPhone: ticket.passengerPhone,
    passengerEmail: ticket.passengerEmail,
    seatNumber: ticket.seatNumber,
    price: ticket.price,
    insuranceFee: ticket.insuranceFee,
    serviceFee: ticket.serviceFee,
    totalAmount: ticket.totalAmount,
    paymentStatus: ticket.paymentStatus,
    status: ticket.ticketStatus, // Map ticketStatus to status for frontend
    ticketStatus: ticket.ticketStatus,
    qrCode: ticket.qrCode,
    origin: ticket.origin || ticket.tripId?.routeId?.origin || ticket.tripId?.origin,
    destination: ticket.destination || ticket.tripId?.routeId?.destination || ticket.tripId?.destination,
    departureTime: ticket.departureTime || ticket.tripId?.departureTime,
    arrivalTime: ticket.tripId?.arrivalTime,
    busType: ticket.busType || ticket.tripId?.vehicleId?.type,
    issuedAt: ticket.issuedAt,
    validatedAt: ticket.validatedAt,
    hasCargo: ticket.hasCargo,
    cargoId: ticket.cargoId,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt
  }));

  res.status(200).json({
    success: true,
    data: formattedTickets,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit)
    }
  });
});

// @desc    Get single ticket by ID
// @route   GET /api/tickets/:id
// @access  Private
exports.getTicketById = catchAsync(async (req, res, next) => {
  const ticket = await Ticket.findById(req.params.id)
    .populate({
      path: 'tripId',
      populate: [
        { path: 'routeId' },
        { path: 'vehicleId' }
      ]
    })
    .populate('bookingId')
    .lean();

  if (!ticket) {
    return next(new AppError('Ticket not found', 404));
  }

  // Check if user owns this ticket
  if (ticket.passengerId.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(new AppError('Not authorized to view this ticket', 403));
  }

  const formattedTicket = {
    id: ticket._id,
    ticketNumber: ticket._id.toString().slice(-8).toUpperCase(),
    bookingId: ticket.bookingId?._id,
    passengerId: ticket.passengerId,
    passengerName: ticket.passengerName,
    passengerPhone: ticket.passengerPhone,
    passengerEmail: ticket.passengerEmail,
    seatNumber: ticket.seatNumber,
    price: ticket.price,
    insuranceFee: ticket.insuranceFee,
    serviceFee: ticket.serviceFee,
    totalAmount: ticket.totalAmount,
    paymentStatus: ticket.paymentStatus,
    status: ticket.ticketStatus,
    ticketStatus: ticket.ticketStatus,
    qrCode: ticket.qrCode,
    origin: ticket.origin || ticket.tripId?.routeId?.origin || ticket.tripId?.origin,
    destination: ticket.destination || ticket.tripId?.routeId?.destination || ticket.tripId?.destination,
    departureTime: ticket.departureTime || ticket.tripId?.departureTime,
    arrivalTime: ticket.tripId?.arrivalTime,
    busType: ticket.busType || ticket.tripId?.vehicleId?.type,
    issuedAt: ticket.issuedAt,
    validatedAt: ticket.validatedAt,
    validatedBy: ticket.validatedBy,
    hasCargo: ticket.hasCargo,
    cargoId: ticket.cargoId,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt
  };

  res.status(200).json({
    success: true,
    data: formattedTicket
  });
});

// @desc    Get ticket by QR code (for validation)
// @route   GET /api/tickets/validate/:qrCode
// @access  Private (Driver/Admin)
exports.validateTicket = catchAsync(async (req, res, next) => {
  const { qrCode } = req.params;

  const ticket = await Ticket.findOne({ qrCode })
    .populate({
      path: 'tripId',
      populate: [
        { path: 'routeId' },
        { path: 'vehicleId' }
      ]
    })
    .lean();

  if (!ticket) {
    return next(new AppError('Invalid ticket', 404));
  }

  // Check if ticket is valid
  if (ticket.ticketStatus === 'used') {
    return next(new AppError('Ticket already used', 400));
  }

  if (ticket.ticketStatus === 'cancelled') {
    return next(new AppError('Ticket cancelled', 400));
  }

  if (ticket.paymentStatus !== 'paid') {
    return next(new AppError('Ticket not paid', 400));
  }

  const departureTime = ticket.departureTime || ticket.tripId?.departureTime;
  if (departureTime && new Date(departureTime) < new Date()) {
    return next(new AppError('Trip already departed', 400));
  }

  res.status(200).json({
    success: true,
    data: {
      id: ticket._id,
      ticketNumber: ticket._id.toString().slice(-8).toUpperCase(),
      passengerName: ticket.passengerName,
      seatNumber: ticket.seatNumber,
      origin: ticket.origin || ticket.tripId?.routeId?.origin || ticket.tripId?.origin,
      destination: ticket.destination || ticket.tripId?.routeId?.destination || ticket.tripId?.destination,
      departureTime: ticket.departureTime || ticket.tripId?.departureTime,
      status: ticket.ticketStatus
    }
  });
});

// @desc    Mark ticket as used (after boarding)
// @route   PATCH /api/tickets/:id/use
// @access  Private (Driver/Admin)
exports.useTicket = catchAsync(async (req, res, next) => {
  const ticket = await Ticket.findById(req.params.id);

  if (!ticket) {
    return next(new AppError('Ticket not found', 404));
  }

  if (ticket.ticketStatus === 'used') {
    return next(new AppError('Ticket already used', 400));
  }

  if (ticket.ticketStatus === 'cancelled') {
    return next(new AppError('Ticket cancelled', 400));
  }

  if (ticket.paymentStatus !== 'paid') {
    return next(new AppError('Ticket not paid', 400));
  }

  ticket.ticketStatus = 'used';
  ticket.validatedAt = new Date();
  ticket.validatedBy = req.user.id;
  await ticket.save();

  res.status(200).json({
    success: true,
    message: 'Ticket marked as used'
  });
});

// src/controllers/ticketController.js

// src/controllers/ticketController.js - Updated downloadTicket method

const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');


exports.downloadTicket = catchAsync(async (req, res, next) => {

  const ticket = await Ticket.findById(req.params.id)
    .populate({
      path: "tripId",
      populate: [{ path: "routeId" }, { path: "vehicleId" }],
    })
    .populate("bookingId")
    .lean();

  if (!ticket) {
    return next(new AppError("Ticket not found", 404));
  }

  if (ticket.passengerId.toString() !== req.user.id && req.user.role !== "admin") {
    return next(new AppError("Not authorized", 403));
  }

  const qrCode = await QRCode.toDataURL(ticket.qrCode || ticket._id.toString());

  const doc = new PDFDocument({
    size: "A4",
    margin: 50,
  });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename=ticket-${ticket._id}.pdf`);

  doc.pipe(res);

  const primary = "#1B5E20";
  const gray = "#666";

  const route =
    ticket.tripId?.routeId ||
    { origin: ticket.origin, destination: ticket.destination };

  const departure = new Date(ticket.tripId?.departureTime || ticket.departureTime);

  const origin = route.origin;
  const destination = route.destination;

  const ticketNumber = ticket._id.toString().slice(-8).toUpperCase();

  const date = departure.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  const time = departure.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
  });

  // HEADER
  doc
    .fontSize(26)
    .fillColor(primary)
    .font("Helvetica-Bold")
    .text("MENAHARIYA TRANSPORT", { align: "center" });

  doc.moveDown(0.3);

  doc
    .fontSize(14)
    .fillColor(gray)
    .font("Helvetica")
    .text("Electronic Bus Ticket", { align: "center" });

  doc.moveDown(2);

  // ROUTE
  doc
    .fontSize(20)
    .fillColor(primary)
    .font("Helvetica-Bold")
    .text(`${origin}  →  ${destination}`, {
      align: "center",
    });

  doc.moveDown(2);

  // TICKET INFO BOX
  doc.rect(50, doc.y, 500, 90).stroke();

  let startY = doc.y + 15;

  doc.fontSize(12).font("Helvetica");

  doc.text(`Ticket No:`, 70, startY);
  doc.text(ticketNumber, 200, startY);

  doc.text(`Passenger:`, 70, startY + 20);
  doc.text(ticket.passengerName, 200, startY + 20);

  doc.text(`Phone:`, 70, startY + 40);
  doc.text(ticket.passengerPhone, 200, startY + 40);

  doc.text(`Seat:`, 350, startY);
  doc.text(ticket.seatNumber, 420, startY);

  doc.text(`Bus Type:`, 350, startY + 20);
  doc.text(ticket.tripId?.vehicleId?.type || "Standard", 420, startY + 20);

  doc.text(`Departure:`, 350, startY + 40);
  doc.text(`${date}  ${time}`, 420, startY + 40);

  doc.moveDown(6);

  // PAYMENT
  doc.font("Helvetica-Bold").fontSize(14).text("Payment Summary");

  doc.moveDown(0.5);

  doc.font("Helvetica").fontSize(12);

  doc.text(`Ticket Price: ETB ${ticket.price.toFixed(2)}`);
  if (ticket.serviceFee) doc.text(`Service Fee: ETB ${ticket.serviceFee.toFixed(2)}`);
  if (ticket.insuranceFee) doc.text(`Insurance: ETB ${ticket.insuranceFee.toFixed(2)}`);

  doc.font("Helvetica-Bold");

  doc.text(`Total Paid: ETB ${ticket.totalAmount.toFixed(2)}`);

  doc.moveDown(2);

  // QR CODE
  const qrImage = qrCode.replace(/^data:image\/png;base64,/, "");

  doc.image(Buffer.from(qrImage, "base64"), 230, doc.y, {
    width: 120,
  });

  doc.moveDown(8);

  doc
    .fontSize(10)
    .fillColor(gray)
    .text("Scan QR code at boarding gate for validation", {
      align: "center",
    });

  doc.moveDown(3);

  // FOOTER
  doc
    .fontSize(10)
    .fillColor(primary)
    .text("Thank you for choosing Menahariya Transport", {
      align: "center",
    });

  doc
    .fontSize(9)
    .fillColor(gray)
    .text("Safe • Reliable • Comfortable Travel", {
      align: "center",
    });

  doc.end();
});

// backend/src/controllers/ticketController.js

exports.validateTicket = catchAsync(async (req, res, next) => {
  const { ticketCode, tripId } = req.body;

  console.log('🔍 Validating ticket:', { ticketCode, tripId });

  if (!ticketCode) {
    return res.status(200).json({
      success: true,
      data: {
        valid: false,
        message: 'Ticket code is required'
      }
    });
  }

  // Try multiple ways to find the ticket
  let ticket = null;

  // 1. Try by QR code (most common)
  ticket = await Ticket.findOne({ qrCode: ticketCode });
  
  // 2. If not found, try by ID (if it's a valid ObjectId)
  if (!ticket && ticketCode.length == 24) {
    try {
      ticket = await Ticket.findById(ticketCode);
    } catch (e) {
      console.log('Not a valid ObjectId, skipping ID search');
    }
  }
  
  // 3. Try by ticket number
  if (!ticket) {
    ticket = await Ticket.findOne({ ticketNumber: ticketCode });
  }

  if (!ticket) {
    return res.status(200).json({
      success: true,
      data: {
        valid: false,
        message: 'Invalid ticket code'
      }
    });
  }

  // Populate trip details
  await ticket.populate('tripId');

  // Check if ticket belongs to this trip
  if (tripId && ticket.tripId && ticket.tripId._id.toString() !== tripId) {
    return res.status(200).json({
      success: true,
      data: {
        valid: false,
        message: 'Ticket is for a different trip'
      }
    });
  }

  // Check ticket status
  if (ticket.ticketStatus === 'used') {
    return res.status(200).json({
      success: true,
      data: {
        valid: false,
        message: 'Ticket already used'
      }
    });
  }

  if (ticket.ticketStatus === 'cancelled') {
    return res.status(200).json({
      success: true,
      data: {
        valid: false,
        message: 'Ticket has been cancelled'
      }
    });
  }

  if (ticket.paymentStatus !== 'paid') {
    return res.status(200).json({
      success: true,
      data: {
        valid: false,
        message: 'Payment not completed for this ticket'
      }
    });
  }

  // Return valid ticket info
  res.status(200).json({
    success: true,
    data: {
      valid: true,
      message: 'Valid ticket',
      passenger: {
        id: ticket._id,
        name: ticket.passengerName,
        phone: ticket.passengerPhone,
        email: ticket.passengerEmail,
        seatNumber: ticket.seatNumber,
        ticketNumber: ticket._id
      },
      trip: {
        id: ticket.tripId?._id,
        origin: ticket.origin,
        destination: ticket.destination,
        departureTime: ticket.departureTime
      }
    }
  });
});

// @desc    Cancel ticket
// @route   PATCH /api/tickets/:id/cancel
// @access  Private
exports.cancelTicket = catchAsync(async (req, res, next) => {
  const ticket = await Ticket.findById(req.params.id);
  const Trip = require('../models/Trip');

  if (!ticket) {
    return next(new AppError('Ticket not found', 404));
  }

  // Check if user owns this ticket
  if (ticket.passengerId.toString() !== req.user.id && req.user.role !== 'admin') {
    return next(new AppError('Not authorized to cancel this ticket', 403));
  }

  // Check if ticket can be cancelled
  if (ticket.ticketStatus === 'used') {
    return next(new AppError('Cannot cancel used ticket', 400));
  }

  if (ticket.ticketStatus === 'cancelled') {
    return next(new AppError('Ticket already cancelled', 400));
  }

  // Check if departure time is more than 2 hours away
  const trip = await Trip.findById(ticket.tripId);
  if (trip && trip.departureTime) {
    const hoursUntilDeparture = (new Date(trip.departureTime) - new Date()) / (1000 * 60 * 60);
    if (hoursUntilDeparture < 2) {
      return next(new AppError('Cannot cancel ticket less than 2 hours before departure', 400));
    }
  }

  ticket.ticketStatus = 'cancelled';
  await ticket.save();

  // TODO: Process refund if applicable

  res.status(200).json({
    success: true,
    message: 'Ticket cancelled successfully'
  });
});