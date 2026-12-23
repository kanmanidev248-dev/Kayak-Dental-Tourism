import { login } from '@/lib/server/auth';
import { json, readJson } from '@/lib/server/http';
import { cleanStr, isValidEmail, loginLimiter } from '@/lib/server/security';

export async function POST(req: Request) {
  const limited = loginLimiter(req);
  if (limited) return limited;
  const body = await readJson(req);
  if (body.response) return body.response;
  try {
    const email = cleanStr(body.value.email, 254).toLowerCase();
    const password = typeof body.value.password === 'string' ? body.value.password : '';
    if (!email || !password || !isValidEmail(email) || password.length > 200) {
      return json({ success: false, message: 'Please enter your email and password.' }, 400);
    }
    const result = await login(email, password);
    if (!result.ok) return json({ success: false, message: 'Invalid email or password' }, 401);
    return json({ success: true, token: result.token, user: result.user });
  } catch (error) {
    console.error('Login error:', error);
    return json({ success: false, message: 'Something went wrong. Please try again.' }, 500);
  }
}
