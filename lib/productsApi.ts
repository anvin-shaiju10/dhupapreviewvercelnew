import { Product } from '../types';
import { PRODUCTS as fallbackProducts } from '../data/mockProducts';

export async function fetchProducts(): Promise<Product[]> {
  let liveProducts: Product[] | null = null;

  try {
    const response = await fetch('/api/products', { cache: 'no-store' });
    if (!response.ok) throw new Error('Unable to load live products');
    const data = await response.json();
    if (Array.isArray(data) && data.length > 0) liveProducts = data;
  } catch {
    // Continue to browser-local preview data only if the live API is unavailable.
  }

  if (liveProducts) return liveProducts;

  try {
    const localJson = localStorage.getItem('dhupa-local-products');
    if (localJson) {
      const localProducts = JSON.parse(localJson) as Product[];
      if (Array.isArray(localProducts) && localProducts.length > 0) return localProducts;
    }
  } catch {
    // Ignore invalid browser preview data.
  }

  return fallbackProducts;
}
