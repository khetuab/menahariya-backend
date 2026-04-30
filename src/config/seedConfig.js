const config = {
  development: {
    paymentMethods: true,
    cargoTypes: true,
    amenities: true,
    sampleUsers: true,
    sampleTrips: true
  },
  test: {
    paymentMethods: true,
    cargoTypes: true,
    amenities: true,
    sampleUsers: true,
    sampleTrips: true
  },
  production: {
    paymentMethods: true,
    cargoTypes: true,
    amenities: true,
    sampleUsers: false,  // Don't seed test users in production
    sampleTrips: false    // Don't seed test trips in production
  }
};

module.exports = config[process.env.NODE_ENV || 'development'];