import React, { useEffect, useState } from 'react';
import { Product } from '../types';
import { fetchProducts } from '../lib/productsApi';

const FieldLabel: React.FC<{ label: string; help: string; required?: boolean }> = ({ label, help, required }) => (
  <span className="mb-2 flex items-center gap-2 text-sm font-medium text-brand-charcoal">
    {label}{required && <span className="text-red-700" aria-hidden="true">*</span>}
    <span className="relative inline-flex group" tabIndex={0} aria-label={help}>
      <span className="flex h-4 w-4 items-center justify-center rounded-full border border-brand-charcoal/40 text-[10px] text-brand-charcoal/70 cursor-help">i</span>
      <span role="tooltip" className="pointer-events-none absolute left-1/2 top-6 z-20 hidden w-64 -translate-x-1/2 border border-brand-charcoal/10 bg-brand-charcoal px-3 py-2 text-xs font-normal leading-relaxed text-white shadow-lg group-hover:block group-focus-within:block">
        {help}
      </span>
    </span>
  </span>
);

const emptyProduct: Omit<Product, 'id'> = {
  slug: '', sku: '', title: '', price: 0, originalPrice: undefined, discountPercent: undefined,
  category: 'kurta-set', images: [], material: '', sizes: [], description: '', designerNote: '',
  isCustom: false, isNewArrival: false, isSoldOut: false,
};

export const Admin: React.FC = () => {
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [draft, setDraft] = useState<(Omit<Product, 'id'> & { id?: string })>(emptyProduct);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const liveProducts = await fetchProducts();
      setProducts(liveProducts);
    } catch {
      setError('Unable to load products. Please refresh and try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetch('/api/admin/session').then(r => r.json()).then(data => {
      setAuthenticated(Boolean(data.authenticated));
      if (data.authenticated) load();
    }).catch(() => setAuthenticated(false));
  }, []);

  const login = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    const response = await fetch('/api/admin/session', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    setLoading(false);
    if (!response.ok) {
      setError('Invalid admin password');
      return;
    }
    setPassword('');
    setAuthenticated(true);
    await load();
  };

  const logout = async () => {
    await fetch('/api/admin/session', { method: 'DELETE' });
    setAuthenticated(false);
  };

  const saveProduct = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/admin/products', {
        method: draft.id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);

        if (import.meta.env.DEV) {
          const saved = draft.id
            ? products.map(product => product.id === draft.id ? { ...product, ...draft } : product)
            : [{ ...draft, id: `local-${Date.now()}` }, ...products];
          setProducts(saved);
          localStorage.setItem('dhupa-local-products', JSON.stringify(saved));
          window.dispatchEvent(new Event('dhupa-products-updated'));
          setDraft(emptyProduct);
          setError('Saved locally for this browser preview.');
          return;
        }

        setError(data?.error ? `${data.error}${data.code ? ` [${data.code}]` : ''}${data.hint ? ` — ${data.hint}` : ''}` : `Unable to save product (${response.status})`);
        return;
      }

      setDraft(emptyProduct);
      await load();
      window.dispatchEvent(new Event('dhupa-products-updated'));
    } catch {
      setError('Unable to connect to the save service');
    } finally {
      setLoading(false);
    }
  };

  const editProduct = (product: Product) => setDraft({ ...product });

  const deleteProduct = async (id: string) => {
    if (!window.confirm('Delete this product and its image records?')) return;

    setLoading(true);
    setError('');

    try {
      const response = await fetch(`/api/admin/products?id=${encodeURIComponent(id)}`, { method: 'DELETE' });

      if (!response.ok && import.meta.env.DEV) {
        const saved = products.filter(product => product.id !== id);
        setProducts(saved);
        localStorage.setItem('dhupa-local-products', JSON.stringify(saved));
        if (draft.id === id) setDraft(emptyProduct);
        window.dispatchEvent(new Event('dhupa-products-updated'));
        setError('Deleted locally for this browser preview.');
        return;
      }

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error || `Unable to delete product (${response.status})`);
        return;
      }

      const saved = products.filter(product => product.id !== id);
      setProducts(saved);
      localStorage.setItem('dhupa-local-products', JSON.stringify(saved));
      if (draft.id === id) setDraft(emptyProduct);
      await load();
      window.dispatchEvent(new Event('dhupa-products-updated'));
    } catch {
      setError('Unable to connect to the delete service');
    } finally {
      setLoading(false);
    }
  };

  const uploadImage = async (productId: string, file: File, replaceId?: string) => {
    const MAX_IMAGE_SIZE = 3 * 1024 * 1024;

    if (file.size > MAX_IMAGE_SIZE) {
      setError('Upload not possible: the file is more than 3 MB. Please try with a smaller file.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });

      const response = await fetch('/api/admin/images', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          replaceId,
          fileName: file.name,
          contentType: file.type,
          base64,
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);

        if (import.meta.env.DEV) {
          const localUrl = `data:${file.type};base64,${base64}`;
          const saved = products.map(product => {
            if (product.id !== productId) return product;
            if (replaceId) {
              const index = product.imageRecords?.findIndex(image => image.id === replaceId) ?? -1;
              const records = product.imageRecords ? [...product.imageRecords] : [];
              const newRecord = { id: `local-image-${Date.now()}`, url: localUrl, displayOrder: 0 };
              if (index >= 0) records[index] = newRecord;
              else records.push(newRecord);
              return { ...product, images: records.map(image => image.url), imageRecords: records };
            }
            const record = { id: `local-image-${Date.now()}`, url: localUrl, displayOrder: product.images.length };
            return { ...product, images: [...product.images, localUrl], imageRecords: [...(product.imageRecords || []), record] };
          });
          setProducts(saved);
          localStorage.setItem('dhupa-local-products', JSON.stringify(saved));
          window.dispatchEvent(new Event('dhupa-products-updated'));
          setError(replaceId ? 'Image replaced in this browser preview.' : 'Image uploaded in this browser preview.');
          return;
        }

        setError(data?.error || 'Unable to upload image');
        return;
      }

      await load();
      const liveProducts = await fetchProducts();
      const updatedProduct = liveProducts.find(product => product.id === productId);
      if (updatedProduct) setDraft({ ...updatedProduct });
      window.dispatchEvent(new Event('dhupa-products-updated'));
    } catch {
      setError('Unable to read or upload the image');
    } finally {
      setLoading(false);
    }
  };

  const deleteImage = async (productId: string, imageId?: string, url?: string) => {
    if (!window.confirm('Remove this image from the product?')) return;
    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/admin/images', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: imageId, url, productId }),
      });

      if (!response.ok && import.meta.env.DEV) {
        const saved = products.map(product => {
          if (product.id !== productId) return product;
          const records = (product.imageRecords || []).filter(image => {
            if (imageId) return image.id !== imageId;
            return url ? image.url !== url : true;
          });
          return { ...product, images: records.map(image => image.url), imageRecords: records };
        });
        setProducts(saved);
        localStorage.setItem('dhupa-local-products', JSON.stringify(saved));
        window.dispatchEvent(new Event('dhupa-products-updated'));
        setError('Image removed in this browser preview.');
        return;
      }

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError(data?.error || 'Unable to delete image');
        return;
      }

      await load();
      const liveProducts = await fetchProducts();
      const updatedProduct = liveProducts.find(product => product.id === productId);
      if (updatedProduct) setDraft({ ...updatedProduct });
      window.dispatchEvent(new Event('dhupa-products-updated'));
    } catch {
      setError('Unable to connect to the image service');
    } finally {
      setLoading(false);
    }
  };

  if (!authenticated) {
    return (
      <div className="min-h-screen bg-brand-ivory flex items-center justify-center px-6 pt-24">
        <form onSubmit={login} className="w-full max-w-sm border border-brand-charcoal/10 p-8 bg-white">
          <h1 className="text-3xl font-serif mb-6">Admin Login</h1>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Password"
            className="w-full border border-brand-charcoal/20 px-4 py-3 mb-4" />
          {error && <p className="text-red-700 text-sm mb-4">{error}</p>}
          <button disabled={loading} className="w-full bg-brand-charcoal text-white py-3">Sign In</button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-ivory px-6 py-28 md:px-12">
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-10">
          <h1 className="text-4xl font-serif">Admin Panel</h1>
          <button onClick={logout} className="underline text-sm">Logout</button>
        </div>

        {error && <p className="mb-6 text-red-700">{error}</p>}
        {loading && products.length === 0 && <p className="mb-6 text-brand-charcoal/60">Loading products…</p>}

        {!draft.id && (
          <form onSubmit={saveProduct} className="bg-white p-6 mb-10 border border-brand-charcoal/10">
            <h2 className="mb-6 font-serif text-2xl">Create New Product</h2>

            <div className="mb-8">
              <h3 className="mb-4 border-b border-brand-charcoal/10 pb-2 text-xs font-semibold uppercase tracking-[0.18em]">Product identity</h3>
              <div className="grid gap-5 md:grid-cols-2">
                <label className="block">
                  <FieldLabel label="Product Name" help="Customer-facing name. Use a clear style name, for example “Rose Pink Handloom Kurta Set”." required />
                  <input required placeholder="e.g. Rose Pink Handloom Kurta Set" value={draft.title} onChange={e => setDraft({...draft, title: e.target.value})} className="w-full border p-3" />
                </label>
                <label className="block">
                  <FieldLabel label="Product URL" help="Unique URL text derived from the product name. Use lowercase letters and hyphen-separated words." required />
                  <input required placeholder="e.g. rose-pink-handloom-kurta-set" value={draft.slug} onChange={e => setDraft({...draft, slug: e.target.value})} className="w-full border p-3" />
                </label>
                <label className="block">
                  <FieldLabel label="Catalogue / SKU Code" help="Your internal stock code. Use a consistent format so each style and lot can be identified." required />
                  <input required placeholder="e.g. DH-KUR-001" value={draft.sku} onChange={e => setDraft({...draft, sku: e.target.value})} className="w-full border p-3" />
                </label>
                <label className="block">
                  <FieldLabel label="Collection / Category" help="The main department under which this product appears in the shop." required />
                  <select value={draft.category} onChange={e => setDraft({...draft, category: e.target.value as Product['category']})} className="w-full border p-3">
                    <option value="saree">Sarees</option><option value="set-mundu">Set Mundu</option>
                    <option value="kurta-set">Kurta Sets</option><option value="bridal">Bridal</option><option value="accessories">Accessories</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="mb-8">
              <h3 className="mb-4 border-b border-brand-charcoal/10 pb-2 text-xs font-semibold uppercase tracking-[0.18em]">Pricing & availability</h3>
              <div className="grid gap-5 md:grid-cols-3">
                <label className="block">
                  <FieldLabel label="Selling Price" help="The final amount customers pay in Indian Rupees (₹)." required />
                  <input required min="0" type="number" placeholder="0" value={draft.price || ''} onChange={e => setDraft({...draft, price: Number(e.target.value)})} className="w-full border p-3" />
                </label>
                <label className="block">
                  <FieldLabel label="Original / MRP" help="Optional marked price before discount. It will show alongside the selling price when entered." />
                  <input min="0" type="number" placeholder="0" value={draft.originalPrice ?? ''} onChange={e => setDraft({...draft, originalPrice: e.target.value ? Number(e.target.value) : undefined})} className="w-full border p-3" />
                </label>
                <label className="block">
                  <FieldLabel label="Discount Percentage" help="Optional percentage offered. Enter a whole number, for example 20 for 20% off." />
                  <input min="0" max="100" type="number" placeholder="0" value={draft.discountPercent ?? ''} onChange={e => setDraft({...draft, discountPercent: e.target.value ? Number(e.target.value) : undefined})} className="w-full border p-3" />
                </label>
              </div>
              <div className="mt-5 flex flex-wrap gap-6">
                <label className="flex items-center gap-3 text-sm">
                  <input type="checkbox" checked={Boolean(draft.isSoldOut)} onChange={e => setDraft({...draft, isSoldOut: e.target.checked})} />
                  <span><strong>Sold Out</strong><span className="ml-2 text-brand-charcoal/60">Temporarily unavailable</span></span>
                </label>
                <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={Boolean(draft.isNewArrival)} onChange={e => setDraft({...draft, isNewArrival: e.target.checked})} /><span><strong>New Arrival</strong><span className="ml-2 text-brand-charcoal/60">Feature in the latest collection</span></span></label>
                <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={Boolean(draft.isCustom)} onChange={e => setDraft({...draft, isCustom: e.target.checked})} /><span><strong>Made to Measure</strong><span className="ml-2 text-brand-charcoal/60">Requires custom sizing or consultation</span></span></label>
              </div>
            </div>

            <div className="mb-8">
              <h3 className="mb-4 border-b border-brand-charcoal/10 pb-2 text-xs font-semibold uppercase tracking-[0.18em]">Product details</h3>
              <div className="grid gap-5 md:grid-cols-2">
                <label className="block">
                  <FieldLabel label="Fabric & Materials" help="List the fabrics and embellishments, for example “Pure Cotton & Zari” or “Silk Blend”." />
                  <input placeholder="e.g. Pure Cotton & Zari" value={draft.material} onChange={e => setDraft({...draft, material: e.target.value})} className="w-full border p-3" />
                </label>
                <label className="block">
                  <FieldLabel label="Available Sizes" help="Enter sizes separated by commas, for example XS, S, M, L, XL. Use “Free Size” or “Made to Measure” when applicable." />
                  <input placeholder="XS, S, M, L, XL" value={draft.sizes.join(', ')} onChange={e => setDraft({...draft, sizes: e.target.value.split(',').map(size => size.trim()).filter(Boolean)})} className="w-full border p-3" />
                </label>
                <label className="block md:col-span-2">
                  <FieldLabel label="Product Description" help="Describe the look, feel, occasion, fit and key craftsmanship details shown on the product page." required />
                  <textarea required placeholder="Describe the design, fabric, fit, and ideal occasion…" value={draft.description} onChange={e => setDraft({...draft, description: e.target.value})} className="w-full border p-3 min-h-28" />
                </label>
                <label className="block md:col-span-2">
                  <FieldLabel label="Designer’s Note" help="Optional brand story or craftsmanship detail that adds context to the product." />
                  <textarea placeholder="Share the inspiration or artisan/craft story…" value={draft.designerNote} onChange={e => setDraft({...draft, designerNote: e.target.value})} className="w-full border p-3 min-h-24" />
                </label>
              </div>
            </div>

            <div className="mb-8 border-t border-brand-charcoal/10 pt-5">
              <h3 className="mb-2 font-serif text-xl">Product Gallery</h3>
              <p className="mb-4 text-sm text-brand-charcoal/60">Save the product first, then open Edit to upload or replace images.</p>
              <div className="rounded border border-dashed border-brand-charcoal/20 bg-brand-ivory/40 px-4 py-6 text-center text-sm text-brand-charcoal/60">High-quality JPG, PNG, WebP or GIF image · Maximum 3 MB each</div>
            </div>

            <div className="flex gap-3">
              <button disabled={loading} className="bg-brand-charcoal text-white px-6 py-3">Create Product</button>
            </div>
          </form>
        )}

        <div className="space-y-4">
          {products.map(product => (
            <React.Fragment key={product.id}>
              <article className="grid md:grid-cols-[80px_1fr_auto] gap-4 items-center bg-white p-4 border border-brand-charcoal/10">
                <img src={product.images[0]} alt="" className="w-20 h-20 object-cover" />
                <div><h2 className="font-serif text-xl">{product.title}</h2><p className="text-sm">₹{product.price} • {product.category}</p></div>
                <div className="flex flex-wrap gap-3 text-sm">
                  <button onClick={() => editProduct(product)} className="border px-3 py-2">Edit</button>
                  <button onClick={() => deleteProduct(product.id)} className="border border-red-300 text-red-700 px-3 py-2">Delete</button>
                </div>
              </article>

              {draft.id === product.id && (
                <form onSubmit={saveProduct} className="bg-white p-6 border border-brand-charcoal/10 -mt-2">
                  <h2 className="mb-6 font-serif text-2xl">Edit Product</h2>

                  <div className="mb-8">
                    <h3 className="mb-4 border-b border-brand-charcoal/10 pb-2 text-xs font-semibold uppercase tracking-[0.18em]">Product identity</h3>
                    <div className="grid gap-5 md:grid-cols-2">
                      <label className="block"><FieldLabel label="Product Name" help="Customer-facing name. Use a clear style name, for example “Rose Pink Handloom Kurta Set”." required /><input required placeholder="e.g. Rose Pink Handloom Kurta Set" value={draft.title} onChange={e => setDraft({...draft, title: e.target.value})} className="w-full border p-3" /></label>
                      <label className="block"><FieldLabel label="Product URL" help="Unique URL text derived from the product name. Use lowercase letters and hyphen-separated words." required /><input required placeholder="e.g. rose-pink-handloom-kurta-set" value={draft.slug} onChange={e => setDraft({...draft, slug: e.target.value})} className="w-full border p-3" /></label>
                      <label className="block"><FieldLabel label="Catalogue / SKU Code" help="Your internal stock code. Use a consistent format so each style and lot can be identified." required /><input required placeholder="e.g. DH-KUR-001" value={draft.sku} onChange={e => setDraft({...draft, sku: e.target.value})} className="w-full border p-3" /></label>
                      <label className="block"><FieldLabel label="Collection / Category" help="The main department under which this product appears in the shop." required /><select value={draft.category} onChange={e => setDraft({...draft, category: e.target.value as Product['category']})} className="w-full border p-3"><option value="saree">Sarees</option><option value="set-mundu">Set Mundu</option><option value="kurta-set">Kurta Sets</option><option value="bridal">Bridal</option><option value="accessories">Accessories</option></select></label>
                    </div>
                  </div>

                  <div className="mb-8">
                    <h3 className="mb-4 border-b border-brand-charcoal/10 pb-2 text-xs font-semibold uppercase tracking-[0.18em]">Pricing & availability</h3>
                    <div className="grid gap-5 md:grid-cols-3">
                      <label className="block"><FieldLabel label="Selling Price" help="The final amount customers pay in Indian Rupees (₹)." required /><input required min="0" type="number" placeholder="0" value={draft.price || ''} onChange={e => setDraft({...draft, price: Number(e.target.value)})} className="w-full border p-3" /></label>
                      <label className="block"><FieldLabel label="Original / MRP" help="Optional marked price before discount. It will show alongside the selling price when entered." /><input min="0" type="number" placeholder="0" value={draft.originalPrice ?? ''} onChange={e => setDraft({...draft, originalPrice: e.target.value ? Number(e.target.value) : undefined})} className="w-full border p-3" /></label>
                      <label className="block"><FieldLabel label="Discount Percentage" help="Optional percentage offered. Enter a whole number, for example 20 for 20% off." /><input min="0" max="100" type="number" placeholder="0" value={draft.discountPercent ?? ''} onChange={e => setDraft({...draft, discountPercent: e.target.value ? Number(e.target.value) : undefined})} className="w-full border p-3" /></label>
                    </div>
                    <div className="mt-5 flex flex-wrap gap-6">
                      <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={Boolean(draft.isSoldOut)} onChange={e => setDraft({...draft, isSoldOut: e.target.checked})} /><span><strong>Sold Out</strong><span className="ml-2 text-brand-charcoal/60">Temporarily unavailable</span></span></label>
                      <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={Boolean(draft.isNewArrival)} onChange={e => setDraft({...draft, isNewArrival: e.target.checked})} /><span><strong>New Arrival</strong><span className="ml-2 text-brand-charcoal/60">Feature in the latest collection</span></span></label>
                      <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={Boolean(draft.isCustom)} onChange={e => setDraft({...draft, isCustom: e.target.checked})} /><span><strong>Made to Measure</strong><span className="ml-2 text-brand-charcoal/60">Requires custom sizing or consultation</span></span></label>
                    </div>
                  </div>

                  <div className="mb-8">
                    <h3 className="mb-4 border-b border-brand-charcoal/10 pb-2 text-xs font-semibold uppercase tracking-[0.18em]">Product details</h3>
                    <div className="grid gap-5 md:grid-cols-2">
                      <label className="block"><FieldLabel label="Fabric & Materials" help="List the fabrics and embellishments, for example “Pure Cotton & Zari” or “Silk Blend”." /><input placeholder="e.g. Pure Cotton & Zari" value={draft.material} onChange={e => setDraft({...draft, material: e.target.value})} className="w-full border p-3" /></label>
                      <label className="block"><FieldLabel label="Available Sizes" help="Enter sizes separated by commas, for example XS, S, M, L, XL. Use “Free Size” or “Made to Measure” when applicable." /><input placeholder="XS, S, M, L, XL" value={draft.sizes.join(', ')} onChange={e => setDraft({...draft, sizes: e.target.value.split(',').map(size => size.trim()).filter(Boolean)})} className="w-full border p-3" /></label>
                      <label className="block md:col-span-2"><FieldLabel label="Product Description" help="Describe the look, feel, occasion, fit and key craftsmanship details shown on the product page." required /><textarea required placeholder="Describe the design, fabric, fit, and ideal occasion…" value={draft.description} onChange={e => setDraft({...draft, description: e.target.value})} className="w-full border p-3 min-h-28" /></label>
                      <label className="block md:col-span-2"><FieldLabel label="Designer’s Note" help="Optional brand story or craftsmanship detail that adds context to the product." /><textarea placeholder="Share the inspiration or artisan/craft story…" value={draft.designerNote} onChange={e => setDraft({...draft, designerNote: e.target.value})} className="w-full border p-3 min-h-24" /></label>
                    </div>
                  </div>

                  <div className="md:col-span-2 border-t border-brand-charcoal/10 pt-5">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="font-serif text-xl">Product Images</h3>
                      <label title="Files should be less than 3 MB" className="border px-4 py-2 text-sm cursor-pointer">
                        Add Image
                        <input title="Files should be less than 3 MB" type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={e => e.target.files?.[0] && uploadImage(product.id, e.target.files[0])} />
                      </label>
                    </div>
                    <p title="Files should be less than 3 MB" className="text-xs text-brand-charcoal/60 mb-3">Files should be less than 3 MB</p>
                    {(draft.imageRecords || draft.images.map((url, index) => ({ id: `legacy-${index}`, url, displayOrder: index })).filter(image => Boolean(image.url))).length > 0 ? (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                        {(draft.imageRecords || draft.images.map((url, index) => ({ id: `legacy-${index}`, url, displayOrder: index })).filter(image => Boolean(image.url))).map((image, index) => (
                          <div key={image.id || `${image.url}-${index}`} className="border border-brand-charcoal/10 p-2">
                            <img src={image.url} alt={`${draft.title} ${index + 1}`} className="w-full h-36 object-cover mb-2" />
                            <div className="flex gap-2">
                              <label title="Files should be less than 3 MB" className="flex-1 text-center text-xs border px-2 py-2 cursor-pointer">
                                Replace
                                <input title="Files should be less than 3 MB" type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={e => e.target.files?.[0] && uploadImage(product.id, e.target.files[0], image.id.startsWith('legacy-') ? undefined : image.id)} />
                              </label>
                              <button type="button" disabled={loading} onClick={() => deleteImage(product.id, image.id.startsWith('legacy-') ? undefined : image.id, image.url)} className="text-xs border border-red-300 text-red-700 px-2 py-2">Remove</button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-brand-charcoal/60">No images added yet.</p>
                    )}
                  </div>
                  <div className="md:col-span-2 flex gap-3">
                    <button disabled={loading} className="bg-brand-charcoal text-white px-6 py-3">Save Changes</button>
                    <button type="button" onClick={() => setDraft(emptyProduct)} className="border px-6 py-3">Cancel</button>
                  </div>
                </form>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>
    </div>
  );
};
