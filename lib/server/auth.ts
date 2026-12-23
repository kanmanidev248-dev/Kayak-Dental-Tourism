import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { prisma, isDbOnline, dbReady } from './db';
import { getJwtSecret } from './security';

export interface AuthUser {
  id: string;
  role: string;
}

export const ENV_ADMIN_ID = 'env-admin';
const BCRYPT_RE = /^\$2[aby]\$\d{2}\$/;

export const generateToken = (id: string | number, role: string): string =>
  jwt.sign({ id: String(id), role }, getJwtSecret(), { expiresIn: '12h', algorithm: 'HS256' });

export const safeEqual = (a: string, b: string): boolean => {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
};

const unauthorized = (message: string) => Response.json({ success: false, message }, { status: 401 });

/**
 * Requires a valid, signed JWT (Authorization: Bearer …). There are deliberately no
 * bypasses: no "dev mode" pass-through and no hardcoded tokens.
 * Returns the user, or the error Response to send back.
 */
export const requireAuth = async (req: Request): Promise<AuthUser | Response> => {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) return unauthorized('Please log in to continue.');

  const token = authHeader.slice(7).trim();
  let decoded: { id: string; role: string };
  try {
    decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] }) as { id: string; role: string };
  } catch {
    return unauthorized('Your session has expired. Please log in again.');
  }

  let role = decoded.role;
  const userId = parseInt(decoded.id, 10);

  // When the database is available, the stored role is authoritative and a
  // deleted user can no longer use an old token.
  if ((await dbReady()) && !isNaN(userId) && userId > 0) {
    try {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
      if (!user) return unauthorized('Your account could not be found. Please log in again.');
      role = user.role;
    } catch {
      // DB hiccup: fall back to the signed token's role.
    }
  }

  return { id: String(decoded.id), role };
};

/** requireAuth + the user must be an admin. */
export const requireAdmin = async (req: Request): Promise<AuthUser | Response> => {
  const user = await requireAuth(req);
  if (user instanceof Response) return user;
  if (user.role !== 'admin') return Response.json({ success: false, message: 'Only admins can do this.' }, { status: 403 });
  return user;
};

/**
 * Admin credentials configured through the environment. This lets the admin
 * panel work even when MySQL is not available (disk-storage mode).
 *   ADMIN_EMAIL + ADMIN_PASSWORD_HASH (bcrypt, preferred) or ADMIN_PASSWORD
 * A development-only default exists solely when NODE_ENV=development.
 */
export const getEnvAdmin = (): { email: string; name: string; password?: string; hash?: string } | null => {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const hash = process.env.ADMIN_PASSWORD_HASH?.trim();
  const name = process.env.ADMIN_NAME || 'Admin';

  if (email && (hash || password)) return { email, name, password, hash };

  if (process.env.NODE_ENV === 'development') {
    return { email: email || 'admin@kayaldental.com', name, password: 'Admin@1234' };
  }
  return null;
};

const verifyEnvAdmin = async (email: string, password: string) => {
  const admin = getEnvAdmin();
  if (!admin || !safeEqual(email, admin.email)) return null;
  const ok = admin.hash ? await bcrypt.compare(password, admin.hash) : safeEqual(password, admin.password || '');
  return ok ? admin : null;
};

export type LoginResult =
  | { ok: true; token: string; user: { id: string | number; _id: string; name: string; email: string; role: string } }
  | { ok: false };

/** Checks database users first (when MySQL is online), then the environment admin. */
export const login = async (email: string, password: string): Promise<LoginResult> => {
  if (await dbReady()) {
    try {
      const user = await prisma.user.findUnique({ where: { email } });
      if (user) {
        let ok = false;
        if (BCRYPT_RE.test(user.password)) {
          ok = await bcrypt.compare(password, user.password);
        } else if (safeEqual(password, user.password)) {
          // Legacy plaintext password: accept once and upgrade to a bcrypt hash.
          ok = true;
          await prisma.user
            .update({ where: { id: user.id }, data: { password: await bcrypt.hash(password, 12) } })
            .catch(() => undefined);
        }
        if (!ok) return { ok: false };
        return {
          ok: true,
          token: generateToken(user.id, user.role),
          user: { id: user.id, _id: String(user.id), name: user.name, email: user.email, role: user.role },
        };
      }
    } catch (dbErr) {
      console.warn('[Auth] Database lookup failed, trying environment admin:', (dbErr as Error)?.message);
    }
  }

  const envAdmin = await verifyEnvAdmin(email, password);
  if (envAdmin) {
    return {
      ok: true,
      token: generateToken(ENV_ADMIN_ID, 'admin'),
      user: { id: ENV_ADMIN_ID, _id: ENV_ADMIN_ID, name: envAdmin.name, email: envAdmin.email, role: 'admin' },
    };
  }

  if (!getEnvAdmin() && !isDbOnline()) {
    console.warn('[Auth] Login attempted but no admin account is configured. Set ADMIN_EMAIL and ADMIN_PASSWORD.');
  }
  return { ok: false };
};
