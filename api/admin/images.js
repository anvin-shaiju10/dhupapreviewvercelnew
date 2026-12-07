import { put, del } from '@vercel/blob';
import { getSupabaseAdmin } from '../_lib/supabase.js';
import { json, verifySession } from '../_lib/auth.js';

export default async function handler(req, res) {
  if (!verifySession(req)) return json(res, 401, { error: 'Unauthorized' });

  try {
    const supabase = getSupabaseAdmin();

    if (req.method === 'POST') {
      const { productId, replaceId, fileName, contentType, base64, displayOrder = 0 } = req.body || {};
      if (!productId || !fileName || !base64) return json(res, 400, { error: 'Missing image fields' });
      if (!/^image\/(jpeg|png|webp|gif)$/i.test(contentType || '')) return json(res, 400, { error: 'Unsupported image type' });

      const file = Buffer.from(base64, 'base64');
      if (file.length > 3 * 1024 * 1024) return json(res, 400, { error: 'Upload not possible: the file is more than 3 MB. Please try with a smaller file.' });

      const safeName = fileName.replace(/[^a-zA-Z0-9_.-]/g, '-');
      const timestamp = Date.now();
      const pathname = `products/${productId}/${timestamp}-${safeName}`;
      const blob = await put(pathname, file, {
        access: 'public',
        contentType,
        addRandomSuffix: true,
      });

      let nextDisplayOrder = Number(displayOrder) || 0;

      if (replaceId) {
        const { data: oldImage, error: oldImageError } = await supabase
          .from('product_images')
          .select('blob_url, display_order')
          .eq('id', replaceId)
          .maybeSingle();
        if (oldImageError) throw oldImageError;
        if (!oldImage) return json(res, 404, { error: 'Image to replace was not found' });
        nextDisplayOrder = Number(oldImage.display_order || 0);
      } else {
        const { data: existingImages, error: existingError } = await supabase
          .from('product_images')
          .select('display_order')
          .eq('product_id', productId);
        if (existingError) throw existingError;
        nextDisplayOrder = (existingImages || []).reduce(
          (maximum, image) => Math.max(maximum, Number(image.display_order || 0)),
          -1,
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
        const { data: oldImage, error: fetchError } = await supabase
          .from('product_images')
          .select('blob_url')
          .eq('id', replaceId)
          .maybeSingle();
        if (fetchError) throw fetchError;

        if (oldImage?.blob_url) await del(oldImage.blob_url);

        const { error: deleteError } = await supabase.from('product_images').delete().eq('id', replaceId);
        if (deleteError) throw deleteError;
      }

      return json(res, 201, data);
    }

    if (req.method === 'DELETE') {
      const { id, url, productId } = req.body || {};
      if (!id && !url) return json(res, 400, { error: 'Image id or URL is required' });

      let imageQuery = supabase.from('product_images').select('id, blob_url, product_id');
      if (id) imageQuery = imageQuery.eq('id', id);
      if (productId) imageQuery = imageQuery.eq('product_id', productId);
      if (!id && url) imageQuery = imageQuery.eq('blob_url', url);

      const { data: image, error: lookupError } = await imageQuery.maybeSingle();
      if (lookupError) throw lookupError;
      if (!image) return json(res, 404, { error: 'Image record was not found' });

      try {
        await del(image.blob_url);
      } catch (blobError) {
        console.error('Failed to delete Vercel Blob:', blobError);
      }

      let deleteQuery = supabase.from('product_images').delete().eq('id', image.id);
      if (productId) deleteQuery = deleteQuery.eq('product_id', productId);
      const { error: deleteError } = await deleteQuery;
      if (deleteError) throw deleteError;

      return json(res, 200, { deleted: true, imageId: image.id });
    }

    return json(res, 405, { error: 'Method not allowed' });
  } catch (error) {
    return json(res, 500, { error: error.message || 'Image operation failed' });
  }
}
