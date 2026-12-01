import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config({ path: './server/.env' });

async function dumpMatchingBlocks() {
  await mongoose.connect(process.env.MONGO_URI);
  const blocks = await mongoose.connection.db.collection('contentblocks').find({}).toArray();
  for (const b of blocks) {
    const s = JSON.stringify(b);
    if (s.includes('cloudinary')) {
      console.log('Key:', b.key, 'Matches cloudinary!');
      console.log(s);
    }
  }
  await mongoose.disconnect();
}
dumpMatchingBlocks().catch(console.error);
