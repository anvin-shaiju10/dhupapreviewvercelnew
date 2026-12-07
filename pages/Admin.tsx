import React, { useEffect, useState } from 'react';
import { Product } from '../types';
import { fetchProducts } from '../lib/productsApi';

const emptyProduct: Omit<Product, 'id'> = {
  slug: '', sku: '', title: '', price: 0, category: 'kurta-set', images: [],
  material: '', sizes: [], description: '', designerNote: '', isSoldOut: false,
};

export const Admin: React.FC = () => {
  const [authenticated, setAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [draft, setDraft] = useState<(Omit<Product, 'id'> & { id?: string })>(emptyProduct);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setProducts(await fetchProducts());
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
    const response = await fetch('/api/admin/products', {
      method: draft.id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(draft),
    });
    setLoading(false);
    if (!response.ok) {
      const data = await response.json();
      setError(data.error || 'Unable to save product');
      return;
    }
    setDraft(emptyProduct);
    await load();
  };

  const editProduct = (product: Product) => setDraft({ ...product });

  const deleteProduct = async (id: string) => {
    if (!window.confirm('Delete this product and its image records?')) return;
    await fetch(`/api/admin/products?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await load();
  };

  const uploadImage = async (productId: string, file: File) => {
    setLoading(true);
    setError('');
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });

    const response = await fetch('/api/admin/images', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId, fileName: file.name, contentType: file.type, base64, displayOrder: 0 }),
    });
    setLoading(false);
    if (!response.ok) {
      const data = await response.json();
      setError(data.error || 'Unable to upload image');
      return;
    }
    await load();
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

        {!draft.id && (
          <form onSubmit={saveProduct} className="grid md:grid-cols-2 gap-4 bg-white p-6 mb-10 border border-brand-charcoal/10">
            <input required placeholder="Title" value={draft.title} onChange={e => setDraft({...draft, title: e.target.value})} className="border p-3" />
            <input required placeholder="Slug" value={draft.slug} onChange={e => setDraft({...draft, slug: e.target.value})} className="border p-3" />
            <input required placeholder="SKU" value={draft.sku} onChange={e => setDraft({...draft, sku: e.target.value})} className="border p-3" />
            <input required type="number" placeholder="Price" value={draft.price} onChange={e => setDraft({...draft, price: Number(e.target.value)})} className="border p-3" />
            <select value={draft.category} onChange={e => setDraft({...draft, category: e.target.value as Product['category']})} className="border p-3">
              <option value="saree">Saree</option><option value="set-mundu">Set Mundu</option>
              <option value="kurta-set">Kurta Set</option><option value="bridal">Bridal</option><option value="accessories">Accessories</option>
            </select>
            <label className="flex items-center gap-3"><input type="checkbox" checked={Boolean(draft.isSoldOut)} onChange={e => setDraft({...draft, isSoldOut: e.target.checked})} /> Sold out</label>
            <textarea placeholder="Description" value={draft.description} onChange={e => setDraft({...draft, description: e.target.value})} className="border p-3 md:col-span-2 min-h-24" />
            <div className="md:col-span-2 flex gap-3">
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
                  <label className="border px-3 py-2 cursor-pointer">Upload image<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={e => e.target.files?.[0] && uploadImage(product.id, e.target.files[0])} /></label>
                  <button onClick={() => editProduct(product)} className="border px-3 py-2">Edit</button>
                  <button onClick={() => deleteProduct(product.id)} className="border border-red-300 text-red-700 px-3 py-2">Delete</button>
                </div>
              </article>

              {draft.id === product.id && (
                <form onSubmit={saveProduct} className="grid md:grid-cols-2 gap-4 bg-white p-6 border border-brand-charcoal/10 -mt-2">
                  <input required placeholder="Title" value={draft.title} onChange={e => setDraft({...draft, title: e.target.value})} className="border p-3" />
                  <input required placeholder="Slug" value={draft.slug} onChange={e => setDraft({...draft, slug: e.target.value})} className="border p-3" />
                  <input required placeholder="SKU" value={draft.sku} onChange={e => setDraft({...draft, sku: e.target.value})} className="border p-3" />
                  <input required type="number" placeholder="Price" value={draft.price} onChange={e => setDraft({...draft, price: Number(e.target.value)})} className="border p-3" />
                  <select value={draft.category} onChange={e => setDraft({...draft, category: e.target.value as Product['category']})} className="border p-3">
                    <option value="saree">Saree</option><option value="set-mundu">Set Mundu</option>
                    <option value="kurta-set">Kurta Set</option><option value="bridal">Bridal</option><option value="accessories">Accessories</option>
                  </select>
                  <label className="flex items-center gap-3"><input type="checkbox" checked={Boolean(draft.isSoldOut)} onChange={e => setDraft({...draft, isSoldOut: e.target.checked})} /> Sold out</label>
                  <textarea placeholder="Description" value={draft.description} onChange={e => setDraft({...draft, description: e.target.value})} className="border p-3 md:col-span-2 min-h-24" />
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
