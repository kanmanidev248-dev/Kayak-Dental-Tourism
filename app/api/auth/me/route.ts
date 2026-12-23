import { ENV_ADMIN_ID, getEnvAdmin, requireAuth } from '@/lib/server/auth';
import { dbReady, prisma } from '@/lib/server/db';
import { json } from '@/lib/server/http';

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  try {
    if (auth.id === ENV_ADMIN_ID) {
      const admin = getEnvAdmin();
      return json({
        success: true,
        user: { id: ENV_ADMIN_ID, _id: ENV_ADMIN_ID, name: admin?.name || 'Admin', email: admin?.email || '', role: 'admin' },
      });
    }

    const id = parseInt(auth.id, 10);
    if (!id || !(await dbReady())) return json({ success: false, message: 'Please log in to continue.' }, 401);

    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, name: true, email: true, phone: true, role: true, createdAt: true },
    });
    if (!user) return json({ success: false, message: 'Your account could not be found. Please log in again.' }, 404);
    return json({ success: true, user: { ...user, _id: String(user.id) } });
  } catch (error) {
    console.error('getMe error:', error);
    return json({ success: false, message: 'Something went wrong. Please try again.' }, 500);
  }
}
