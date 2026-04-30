const nodemailer = require('nodemailer');

// Create transporter
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: process.env.EMAIL_PORT,
  secure: process.env.EMAIL_PORT === '465', // true for 465, false for other ports
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// Send email
exports.sendEmail = async (options) => {
  const mailOptions = {
    from: `"Menahariya Smart" <${process.env.EMAIL_USER}>`,
    to: options.email,
    subject: options.subject,
    text: options.message,
    html: options.html
  };

  await transporter.sendMail(mailOptions);
};

// Send OTP email
exports.sendOTPEmail = async (email, otp) => {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #1A5F3E;">Menahariya Smart - Verification Code</h2>
      <p>Your verification code is:</p>
      <h1 style="color: #DA121A; font-size: 32px; letter-spacing: 5px;">${otp}</h1>
      <p>This code will expire in 10 minutes.</p>
      <p>If you didn't request this, please ignore this email.</p>
      <hr>
      <p style="color: #666; font-size: 12px;">© 2025 Menahariya Smart. All rights reserved.</p>
    </div>
  `;

  await exports.sendEmail({
    email,
    subject: 'Menahariya Smart - Verification Code',
    message: `Your verification code is: ${otp}`,
    html
  });
};

// Send booking confirmation email
exports.sendBookingConfirmation = async (email, booking, tickets) => {
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #1A5F3E;">Booking Confirmed!</h2>
      <p>Your booking has been confirmed. Here are your details:</p>
      
      <div style="background-color: #f5f5f5; padding: 20px; border-radius: 10px;">
        <p><strong>Booking ID:</strong> ${booking._id}</p>
        <p><strong>Route:</strong> ${booking.origin} → ${booking.destination}</p>
        <p><strong>Date:</strong> ${new Date(booking.departureTime).toLocaleString()}</p>
        <p><strong>Seats:</strong> ${booking.seatNumbers.join(', ')}</p>
        <p><strong>Total Amount:</strong> ETB ${booking.totalAmount}</p>
      </div>
      
      <p>You can view your tickets in the app.</p>
      <p>Thank you for choosing Menahariya Smart!</p>
    </div>
  `;

  await exports.sendEmail({
    email,
    subject: 'Menahariya Smart - Booking Confirmed',
    message: 'Your booking has been confirmed.',
    html
  });
};