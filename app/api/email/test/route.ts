import { requireAdmin } from '@/lib/server/auth';
import { json } from '@/lib/server/http';
import { sendTestEmail } from '@/lib/server/email';

/** POST /api/email/test  (admin): send a test email to the clinic inbox (CLINIC_EMAIL). */
export async function POST(req: Request) {
  const user = await requireAdmin(req);
  if (user instanceof Response) return user;
  const email = await sendTestEmail();
  return json(
    { success: email.sent, email, message: email.sent ? `Test email sent to ${email.to}` : email.error },
    email.sent ? 200 : 502
  );
}
