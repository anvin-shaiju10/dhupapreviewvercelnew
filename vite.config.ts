import path from 'path';
import crypto from 'node:crypto';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createClient } from '@supabase/supabase-js';
import bcrypt from 'bcryptjs';
import { put, del } from '@vercel/blob';
import { ensureSeedCatalog } from './api/_lib/seedCatalog.js';

function readJson(req: any): Promise<any> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk: any) => { body += chunk; });
    req.on('end', () => {
      try {
        let text = body.trim();
        if (!text) return resolve({});

        let parsed = JSON.parse(text);
        if (typeof parsed === 'string') parsed = JSON.parse(parsed);
        resolve(parsed);
      } catch (error) {
        reject(error);
      }
    });
  });
}

function sendJson(res: any, status: number, body: any) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function isValidHttpUrl(value: string | undefined) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function localAdminSession(env: Record<string, string>) {
  const cookieName = 'dhupa_admin_session';

  return {
    name: 'local-admin-session',
    configureServer(server: any) {
      server.middlewares.use('/api/admin/session', async (req: any, res: any, next: any) => {
        res.setHeader('Content-Type', 'application/json');

        if (req.method === 'POST') {
          try {
            const body = await readJson(req);
            const password = typeof body.password === 'string' ? body.password : '';
            const hash = (env.ADMIN_PASSWORD_HASH || '').trim().replace(/^['"]|['"]$/g, '');
            const valid = Boolean(hash) && await bcrypt.compare(password, hash);

            if (!valid) {
              res.statusCode = 401;
              res.end(JSON.stringify({ error: 'Invalid password' }));
              return;
            }

            res.setHeader('Set-Cookie', `${cookieName}=local-admin; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200`);
            res.statusCode = 200;
            res.end(JSON.stringify({ authenticated: true }));
          } catch (error: any) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: error.message || 'Login failed' }));
          }
          return;
        }

        if (req.method === 'GET') {
          const cookie = (req.headers.cookie || '').split(';').map((v: string) => v.trim()).find((v: string) => v.startsWith(`${cookieName}=`));
          const authenticated = Boolean(cookie && cookie === `${cookieName}=local-admin`);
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

function localSupabaseApi(env: Record<string, string>) {
  const cookieName = 'dhupa_admin_session';

  return {
    name: 'local-supabase-api',
    configureServer(server: any) {
      const url = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '')
        .trim().replace(/^['"]|['"]$/g, '');
      const key = (env.SUPABASE_SERVICE_ROLE_KEY
        || env.SUPABASE_SECRET_KEY
        || env.SUPABASE_PUBLISHABLE_KEY
        || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
        || env.NEXT_PUBLIC_SUPABASE_ANON_KEY
        || process.env.SUPABASE_SERVICE_ROLE_KEY
        || process.env.SUPABASE_SECRET_KEY
        || process.env.SUPABASE_PUBLISHABLE_KEY
        || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
        || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '')
        .trim().replace(/^['"]|['"]$/g, '');
      const validUrl = /^https?:\/\//i.test(url);
      const supabase = validUrl && key ? createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      }) : null;

      server.middlewares.use(async (req: any, res: any, next: any) => {
        if (req.url === '/api/products' && req.method === 'GET') {
          if (!supabase) return sendJson(res, 500, { error: 'Supabase environment variables are missing or invalid' });

          await ensureSeedCatalog(supabase);

          const { data: products, error } = await supabase
            .from('products')
            .select('*, product_images(id, blob_url, blob_pathname, display_order)')
            .order('created_at', { ascending: true });

          if (error) return sendJson(res, 500, { error: error.message });

          const mapped = (products || []).map((product: any) => ({
            id: product.id,
            slug: product.slug,
            sku: product.sku,
            title: product.title,
            price: Number(product.price),
            originalPrice: product.original_price == null ? undefined : Number(product.original_price),
            discountPercent: product.discount_percent ?? undefined,
            isCustom: Boolean(product.is_custom),
            category: product.category,
            images: (product.product_images || [])
              .sort((a: any, b: any) => a.display_order - b.display_order)
              .map((image: any) => image.blob_url),
            imageRecords: (product.product_images || [])
              .sort((a: any, b: any) => a.display_order - b.display_order)
              .map((image: any) => ({
                id: image.id,
                url: image.blob_url,
                pathname: image.blob_pathname,
                displayOrder: image.display_order,
              })),
            material: product.material || '',
            sizes: product.sizes || [],
            description: product.description || '',
            designerNote: product.designer_note || '',
            isNewArrival: Boolean(product.is_new_arrival),
            isSoldOut: Boolean(product.is_sold_out),
          }));

          res.setHeader('Cache-Control', 'no-store');
          return sendJson(res, 200, mapped);
        }

        if (req.url === '/api/admin/images') {
          const cookie = (req.headers.cookie || '').split(';').map((v: string) => v.trim()).find((v: string) => v.startsWith(`${cookieName}=`));
          if (!cookie) return sendJson(res, 401, { error: 'Unauthorized' });
          if (!supabase) return sendJson(res, 500, { error: 'Supabase environment variables are missing or invalid' });

          try {
            if (req.method === 'POST') {
              const b = await readJson(req);
              const { productId, replaceId, fileName, contentType, base64, displayOrder = 0 } = b;
              if (!productId || !fileName || !base64) return sendJson(res, 400, { error: 'Missing image fields' });
              if (!/^image\/(jpeg|png|webp|gif)$/i.test(contentType || '')) return sendJson(res, 400, { error: 'Unsupported image type' });

              const file = Buffer.from(base64, 'base64');
              if (file.length > 8 * 1024 * 1024) return sendJson(res, 400, { error: 'Image must be 8 MB or smaller' });

              const safeName = fileName.replace(/[^a-zA-Z0-9_.-]/g, '-');
              const pathname = `products/${productId}/${Date.now()}-${safeName}`;
              const blob = await put(pathname, file, { access: 'public', contentType, addRandomSuffix: true });

              let nextDisplayOrder = Number(displayOrder) || 0;
              if (replaceId) {
                const { data: oldImage, error: oldImageError } = await supabase
                  .from('product_images').select('blob_url, display_order').eq('id', replaceId).maybeSingle();
                if (oldImageError) throw oldImageError;
                if (!oldImage) return sendJson(res, 404, { error: 'Image to replace was not found' });
                nextDisplayOrder = Number(oldImage.display_order || 0);
              } else {
                const { data: existingImages, error: existingError } = await supabase
                  .from('product_images').select('display_order').eq('product_id', productId);
                if (existingError) throw existingError;
                nextDisplayOrder = (existingImages || []).reduce(
                  (maximum: number, image: any) => Math.max(maximum, Number(image.display_order || 0)), -1,
                ) + 1;
              }

              const { data, error } = await supabase.from('product_images').insert({
                product_id: productId,
                blob_url: blob.url,
                blob_pathname: blob.pathname,
                display_order: nextDisplayOrder,
              }).select().single();
              if (error) {
                await del(blob.url);
                throw error;
              }

              if (replaceId) {
                const { data: oldImage, error: lookupError } = await supabase
                  .from('product_images').select('blob_url').eq('id', replaceId).maybeSingle();
                if (lookupError) throw lookupError;
                await del(oldImage.blob_url);

                const { error: deleteError } = await supabase.from('product_images').delete().eq('id', replaceId);
                if (deleteError) throw deleteError;
              }

              return sendJson(res, 201, data);
            }

            if (req.method === 'DELETE') {
              const b = await readJson(req);
              const { id, url, productId } = b;
              if (!id && !url) return sendJson(res, 400, { error: 'Image id or URL is required' });

              let imageQuery = supabase.from('product_images').select('id, blob_url, product_id');
              if (id) imageQuery = imageQuery.eq('id', id);
              if (productId) imageQuery = imageQuery.eq('product_id', productId);
              if (!id && url) imageQuery = imageQuery.eq('blob_url', url);

              const { data: image, error: lookupError } = await imageQuery.maybeSingle();
              if (lookupError) throw lookupError;
              if (!image) return sendJson(res, 404, { error: 'Image record was not found' });

              await del(image.blob_url);

              let deleteQuery = supabase.from('product_images').delete().eq('id', image.id);
              if (productId) deleteQuery = deleteQuery.eq('product_id', productId);
              const { error: deleteError } = await deleteQuery;
              if (deleteError) throw deleteError;

              return sendJson(res, 200, { deleted: true, imageId: image.id });
            }

            return sendJson(res, 405, { error: 'Method not allowed' });
          } catch (error: any) {
            return sendJson(res, 500, { error: error.message || 'Image operation failed' });
          }
        }

        if (req.url?.startsWith('/api/admin/products')) {
          const cookie = (req.headers.cookie || '').split(';').map((v: string) => v.trim()).find((v: string) => v.startsWith(`${cookieName}=`));
          if (!cookie) return sendJson(res, 401, { error: 'Unauthorized' });
          if (!supabase) return sendJson(res, 500, {
            error: 'Supabase environment variables are missing or invalid',
            details: { urlPresent: Boolean(url), keyPresent: Boolean(key), validUrl },
          });

          try {
            if (req.method === 'POST') {
              const b = await readJson(req);
              const { data, error } = await supabase.from('products').insert({
                slug: b.slug, sku: b.sku, title: b.title, price: b.price,
                original_price: b.originalPrice || null,
                discount_percent: b.discountPercent || null,
                is_custom: Boolean(b.isCustom), category: b.category,
                material: b.material || '', sizes: b.sizes || [],
                description: b.description || '', designer_note: b.designerNote || '',
                is_new_arrival: Boolean(b.isNewArrival), is_sold_out: Boolean(b.isSoldOut),
              }).select().single();
              if (error) throw error;
              return sendJson(res, 201, data);
            }

            if (req.method === 'PUT') {
              const b = await readJson(req);
              if (!b.id) return sendJson(res, 400, { error: 'Product id is required' });
              const values = {
                slug: b.slug, sku: b.sku, title: b.title, price: b.price,
                original_price: b.originalPrice ?? null,
                discount_percent: b.discountPercent ?? null,
                is_custom: Boolean(b.isCustom), category: b.category,
                material: b.material || '', sizes: Array.isArray(b.sizes) ? b.sizes : [],
                description: b.description || '', designer_note: b.designerNote || '',
                is_new_arrival: Boolean(b.isNewArrival), is_sold_out: Boolean(b.isSoldOut),
              };
              const { data: existing, error: lookupError } = await supabase
                .from('products').select('id').eq('id', b.id).maybeSingle();
              if (lookupError) throw lookupError;

              if (!existing) {
                const { data, error } = await supabase.from('products')
                  .upsert({ id: b.id, ...values }, { onConflict: 'id' }).select().single();
                if (error) throw error;
                return sendJson(res, 200, data);
              }

              const { data, error } = await supabase.from('products')
                .update(values).eq('id', b.id).select().maybeSingle();
              if (error) throw error;
              if (!data) return sendJson(res, 404, { error: 'Product no longer exists' });
              return sendJson(res, 200, data);
            }

            if (req.method === 'DELETE') {
              const id = new URL(req.url, 'http://localhost').searchParams.get('id');
              if (!id) return sendJson(res, 400, { error: 'Product id is required' });

              const { data: images, error: imagesError } = await supabase
                .from('product_images').select('blob_url').eq('product_id', id);
              if (imagesError) throw imagesError;

              const { error: imageRowsError } = await supabase
                .from('product_images').delete().eq('product_id', id);
              if (imageRowsError) throw imageRowsError;

              for (const image of images || []) {
                if (!image.blob_url) continue;
                try { await del(image.blob_url); } catch (blobError) {
                  console.error('Failed to delete product image blob:', blobError);
                }
              }

              const { error } = await supabase.from('products').delete().eq('id', id);
              if (error) throw error;
              return sendJson(res, 200, { deleted: true });
            }

            return sendJson(res, 405, { error: 'Method not allowed' });
          } catch (error: any) {
            return sendJson(res, 500, { error: error.message || 'Product operation failed' });
          }
        }

        if (req.url === '/api/catalog/reconcile' && req.method === 'POST') {
          const cookie = (req.headers.cookie || '').split(';').map((v: string) => v.trim()).find((v: string) => v.startsWith(`${cookieName}=`));
          if (!cookie) return sendJson(res, 401, { error: 'Unauthorized' });
          if (!supabase) return sendJson(res, 500, { error: 'Supabase environment variables are missing or invalid' });

          try {
            const b = await readJson(req);
            const { data, error } = await supabase.rpc('reconcile_catalog', { seed_data: b.seedData });
            if (error) throw error;
            return sendJson(res, 200, data);
          } catch (error: any) {
            return sendJson(res, 500, { error: error.message || 'Catalog reconciliation failed' });
          }
        }

        next();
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
      plugins: [react(), localAdminSession(env), localSupabaseApi(env)],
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
