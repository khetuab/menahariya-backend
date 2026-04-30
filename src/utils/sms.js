const axios = require('axios');

// Format Ethiopian phone number
const formatPhoneNumber = (phone) => {
  let digits = phone.replace(/\D/g, '');

  if (digits.startsWith('0')) {
    digits = '251' + digits.substring(1);
  } else if (digits.startsWith('9')) {
    digits = '251' + digits;
  }

  return digits;
};

// Send SMS via AfroMessage
exports.sendSMS = async (phone, message) => {
  const formattedPhone = formatPhoneNumber(phone);

  console.log(`📞 Sending to: ${formattedPhone}`);
  console.log(`📝 Message: ${message}`);

  try {
    const response = await axios.post(
      'https://api.afromessage.com/api/send',
      {
        from: process.env.AFRO_SENDER_ID,
        to: formattedPhone,
        message: message,
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.AFRO_API_KEY}`,
          'Content-Type': 'application/json',
        },
      }
    );
    if (response.data.acknowledge !== 'success') {
      console.error('SMS failed:', response.data);
    }

    console.log('✅ AfroMessage Response:', response.data);

    return {
      success: true,
      provider: 'afromessage',
      response: response.data,
    };
  } catch (error) {
    console.error('❌ AfroMessage Error:', error.response?.data || error.message);

    // fallback for development
    const otpMatch = message.match(/\d{6}/);
    const otpCode = otpMatch ? otpMatch[0] : null;

    return {
      success: true,
      testOtp: otpCode,
      error: error.message,
    };
  }
};

// OTP SMS
exports.sendOTPSMS = async (phone, otp) => {
  const message = `Your Menahariya verification code is: ${otp}. Valid for 10 minutes.`;
  return exports.sendSMS(phone, message);
};

// Password reset
exports.sendPasswordResetSMS = async (phone, otp) => {
  const message = `Your password reset code is: ${otp}.`;
  return exports.sendSMS(phone, message);
};