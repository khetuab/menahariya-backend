// scripts/test-db.js
require('dotenv').config({ path: '../.env' });
const mongoose = require('mongoose');

const testSchema = new mongoose.Schema({
  name: String,
  createdAt: { type: Date, default: Date.now }
});

const Test = mongoose.model('Test', testSchema);

async function testDB() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');
    
    // Create a test document
    const test = await Test.create({ name: 'Test Connection' });
    console.log('✅ Created test document:', test);
    
    // Read it back
    const found = await Test.findById(test._id);
    console.log('✅ Found test document:', found);
    
    // Clean up
    await Test.deleteOne({ _id: test._id });
    console.log('✅ Cleaned up test document');
    
    await mongoose.disconnect();
    console.log('✅ Disconnected from MongoDB');
    
  } catch (error) {
    console.error('❌ Error:', error);
  }
}

testDB();