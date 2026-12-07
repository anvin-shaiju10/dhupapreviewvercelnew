import React, { createContext, useContext, useEffect, useState } from 'react';
import { Product } from '../types';
import { fetchProducts } from '../lib/productsApi';

interface ProductsContextValue {
  products: Product[];
  loading: boolean;
}

const ProductsContext = createContext<ProductsContextValue>({ products: [], loading: true });

export const ProductsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const reload = () => {
      try {
        const cached = localStorage.getItem('dhupa-cached-live-products');
        if (cached) {
          const value = JSON.parse(cached);
          if (Array.isArray(value) && value.length > 0) {
            setProducts(value);
            setLoading(false);
          }
        }
      } catch {
        // Ignore invalid cached data.
      }

      setLoading(true);
      fetchProducts().then(value => {
        setProducts(value);
        setLoading(false);
        try { localStorage.setItem('dhupa-cached-live-products', JSON.stringify(value)); } catch {}
      });
    };

    reload();
    window.addEventListener('dhupa-products-updated', reload);
    window.addEventListener('storage', reload);

    return () => {
      window.removeEventListener('dhupa-products-updated', reload);
      window.removeEventListener('storage', reload);
    };
  }, []);

  return (
    <ProductsContext.Provider value={{ products, loading }}>
      {children}
    </ProductsContext.Provider>
  );
};

export const useProducts = () => useContext(ProductsContext);
