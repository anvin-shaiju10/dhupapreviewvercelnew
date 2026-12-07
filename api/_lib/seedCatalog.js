export const seedProducts = [
  ['classic-kasavu-saree','DH-KS-001','Black and White Glam',4500,null,21,true,'saree','Pure Cotton & Zari',['Free Size'],'A timeless classic. Handwoven cotton Kasavu saree featuring a 3-inch pure gold zari border. Perfect for Onam and temple visits.','We worked with weavers in Balaramapuram to achieve this specific density of Zari.',true,false,['/blackadnwhite.jpeg']],
  ['kerala-bridal-lehenga','DH-BR-101','Modern Glam',24000,null,null,true,'bridal','Kanchipuram Silk & Tissue',['Made to Measure'],'An exquisite tissue silk lehenga in antique gold. Minimal embellishments allow the rich fabric to shine.','Inspired by the royal attire of the Travancore dynasty.',false,false,['/deeptwo.jpeg','/deep.jpeg']],
  ['linen-kurta-coconut','DH-KT-012','model designs',3800,null,null,true,'kurta-set','100% Organic Linen',['XS','S','M','L','XL'],'An earthy brown linen kurta paired with wide-leg trousers. Breathable, structured, and minimal.','The dye is extracted naturally from coconut husks.',false,false,['/modelone.jpeg','/modeltwo.jpeg']],
  ['ivory-textured-kurta','DH-KT-013','Kurta Collection 1',3150,3999,21,false,'kurta-set','Slub Cotton',['XS','S','M','L','XL'],'A sophisticated ivory kurta with subtle texture and modern tailoring.','Crafted with clean lines for easy day-to-evening wear.',false,false,['/kurtaone.jpeg','/kurtaone2.jpeg']],
  ['peach-chikankari-kurta','DH-KT-014','Kurta Collection 2',1600,1999,20,false,'kurta-set','Handloom Cotton',['XS','S','M','L','XL'],'Lightweight chikankari embroidery on a soft peach silhouette.','Inspired by timeless Indian handwork in a relaxed modern shape.',false,true,['/kurtatwo.jpeg','/kurtatwo2.jpeg']],
  ['midnight-embroidered-kurta','DH-KT-015','Kurta Collection 3',1999,2999,33,false,'kurta-set','Silk Blend',['XS','S','M','L','XL'],'A dramatic deep kurta with delicate embroidery and a fluid finish.','Designed for evenings where comfort and statement-making unite.',false,false,['/kurtathree.jpeg','/kurtathree2.jpeg']],
  ['saffron-drape-kurta','DH-KT-016','Kurta Collection 4',1000,2499,60,false,'kurta-set','Modal Cotton',['XS','S','M','L','XL'],'A lightweight draped kurta in a warm saffron hue, tailored for graceful movement.','Subtle detailing gives this kurta a refined, contemporary edge.',false,false,['/kurtafour.jpeg','/kurtafour2.jpeg']],
  ['grey-loom-kurta','DH-KT-017','Kurta Collection 5',1000,2499,60,false,'kurta-set','Handloom Cotton',['XS','S','M','L','XL'],'A minimalist grey kurta crafted with fine loom detail and contemporary ease.','A versatile piece that complements both daywear and festive edits.',false,false,['/kurtafive.jpeg','/kurtafive2.jpeg']],
  ['emerald-zari-kurta','DH-KT-018','Kurta Collection 6',1999,2499,20,false,'kurta-set','Silk Blend',['S','M','L','XL'],'A rich emerald kurta with elegant zari detailing and a fluid fall.','A statement piece balanced by effortless ease.',false,true,['/kurtasix.jpeg','/kurtasix2.jpeg']],
  ['noir-velvet-kurta','DH-KT-019','Kurta Collection 7',1250,3999,69,false,'kurta-set','Velvet Blend',['XS','S','M','L','XL'],'A deep black kurta with soft velvet texture and subtle embroidery.','Inspired by night-time elegance and modern tailoring.',false,false,['/kurtaseven.jpeg','/kurtaseven2.jpg']],
  ['misty-satin-kurta','DH-KT-020','Kurta Collection 8',1989,2499,20,false,'kurta-set','Satin',['XS','S','M','L','XL'],'A fluid satin kurta with a luminous sheen and relaxed silhouette.','A contemporary take on formal ease.',false,true,['/kurtaeight.jpeg','/kurtaeight2.jpeg']],
  ['kurtanine-transition','DH-KT-021','Kurta Collection 9',2399,2999,20,false,'kurta-set','Handloom Cotton',['XS','S','M','L','XL'],'A refined kurta styled with seamless transition imagery.','',false,true,['/kurtanine.jpeg','/kurtanine2.jpeg']],
  ['kurtaten-transition','DH-KT-022','Kurta Collection 10',1999,3199,38,false,'kurta-set','Handloom Cotton',['XS','S','M','L','XL'],'A transition kurta with dynamic movement and soft tailoring.','',false,false,['/kurtaten.jpeg','/kurtaten2.jpeg']],
  ['kurtaeleven-only','DH-KT-023','Kurta Collection 11',1999,2499,20,false,'kurta-set','Handloom Cotton',['XS','S','M','L','XL'],'A singular kurta image with sculptural grace.','',false,true,['/Kurtaeleven.jpg']],
  ['emerald-zari-kaftan','DH-KF-022','Emerald Zari Kaftan',5200,null,null,true,'kurta-set','Chanderi Silk',['Free Size'],'Flowy, opulent, and comfortable. This deep green kaftan features delicate gold embroidery.','A fusion piece that bridges loungewear and festive wear.',true,false,['/Darkone4.jpeg','/Darkone2.jpeg']],
  ['kalyani-lokah-universe','DH-KA-021','Kalyani - Lokah Universe',5600,null,null,true,'kurta-set','Handloom Silk',['XS','S','M','L','XL'],'A celestial blend of heritage craftsmanship and contemporary grace.','Designed as a modern universe of form, texture, and movement.',true,false,['/Kalyanione.jpg','/Kalyanitwo.jpg']],
];

export async function ensureSeedCatalog(supabase) {
  for (const [slug, sku, title, price, originalPrice, discountPercent, isCustom, category, material, sizes, description, designerNote, isNewArrival, isSoldOut, images] of seedProducts) {
    const { data: existing, error: lookupError } = await supabase.from('products').select('id').eq('slug', slug).maybeSingle();
    if (lookupError) throw lookupError;

    const values = {
      slug, sku, title, price,
      original_price: originalPrice,
      discount_percent: discountPercent,
      is_custom: isCustom,
      category, material, sizes, description,
      designer_note: designerNote,
      is_new_arrival: isNewArrival,
      is_sold_out: isSoldOut,
    };

    let product;
    if (existing) {
      product = { id: existing.id };
    } else {
      const { data, error } = await supabase.from('products').insert(values).select().single();
      if (error) throw error;
      product = data;
    }

    const { data: existingImages, error: imageLookupError } = await supabase
      .from('product_images').select('id, blob_url').eq('product_id', product.id);
    if (imageLookupError) throw imageLookupError;

    const existingUrls = new Set((existingImages || []).map(image => image.blob_url));
    const missing = images.filter(url => !existingUrls.has(url));
    if (missing.length) {
      const rows = missing.map((url, index) => ({
        product_id: product.id,
        blob_url: url,
        blob_pathname: url.replace(/^\//, ''),
        display_order: (existingImages || []).length + index,
      }));
      const { error: imageInsertError } = await supabase.from('product_images').insert(rows);
      if (imageInsertError) throw imageInsertError;
    }
  }
}
