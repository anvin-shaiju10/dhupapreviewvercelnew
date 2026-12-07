import { put, del } from '@vercel/blob';
import { getSupabaseAdmin } from '../_lib/supabase.js';
import { json, verifySession } from '../_lib/auth.js';

export default async function handler(req, res) {
  if (!verifySession(req)) return json(res, 401, { error: 'Unauthorized' });

  try {
    const supabase = getSupabaseAdmin();

    if (req.method === 'POST') {
      const { productId, fileName, contentType, base64, displayOrder = 0 } = req.body || {};
      if (!productId || !fileName || !base64) return json(res, 400, { error: 'Missing image fields' });
      if (!/^image\/(jpeg|png|webp|gif)$/i.test(contentType || '')) return json(res, 400, { error: 'Unsupported image type' });

      const file = Buffer.from(base64, 'base64');
      if (file.length > 8 * 1024 * 1024) return json(res, 400, { error: 'Image must be 8 MB or smaller' });

      const safeName = fileName.replace(/[^a-zA-Z0-9_.-]/g, '-');
      const timestamp = Date.now();
      const pathname = `products/${productId}/${timestamp}-${safeName}`;
      const blob = await put(pathname, file, {
        access: 'public',
        contentType,
        addRandomSuffix: true,
      });

      const { data, error } = await supabase.from('product_images').insert({
        product_id: productId,
        blob_url: blob.url,
        blob_pathname: blob.pathname,
        display_order: Number(displayOrder),
      }).select().single();

      if (error) {
        await del(blob.url);
        throw error;
      }

      return json(res, 201, data);
    }

    if (req.method === 'DELETE') {
      const { id, url } = req.body || {};
      if (!id && !url) return json(res, 400, { error: 'Image id or URL is required' });

      if (url) await del(url);
      if (id) {
        const { error } = await supabase.from('product_images').delete().eq('id', id);
        if (error) throw error;
      }

      return json(res, 200, { deleted: true });
    }

    return json(res, 405, { error: 'Method not allowed' });
  } catch (error) {
    return json(res, 500, { error: error.message || 'Image operation failed' });
  }
}
