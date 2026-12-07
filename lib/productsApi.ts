import { Product } from '../types';
import { PRODUCTS as fallbackProducts } from '../data/mockProducts';

export async function fetchProducts(): Promise<Product[]> {
  try {
    const response = await fetch('/api/products', { cache: 'no-store' });
    if (!response.ok) throw new Error('Unable to load live products');
    const data = await response.json();
    if (Array.isArray(data) && data.length > 0) return data;
  } catch {
    // Keep the existing catalog available during a database outage or local preview.
  }
  return fallbackProducts;
}
