// src/utils/testNotification.js
const { sendNotification } = require('./notifications');

async function testNotification() {
  try {
    // Replace with a valid user ID from your database
    const userId = 'your-test-user-id';
    
    const result = await sendNotification(userId, {
      title: 'Test Notification',
      body: 'This is a test notification from the system',
      type: 'system',
      data: { test: true, timestamp: new Date().toISOString() }
    });

    console.log('✅ Test notification sent:', result);
  } catch (error) {
    console.error('❌ Test notification failed:', error);
  }
}

// Uncomment to run test
// testNotification();