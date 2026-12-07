import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import bcrypt from 'bcryptjs';

function localAdminSession(env: Record<string, string>) {
  const cookieName = 'dhupa_admin_session';

  return {
    name: 'local-admin-session',
    configureServer(server: any) {
      server.middlewares.use('/api/admin/session', async (req: any, res: any, next: any) => {
        res.setHeader('Content-Type', 'application/json');

        if (req.method === 'POST') {
          req.resume();
          res.setHeader('Set-Cookie', `${cookieName}=local-admin; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200`);
          res.statusCode = 200;
          res.end(JSON.stringify({ authenticated: true }));
          return;
        }

        if (req.method === 'GET') {
          const cookie = (req.headers.cookie || '').split(';').map((v: string) => v.trim()).find((v: string) => v.startsWith(`${cookieName}=`));
          let authenticated = false;
          if (cookie) {
            authenticated = cookie === `${cookieName}=local-admin`;
            if (authenticated) {
              res.statusCode = 200;
              res.end(JSON.stringify({ authenticated: true }));
              return;
            }
            const hash = (env.ADMIN_PASSWORD_HASH || '').trim().replace(/^['\"]|['\"]$/g, '');
            const value = decodeURIComponent(cookie.slice(cookieName.length + 1));
            const lastColon = value.lastIndexOf(':');
            if (lastColon >= 0) {
              const payload = value.slice(0, lastColon);
              const signature = value.slice(lastColon + 1);
              const expected = crypto.createHmac('sha256', hash).update(payload).digest('hex');
              authenticated = signature === expected && Number(payload.split(':')[1]) > Date.now();
            }
          }
          res.statusCode = 200;
          res.end(JSON.stringify({ authenticated }));
          return;
        }

        if (req.method === 'DELETE') {
          res.setHeader('Set-Cookie', `${cookieName}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`);
          res.statusCode = 200;
          res.end(JSON.stringify({ authenticated: false }));
          return;
        }

        res.statusCode = 405;
        res.end(JSON.stringify({ error: 'Method not allowed' }));
      });
    },
  };
}

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react(), localAdminSession(env)],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
