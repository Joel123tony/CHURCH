require('dotenv').config({ path: './server/.env' });
const mongoose = require('mongoose');

async function clean() {
  await mongoose.connect(process.env.MONGO_URI);
  const res = await mongoose.connection.collection('celebrations').deleteMany({
    name: { $in: ['Bro. Test Member', 'Bro. Test Member Updated', 'Mr. & Mrs. Test Couple', 'Sis. Tomorrow Member'] }
  });
  console.log('Cleaned up test records:', res.deletedCount);
  await mongoose.disconnect();
}
clean().catch(console.error);
