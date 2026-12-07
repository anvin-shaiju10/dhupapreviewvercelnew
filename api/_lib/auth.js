import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';

const COOKIE_NAME = 'dhupa_admin_session';

function secret() {
  return process.env.ADMIN_PASSWORD_HASH || '';
}

export function signSession() {
  const expires = Date.now() + 12 * 60 * 60 * 1000;
  const payload = `admin:${expires}`;
  const signature = crypto.createHmac('sha256', secret()).update(payload).digest('hex');
  return `${payload}:${signature}`;
}

export function verifySession(req) {
  const cookie = req.headers.cookie || '';
  const match = cookie.split(';').map(v => v.trim()).find(v => v.startsWith(`${COOKIE_NAME}=`));
  if (!match) return false;

  const value = decodeURIComponent(match.slice(COOKIE_NAME.length + 1));
  const lastColon = value.lastIndexOf(':');
  if (lastColon < 0) return false;

  const payload = value.slice(0, lastColon);
  const signature = value.slice(lastColon + 1);
  const expected = crypto.createHmac('sha256', secret()).update(payload).digest('hex');

  if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return false;
  const expires = Number(payload.split(':')[1]);
  return Number.isFinite(expires) && expires > Date.now();
}

export async function checkPassword(password) {
  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (!hash || !password) return false;
  return bcrypt.compare(password, hash);
}

export function sessionCookie(value) {
  const secure = process.env.VERCEL === '1' ? '; Secure' : '';
  return value
    ? `${COOKIE_NAME}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200${secure}`
    : `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`;
}

export function json(res, status, body) {
  res.status(status).setHeader('Content-Type', 'application/json').json(body);
}
