import { checkPassword, json, sessionCookie, signSession, verifySession } from '../_lib/auth.js';

export default async function handler(req, res) {
  if (req.method === 'POST') {
    const password = req.body?.password;
    if (!(await checkPassword(password))) return json(res, 401, { error: 'Invalid password' });

    res.setHeader('Set-Cookie', sessionCookie(signSession()));
    return json(res, 200, { authenticated: true });
  }

  if (req.method === 'GET') {
    return json(res, 200, { authenticated: verifySession(req) });
  }

  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', sessionCookie(null));
    return json(res, 200, { authenticated: false });
  }

  return json(res, 405, { error: 'Method not allowed' });
}
