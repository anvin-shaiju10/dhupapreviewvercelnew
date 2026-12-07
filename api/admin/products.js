import { del } from '@vercel/blob';
import { getSupabaseAdmin } from '../_lib/supabase.js';
import { json, verifySession } from '../_lib/auth.js';

export default async function handler(req, res) {
  if (!verifySession(req)) return json(res, 401, { error: 'Unauthorized' });

  try {
    const supabase = getSupabaseAdmin();

    if (req.method === 'POST') {
      const b = req.body;
      const { data, error } = await supabase.from('products').insert({
        slug: b.slug,
        sku: b.sku,
        title: b.title,
        price: b.price,
        original_price: b.originalPrice || null,
        discount_percent: b.discountPercent || null,
        is_custom: Boolean(b.isCustom),
        category: b.category,
        material: b.material || '',
        sizes: b.sizes || [],
        description: b.description || '',
        designer_note: b.designerNote || '',
        is_new_arrival: Boolean(b.isNewArrival),
        is_sold_out: Boolean(b.isSoldOut),
      }).select().single();
      if (error) throw error;
      return json(res, 201, data);
    }

    if (req.method === 'PUT') {
      const b = req.body;
      if (!b.id) return json(res, 400, { error: 'Product id is required' });

      const values = {
        slug: b.slug,
        sku: b.sku,
        title: b.title,
        price: b.price,
        original_price: b.originalPrice ?? null,
        discount_percent: b.discountPercent ?? null,
        is_custom: Boolean(b.isCustom),
        category: b.category,
        material: b.material || '',
        sizes: Array.isArray(b.sizes) ? b.sizes : [],
        description: b.description || '',
        designer_note: b.designerNote || '',
        is_new_arrival: Boolean(b.isNewArrival),
        is_sold_out: Boolean(b.isSoldOut),
      };

      const { data: existing, error: lookupError } = await supabase
        .from('products').select('id').eq('id', b.id).maybeSingle();
      if (lookupError) throw lookupError;

      if (!existing) {
        const { data, error } = await supabase.from('products').upsert({ id: b.id, ...values }, { onConflict: 'id' }).select().single();
        if (error) throw error;
        return json(res, 200, data);
      }

      const { data, error } = await supabase
        .from('products').update(values).eq('id', b.id).select().single();
      if (error) throw error;
      return json(res, 200, data);
    }

    if (req.method === 'DELETE') {
      const id = req.query.id;
      if (!id) return json(res, 400, { error: 'Product id is required' });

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
      return json(res, 200, { deleted: true });
    }

    return json(res, 405, { error: 'Method not allowed' });
  } catch (error) {
    return json(res, 500, {
      error: error.message || 'Product operation failed',
      code: error.code || null,
      details: error.details || null,
      hint: error.hint || null,
    });
  }
}
