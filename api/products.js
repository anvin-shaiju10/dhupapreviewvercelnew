import { getSupabaseAdmin } from './_lib/supabase.js';
import { json } from './_lib/auth.js';
import { ensureSeedCatalog } from './_lib/seedCatalog.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });

  try {
    const supabase = getSupabaseAdmin();
    await ensureSeedCatalog(supabase);
    const { data: products, error } = await supabase
      .from('products')
      .select('*, product_images(id, blob_url, blob_pathname, display_order)');

    if (error) throw error;

    const mapped = (products || []).map(product => ({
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
        .sort((a, b) => a.display_order - b.display_order)
        .map(image => image.blob_url),
      imageRecords: (product.product_images || [])
        .sort((a, b) => a.display_order - b.display_order)
        .map(image => ({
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
    return json(res, 200, mapped);
  } catch (error) {
    return json(res, 500, { error: error.message || 'Unable to load products' });
  }
}
