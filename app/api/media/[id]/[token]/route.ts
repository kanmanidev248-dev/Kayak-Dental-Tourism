import { streamMedia } from '@/lib/server/media';
import { serverError, type Ctx } from '@/lib/server/http';

type Params = Ctx<{ id: string; token: string }>;

/** Files stored in the database (photos, reports, videos); supports Range requests for video seeking. */
export async function GET(req: Request, { params }: Params) {
  try {
    const { id, token } = await params;
    return await streamMedia(req, id, token);
  } catch (err) {
    return serverError('media', err, 'Something went wrong. Please try again.');
  }
}

export const HEAD = GET;
