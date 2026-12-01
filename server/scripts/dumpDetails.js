import dotenv from 'dotenv';
import mongoose from 'mongoose';

dotenv.config({ path: './server/.env' });

async function dumpDetails() {
  await mongoose.connect(process.env.MONGO_URI);

  console.log('=== BOOKS ===');
  const books = await mongoose.connection.db.collection('books').find({}).toArray();
  console.log(JSON.stringify(books, null, 2));

  console.log('=== PASTORS WITH CLOUDINARY ===');
  const pastors = await mongoose.connection.db.collection('pastors').find({
    $or: [
      { 'image.url': { $regex: 'cloudinary', $options: 'i' } },
      { photo: { $regex: 'cloudinary', $options: 'i' } }
    ]
  }).toArray();
  console.log(JSON.stringify(pastors, null, 2));

  console.log('=== GALLERIES ===');
  const galleries = await mongoose.connection.db.collection('galleries').find({}).toArray();
  console.log(JSON.stringify(galleries, null, 2));

  console.log('=== MEDIA ASSETS ===');
  const mediaassets = await mongoose.connection.db.collection('mediaassets').find({}).toArray();
  console.log(JSON.stringify(mediaassets, null, 2));

  console.log('=== SAMPLE SONG LYRICS (first 3) ===');
  const sampleLyrics = await mongoose.connection.db.collection('songlyrics').find({
    originalFileUrl: { $regex: 'cloudinary', $options: 'i' }
  }).limit(3).toArray();
  console.log(JSON.stringify(sampleLyrics, null, 2));

  console.log('=== CONTENTBLOCKS / SECTIONS check ===');
  const blocks = await mongoose.connection.db.collection('contentblocks').find({
    $where: function() {
      return JSON.stringify(this).includes('cloudinary');
    }
  }).toArray();
  console.log('Contentblocks matching cloudinary:', blocks.length);

  await mongoose.disconnect();
}
dumpDetails().catch(console.error);
