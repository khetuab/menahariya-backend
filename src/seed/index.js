const mongoose = require('mongoose');
const seedPaymentMethods = require('./paymentMethods.seed');
const seedCargoTypes = require('./cargoTypes.seed');
const seedAmenities = require('./amenities.seed');

const seedDatabase = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/menahariya', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    
    console.log('📦 Connected to MongoDB');
    
    // Run all seeders
    await seedPaymentMethods();
    await seedCargoTypes();
    await seedAmenities();
    
    console.log('🎉 All static data seeded successfully!');
    
    // Close connection
    await mongoose.connection.close();
    console.log('🔒 Database connection closed');
    
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    process.exit(1);
  }
};

// Run if called directly
if (require.main === module) {
  seedDatabase();
}

module.exports = seedDatabase;