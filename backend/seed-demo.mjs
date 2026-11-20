import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

async function seed() {
  await mongoose.connect('mongodb://127.0.0.1:27017/justiq_dev');
  const users = mongoose.connection.db.collection('users');
  const hash = await bcrypt.hash('DistrictChamber123!', 10);

  const existing = await users.findOne({ email: 'sharma.legal@delhibar.in' });
  if (!existing) {
    await users.insertOne({
      fullName: 'Adv. Rajesh Sharma',
      email: 'sharma.legal@delhibar.in',
      passwordHash: hash,
      role: 'Lawyer',
      accountStatus: 'Active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    console.log('✓ Successfully seeded demo advocate: sharma.legal@delhibar.in');
  } else {
    await users.updateOne(
      { email: 'sharma.legal@delhibar.in' },
      { $set: { passwordHash: hash, accountStatus: 'Active' } }
    );
    console.log('✓ Updated password for demo advocate: sharma.legal@delhibar.in');
  }
  await mongoose.disconnect();
}

seed().catch(console.error);
