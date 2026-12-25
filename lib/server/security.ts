import crypto from 'node:crypto';

/* ── JWT secret ──────────────────────────────────────────────
 * Never fall back to a hardcoded secret: anyone reading the source could
 * forge admin tokens. If JWT_SECRET is missing we generate a random one per
 * process (admins simply need to log in again after a restart). It is kept on
 * globalThis so every route bundle signs and verifies with the same secret.
 */
const g = globalThis as unknown as { __kayalJwtSecret?: string; __kayalRateLimits?: Map<string, Map<string, Bucket>> };

export const getJwtSecret = (): string => {
  if (g.__kayalJwtSecret) return g.__kayalJwtSecret;
  const fromEnv = process.env.JWT_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) {
    g.__kayalJwtSecret = fromEnv;
  } else {
    console.warn(
      '⚠️  JWT_SECRET is missing or shorter than 16 characters. Using a random per-process secret; ' +
        'admin sessions will be invalidated on every restart. Set JWT_SECRET in the environment.'
    );
    g.__kayalJwtSecret = crypto.randomBytes(48).toString('hex');
  }
  return g.__kayalJwtSecret;
};

/* ── Client IP ─────────────────────────────────────────────── */
/**
 * The visitor's IP address, as reported by the hosting proxy in front of the app:
 * the right-most X-Forwarded-For entry is the address that proxy saw (the same rule
 * Express used with `trust proxy` = 1).
 */
export const clientIp = (req: Request): string => {
  const xff = req.headers.get('x-forwarded-for');
  if (xff) {
    const parts = xff.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length) return parts[parts.length - 1];
  }
  return req.headers.get('x-real-ip')?.trim() || 'unknown';
};

/* ── In-memory rate limiter ────────────────────────────────── */
interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Returns a check that counts one request from the caller's IP and answers with a 429
 * response once `max` is exceeded within `windowMs`, or null while under the limit.
 * Limiters with the same `name` share their counters.
 */
export const rateLimit = (name: string, opts: { windowMs: number; max: number; message?: string }) => {
  const all = (g.__kayalRateLimits ??= new Map());
  let buckets = all.get(name);
  if (!buckets) {
    buckets = new Map();
    all.set(name, buckets);
    const map = buckets;
    // Periodically drop expired buckets so memory stays bounded.
    setInterval(() => {
      const now = Date.now();
      for (const [key, b] of map) if (b.resetAt <= now) map.delete(key);
    }, Math.max(opts.windowMs, 60_000)).unref();
  }
  const map = buckets;

  return (req: Request): Response | null => {
    const key = clientIp(req);
    const now = Date.now();
    let bucket = map.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + opts.windowMs };
      map.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > opts.max) {
      return Response.json(
        { success: false, message: opts.message || 'Too many requests. Please try again later.' },
        { status: 429, headers: { 'Retry-After': String(Math.ceil((bucket.resetAt - now) / 1000)) } }
      );
    }
    return null;
  };
};

/** 10 login attempts per 15 minutes per IP. */
export const loginLimiter = rateLimit('login', {
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many login attempts. Please wait 15 minutes and try again.',
});

/** 30 public submissions (bookings, uploads, feedback together) per hour per IP. */
export const publicWriteLimiter = rateLimit('public-write', {
  windowMs: 60 * 60 * 1000,
  max: 30,
  message: 'Too many submissions from this device. Please try again later.',
});

/* ── Validation helpers ────────────────────────────────────── */
export const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-zA-Z]{2,}$/;
export const PHONE_RE = /^\+?[0-9\s\-().]{7,25}$/;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Coerce to a trimmed string capped at `max` characters (control chars removed). */
export const cleanStr = (value: unknown, max: number): string => {
  if (value === undefined || value === null) return '';
  // eslint-disable-next-line no-control-regex
  return String(value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
};

export const isValidEmail = (email: string): boolean => email.length <= 254 && EMAIL_RE.test(email);

export const isValidPhone = (phone: string): boolean => {
  if (!PHONE_RE.test(phone)) return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
};

/** Returns today's date (YYYY-MM-DD) in India Standard Time, where the clinic operates. */
export const todayInIST = (): string => {
  const now = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
  return now.toISOString().slice(0, 10);
};

/** Escape a value before interpolating it into an HTML email template. */
export const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** Allowed attachment URL: http(s) link or a data URL of a safe media type. */
const SAFE_DATA_URL_RE = /^data:(image\/(png|jpe?g|gif|webp|heic|heif)|application\/pdf|video\/[a-z0-9.+-]+);base64,/i;
export const isSafeAttachmentUrl = (url: unknown): boolean => {
  if (typeof url !== 'string') return false;
  if (/^https?:\/\//i.test(url)) return url.length <= 2048;
  return SAFE_DATA_URL_RE.test(url);
};
