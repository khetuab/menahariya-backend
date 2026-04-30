const PaymentMethod = require('../models/PaymentMethod');

const paymentMethods = [
  {
    name: "Telebirr",
    code: "telebirr",
    icon: "telebirr_logo.png",
    minAmount: 10,
    maxAmount: 50000,
    isActive: true,
    config: {
      provider: "Ethio Telecom",
      processingTime: "Instant"
    }
  },
  {
    name: "CBE Birr",
    code: "cbe_birr",
    icon: "cbe_birr_logo.png",
    minAmount: 10,
    maxAmount: 100000,
    isActive: true,
    config: {
      provider: "Commercial Bank of Ethiopia",
      processingTime: "Instant"
    }
  },
  {
    name: "Credit/Debit Card",
    code: "card",
    icon: "card_logo.png",
    minAmount: 50,
    maxAmount: 50000,
    isActive: true,
    config: {
      providers: ["Visa", "Mastercard", "Amex"],
      processingTime: "Instant"
    }
  },
  {
    name: "Cash",
    code: "cash",
    icon: "cash_logo.png",
    minAmount: 50,
    maxAmount: 10000,
    isActive: true,
    config: {
      paymentLocation: "Terminal",
      processingTime: "At departure"
    }
  },
  {
    name: "Wallet",
    code: "wallet",
    icon: "wallet_logo.png",
    minAmount: 10,
    maxAmount: 50000,
    isActive: true,
    config: {
      provider: "Menahariya Wallet",
      processingTime: "Instant"
    }
  }
];

const seedPaymentMethods = async () => {
  try {
    // Clear existing data
    await PaymentMethod.deleteMany({});
    
    // Insert new data
    await PaymentMethod.insertMany(paymentMethods);
    
    console.log('✅ Payment methods seeded successfully');
  } catch (error) {
    console.error('❌ Error seeding payment methods:', error);
  }
};

module.exports = seedPaymentMethods;