import { serveUpload } from '@/lib/server/serveUpload';

/** Files saved on disk while the database was offline. */
export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return serveUpload(req, (await params).path);
}

export const HEAD = GET;
