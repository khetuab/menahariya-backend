// seedPlaces.js - Updated version (place in backend root or fix paths)
const mongoose = require('mongoose');
require('dotenv').config({ path: '../../.env' }); // Adjust path if needed

// Fix the model path - use absolute path or correct relative path
const Place = require('./Place'); // Since it's in the same directory

// Major Ethiopian cities and bus stations
const ethiopianPlaces = [
  // Addis Ababa (Capital) - Multiple stations
  { name: 'Addis Ababa', city: 'Addis Ababa', station: 'Megenagna Bus Station', popularity: 100 },
  { name: 'Addis Ababa', city: 'Addis Ababa', station: 'Autobuses Terra (Piassa)', popularity: 95 },
  { name: 'Addis Ababa', city: 'Addis Ababa', station: 'Kaliti Bus Station', popularity: 90 },
  
  // Oromia Region
  { name: 'Adama', city: 'Adama', station: 'Adama Bus Station', popularity: 85 },
  { name: 'Bishoftu', city: 'Bishoftu', station: 'Bishoftu Bus Station', popularity: 75 },
  { name: 'Jimma', city: 'Jimma', station: 'Jimma Bus Station', popularity: 80 },
  { name: 'Shashamane', city: 'Shashamane', station: 'Shashamane Bus Station', popularity: 70 },
  { name: 'Ambo', city: 'Ambo', station: 'Ambo Bus Station', popularity: 60 },
  { name: 'Nekemte', city: 'Nekemte', station: 'Nekemte Bus Station', popularity: 65 },
  { name: 'Bale', city: 'Bale', station: 'Bale Bus Station', popularity: 55 },
  { name: 'Arsi', city: 'Arsi', station: 'Arsi Bus Station', popularity: 50 },
  
  // Amhara Region
  { name: 'Bahir Dar', city: 'Bahir Dar', station: 'Bahir Dar Bus Station', popularity: 85 },
  { name: 'Gondar', city: 'Gondar', station: 'Gondar Bus Station', popularity: 80 },
  { name: 'Lalibela', city: 'Lalibela', station: 'Lalibela Bus Station', popularity: 75 },
  { name: 'Dessie', city: 'Dessie', station: 'Dessie Bus Station', popularity: 70 },
  { name: 'Debre Markos', city: 'Debre Markos', station: 'Debre Markos Bus Station', popularity: 60 },
  { name: 'Debre Tabor', city: 'Debre Tabor', station: 'Debre Tabor Bus Station', popularity: 55 },
  { name: 'Woldia', city: 'Woldia', station: 'Woldia Bus Station', popularity: 50 },
  
  // Tigray Region
  { name: 'Mekelle', city: 'Mekelle', station: 'Mekelle Bus Station', popularity: 85 },
  { name: 'Axum', city: 'Axum', station: 'Axum Bus Station', popularity: 75 },
  { name: 'Adwa', city: 'Adwa', station: 'Adwa Bus Station', popularity: 65 },
  { name: 'Shire', city: 'Shire', station: 'Shire Bus Station', popularity: 60 },
  
  // Southern Nations, Nationalities, and Peoples' Region (SNNPR)
  { name: 'Hawassa', city: 'Hawassa', station: 'Hawassa Bus Station', popularity: 85 },
  { name: 'Arba Minch', city: 'Arba Minch', station: 'Arba Minch Bus Station', popularity: 70 },
  { name: 'Sodo', city: 'Sodo', station: 'Sodo Bus Station', popularity: 65 },
  { name: 'Dilla', city: 'Dilla', station: 'Dilla Bus Station', popularity: 60 },
  { name: 'Wolaita Sodo', city: 'Wolaita Sodo', station: 'Wolaita Sodo Bus Station', popularity: 55 },
  
  // Somali Region
  { name: 'Jijiga', city: 'Jijiga', station: 'Jijiga Bus Station', popularity: 70 },
  { name: 'Dire Dawa', city: 'Dire Dawa', station: 'Dire Dawa Bus Station', popularity: 80 },
  { name: 'Harar', city: 'Harar', station: 'Harar Bus Station', popularity: 75 },
  
  // Afar Region
  { name: 'Semera', city: 'Semera', station: 'Semera Bus Station', popularity: 50 },
  { name: 'Awash', city: 'Awash', station: 'Awash Bus Station', popularity: 55 },
  
  // Benishangul-Gumuz Region
  { name: 'Assosa', city: 'Assosa', station: 'Assosa Bus Station', popularity: 50 },
  { name: 'Metekel', city: 'Metekel', station: 'Metekel Bus Station', popularity: 45 },
  
  // Gambela Region
  { name: 'Gambela', city: 'Gambela', station: 'Gambela Bus Station', popularity: 50 },
  
  // Harari Region
  { name: 'Harar', city: 'Harar', station: 'Harar Bus Station', popularity: 75 },
  
  // Popular towns
  { name: 'Debre Birhan', city: 'Debre Birhan', station: 'Debre Birhan Bus Station', popularity: 60 },
  { name: 'Debre Zeit', city: 'Debre Zeit', station: 'Debre Zeit Bus Station', popularity: 70 },
  { name: 'Butajira', city: 'Butajira', station: 'Butajira Bus Station', popularity: 55 },
  { name: 'Wolkite', city: 'Wolkite', station: 'Wolkite Bus Station', popularity: 50 },
  { name: 'Hosaina', city: 'Hosaina', station: 'Hosaina Bus Station', popularity: 50 },
  { name: 'Bonga', city: 'Bonga', station: 'Bonga Bus Station', popularity: 45 },
  { name: 'Mizan Teferi', city: 'Mizan Teferi', station: 'Mizan Teferi Bus Station', popularity: 45 },
  { name: 'Goba', city: 'Goba', station: 'Goba Bus Station', popularity: 50 },
  { name: 'Robe', city: 'Robe', station: 'Robe Bus Station', popularity: 50 },
  { name: 'Asella', city: 'Asella', station: 'Asella Bus Station', popularity: 60 },
  { name: 'Metu', city: 'Metu', station: 'Metu Bus Station', popularity: 50 },
  { name: 'Gimbi', city: 'Gimbi', station: 'Gimbi Bus Station', popularity: 45 },
  { name: 'Dembi Dolo', city: 'Dembi Dolo', station: 'Dembi Dolo Bus Station', popularity: 40 },
  { name: 'Bedele', city: 'Bedele', station: 'Bedele Bus Station', popularity: 45 },
  { name: 'Agaro', city: 'Agaro', station: 'Agaro Bus Station', popularity: 45 },
  { name: 'Bule Hora', city: 'Bule Hora', station: 'Bule Hora Bus Station', popularity: 45 },
  { name: 'Yabelo', city: 'Yabelo', station: 'Yabelo Bus Station', popularity: 40 },
  { name: 'Moyale', city: 'Moyale', station: 'Moyale Bus Station', popularity: 40 },
  { name: 'Negelle', city: 'Negelle', station: 'Negelle Bus Station', popularity: 40 },
  { name: 'Gode', city: 'Gode', station: 'Gode Bus Station', popularity: 45 },
  { name: 'Kebri Dahar', city: 'Kebri Dahar', station: 'Kebri Dahar Bus Station', popularity: 45 },
];

async function seedPlaces() {
  try {
    // Connect to MongoDB - use your actual connection string
    const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/menahariya';
    
    console.log('🔄 Connecting to MongoDB...');
    console.log(`📡 URI: ${MONGODB_URI.replace(/\/\/(.*):(.*)@/, '//***:***@')}`); // Hide credentials
    
    await mongoose.connect(MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Clear existing places
    const deleted = await Place.deleteMany({});
    console.log(`🗑️ Cleared ${deleted.deletedCount} existing places`);

    // Insert new places
    const result = await Place.insertMany(ethiopianPlaces);
    console.log(`✅ Inserted ${result.length} places`);

    // Create text index for search
    await Place.collection.createIndex({ name: "text" });
    console.log('✅ Created text index on name field');

    console.log('\n📋 Sample places:');
    const sample = await Place.find().limit(5);
    sample.forEach(place => {
      console.log(`   - ${place.name} (${place.city}) - ${place.station}`);
    });

    console.log('\n🎉 Seeding completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding places:', error);
    console.error(error.stack);
    process.exit(1);
  }
}

// Run the seed function
seedPlaces();