import { serveUpload } from '@/lib/server/serveUpload';

/** Same files under /api/uploads (older links). */
export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return serveUpload(req, (await params).path);
}

export const HEAD = GET;
