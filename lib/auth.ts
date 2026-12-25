const TOKEN_KEY = 'kayal_admin_token';
const USER_KEY = 'kayal_admin_user';

/** Decode a JWT payload without verifying it (verification happens on the server). */
const decodePayload = (token: string): { exp?: number } | null => {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json);
  } catch {
    return null;
  }
};

/** True when a well-formed, unexpired token is stored. Clears stale sessions. */
export const hasValidSession = (): boolean => {
  let token: string | null = null;
  try {
    token = localStorage.getItem(TOKEN_KEY);
  } catch {
    return false;
  }
  if (!token) return false;
  const payload = decodePayload(token);
  const valid = !!payload && (!payload.exp || payload.exp * 1000 > Date.now());
  if (!valid) clearSession();
  return valid;
};

export const clearSession = (): void => {
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  } catch {
    /* storage unavailable */
  }
};
