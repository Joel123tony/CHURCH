import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';

dotenv.config({ path: './server/.env' });

async function checkDb() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log('Connected to MongoDB');
  
  const collections = await mongoose.connection.db.listCollections().toArray();
  console.log('Collections:', collections.map(c => c.name));

  for (const coll of collections) {
    const c = mongoose.connection.db.collection(coll.name);
    const countWithCloudinary = await c.countDocuments({
      $or: [
        { url: { $regex: 'cloudinary', $options: 'i' } },
        { originalUrl: { $regex: 'cloudinary', $options: 'i' } },
        { pdfUrl: { $regex: 'cloudinary', $options: 'i' } },
        { coverImageUrl: { $regex: 'cloudinary', $options: 'i' } },
        { 'image.url': { $regex: 'cloudinary', $options: 'i' } },
        { originalFileUrl: { $regex: 'cloudinary', $options: 'i' } },
        { mediaUrl: { $regex: 'cloudinary', $options: 'i' } },
        { photo: { $regex: 'cloudinary', $options: 'i' } },
      ]
    });
    const totalCount = await c.countDocuments();
    console.log(`${coll.name}: ${countWithCloudinary} with Cloudinary / ${totalCount} total`);
  }

  await mongoose.disconnect();
}
checkDb().catch(console.error);
