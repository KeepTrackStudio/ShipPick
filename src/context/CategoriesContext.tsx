import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Category } from '../lib/types';
import { supabase } from '../lib/supabase';

interface CategoriesContextValue {
  categories: Category[];
  activeCategories: Category[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

const CategoriesContext = createContext<CategoriesContextValue | null>(null);

export function CategoriesProvider({ children }: { children: ReactNode }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('categories')
      .select('id, slug, name, sort_order, is_active')
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });
    if (err) {
      setError('카테고리를 불러오지 못했어요.');
      setLoading(false);
      return;
    }
    setCategories((data as Category[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const activeCategories = useMemo(() => categories.filter((c) => c.is_active), [categories]);

  const value = useMemo<CategoriesContextValue>(
    () => ({ categories, activeCategories, loading, error, reload }),
    [categories, activeCategories, loading, error, reload],
  );

  return <CategoriesContext.Provider value={value}>{children}</CategoriesContext.Provider>;
}

export function useCategories(): CategoriesContextValue {
  const ctx = useContext(CategoriesContext);
  if (!ctx) throw new Error('useCategories must be used inside CategoriesProvider');
  return ctx;
}
