import { requireAdmin } from '@/lib/server/auth';
import { json } from '@/lib/server/http';
import { checkEmailHealth, recentEmails } from '@/lib/server/email';

/**
 * GET /api/email  (admin)
 * Is website email working? Settings summary (never the password), a login check against the
 * mail server (cached 10 min; ?check=1 forces a fresh one) and the most recent send results.
 */
export async function GET(req: Request) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const force = new URL(req.url).searchParams.get('check') === '1';
  const health = await checkEmailHealth(force);
  return json({ success: true, data: { ...health, recent: recentEmails() } });
}
