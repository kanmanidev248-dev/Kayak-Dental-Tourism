import bcrypt from 'bcryptjs';
import { prisma } from './db';
import { importDiskDataToDb, migrateBookingTypes } from './importToDb';
import { addClinicVideosOnce } from './clinicVideos';

/**
 * Create the admin user from ADMIN_EMAIL / ADMIN_PASSWORD (never a hardcoded default),
 * and keep its password in sync with the environment: .env is the only place the admin
 * password is managed, so changing ADMIN_PASSWORD and restarting the app takes effect.
 */
export const seedAdmin = async () => {
  const adminEmail = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const adminPassword = process.env.ADMIN_PASSWORD || '';
  if (!adminEmail || !adminPassword) {
    console.log('ℹ️  ADMIN_EMAIL / ADMIN_PASSWORD not set — skipping admin seed.');
    return;
  }
  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existing) {
    await prisma.user.create({
      data: {
        name: process.env.ADMIN_NAME || 'Admin',
        email: adminEmail,
        password: await bcrypt.hash(adminPassword, 12),
        role: 'admin',
      },
    });
    console.log(`👤 Admin user seeded: ${adminEmail}`);
    return;
  }
  const matches = /^\$2[aby]\$\d{2}\$/.test(existing.password)
    ? await bcrypt.compare(adminPassword, existing.password)
    : existing.password === adminPassword;
  if (!matches) {
    await prisma.user.update({
      where: { id: existing.id },
      data: { password: await bcrypt.hash(adminPassword, 12), role: 'admin' },
    });
    console.log(`🔑 Admin password updated from ADMIN_PASSWORD: ${adminEmail}`);
  }
};

/**
 * Runs once when the app first connects to the database: ensures the admin user
 * exists and copies JSON-file data into any EMPTY tables (no duplicates).
 * Videos are not processed here (slow) — use `npm run seed` for that.
 */
export const seedInitialData = async () => {
  try {
    await seedAdmin();
    const summary = await importDiskDataToDb({ withMedia: false });
    const imported = Object.entries(summary).filter(([, v]) => !v.includes('skipped'));
    if (imported.length) console.log('📦 Imported JSON data into the database:', Object.fromEntries(imported));
    const migrated = await migrateBookingTypes();
    if (migrated) console.log(`🔀 Marked ${migrated} existing booking(s) as online consultations`);
    const videos = await addClinicVideosOnce();
    if (videos) console.log(`🎬 Added the clinic's ${videos} patient video(s) to Patient Feedback`);
  } catch (error) {
    console.error('❌ Error seeding initial data:', error);
  }
};
