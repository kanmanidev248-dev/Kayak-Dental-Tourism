/**
 * `npm run seed` — full import into the database, INCLUDING videos:
 *  - all JSON data in data/ (doctors, services, FAQs, testimonials, appointments, feedback)
 *  - booking photo attachments → media table
 *  - patient review videos (downloaded, compressed) → media table
 *  - website testimonial videos (public/assets) compressed → media table
 * Re-running is safe: existing data is never duplicated.
 */
import path from 'node:path';
import { loadEnvConfig } from '@next/env';

// Same .env files and precedence as the Next.js app.
loadEnvConfig(process.cwd());

const main = async () => {
  const { prisma, setDbConnected } = await import('../lib/server/db');
  const { seedAdmin } = await import('../lib/server/seed');
  const { importDiskDataToDb, importSiteVideos, migrateFeedbackVideos } = await import('../lib/server/importToDb');
  const { findFfmpeg } = await import('../lib/server/media');

  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
    setDbConnected(true);
    console.log('✅ Connected to the database\n');

    await seedAdmin();
    const summary = await importDiskDataToDb({ withMedia: true });
    console.log('\nData import:');
    for (const [k, v] of Object.entries(summary)) console.log(`  ${k.padEnd(13)} ${v}`);

    if (await findFfmpeg()) {
      const fb = await migrateFeedbackVideos();
      console.log(`\nPatient review videos: ${fb.moved} compressed & stored in DB, ${fb.missing} no longer exist (links cleared)`);
      const videos = await importSiteVideos(path.join(process.cwd(), 'public/assets'));
      if (videos.length) {
        console.log('\nWebsite videos:');
        videos.forEach((v) => console.log(`  ${v}`));
      }
    } else {
      console.log(
        '\n⏭️  Videos skipped: FFmpeg is not installed, and videos must be compressed before going into the database.\n' +
          '   Install it (e.g. `npm install ffmpeg-static`, or `winget install Gyan.FFmpeg`), then run `npm run seed` again.\n' +
          '   Re-running is safe: existing data is never duplicated.'
      );
    }

    const media = await prisma.media.aggregate({ _count: true, _sum: { size: true, originalSize: true } });
    const mb = (n: number | null) => ((n || 0) / 1048576).toFixed(1);
    console.log(`\nMedia table: ${media._count} files, ${mb(media._sum.size)}MB stored (originals ${mb(media._sum.originalSize)}MB)`);
  } catch (err) {
    console.error('❌ Seed failed:', err);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

main();
