import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config({ path: './server/.env' });

async function dumpContentBlocks() {
  await mongoose.connect(process.env.MONGO_URI);

  console.log('=== MEDIA ASSETS ===');
  const media = await mongoose.connection.db.collection('mediaassets').find({}).toArray();
  console.log(JSON.stringify(media, null, 2));

  console.log('=== CONTENT BLOCKS (sample 3) ===');
  const blocks = await mongoose.connection.db.collection('contentblocks').find({}).limit(5).toArray();
  for (const b of blocks) {
    console.log('Identifier:', b.identifier, 'Keys:', Object.keys(b));
    console.log('Sample data:', JSON.stringify(b.data).slice(0, 300));
  }

  await mongoose.disconnect();
}
dumpContentBlocks().catch(console.error);
