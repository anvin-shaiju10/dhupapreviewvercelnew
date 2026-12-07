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
      const { data, error } = await supabase.from('products').update({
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
      }).eq('id', b.id).select().single();
      if (error) throw error;
      return json(res, 200, data);
    }

    if (req.method === 'DELETE') {
      const id = req.query.id;
      if (!id) return json(res, 400, { error: 'Product id is required' });
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) throw error;
      return json(res, 200, { deleted: true });
    }

    return json(res, 405, { error: 'Method not allowed' });
  } catch (error) {
    return json(res, 500, { error: error.message || 'Product operation failed' });
  }
}
