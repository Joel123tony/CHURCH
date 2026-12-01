import cloudinary from '../config/cloudinary.js';

async function listCloudinary() {
  try {
    for (const rType of ['image', 'video', 'raw']) {
      console.log(`\n=== Cloudinary ${rType.toUpperCase()} Resources ===`);
      let nextCursor = null;
      let total = 0;
      do {
        const res = await cloudinary.api.resources({
          resource_type: rType,
          type: 'upload',
          max_results: 100,
          next_cursor: nextCursor,
        });
        total += res.resources.length;
        console.log(`Found ${res.resources.length} ${rType}s (total so far: ${total})`);
        res.resources.forEach(r => {
          console.log(`  [${r.format || 'no-format'}] ${r.public_id} (${r.bytes} bytes) -> ${r.secure_url}`);
        });
        nextCursor = res.next_cursor;
      } while (nextCursor);
    }
  } catch (err) {
    console.error('Cloudinary API error:', err);
  }
}

listCloudinary();
