import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CardGridSkeleton, ServiceCard } from '../components/ServiceCard';
import { EmptyState, ErrorBanner } from '../components/EmptyState';
import { SearchIcon, XIcon } from '../components/icons';
import { useCategories } from '../context/CategoriesContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import type { BrowseSort, ServiceWithCategory } from '../lib/types';
import { buildSearchOrFilter, formatNumber } from '../lib/utils';
import { usePageTitle } from '../lib/hooks';

const SERVICE_SELECT = '*, category:categories(id, slug, name)';
const PAGE_SIZE = 24;

export function BrowsePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeCategories, loading: categoriesLoading } = useCategories();
  const { showToast } = useToast();

  const qParam = (searchParams.get('q') ?? '').trim();
  const categoryParam = searchParams.get('category') ?? '';
  const sortParam: BrowseSort = searchParams.get('sort') === 'popular' ? 'popular' : 'latest';

  const selectedCategory = activeCategories.find((c) => c.slug === categoryParam) ?? null;
  const categoryInvalid = Boolean(categoryParam) && !categoriesLoading && !selectedCategory;

  usePageTitle(
    selectedCategory
      ? `${selectedCategory.name} — ShipPick`
      : qParam
        ? `“${qParam}” 검색 — ShipPick`
        : '서비스 탐색 — ShipPick',
  );

  const [searchInput, setSearchInput] = useState(qParam);
  const [items, setItems] = useState<ServiceWithCategory[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const updateParams = useCallback(
    (patch: Record<string, string | null>, replace = false) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [key, value] of Object.entries(patch)) {
            if (!value || (key === 'sort' && value === 'latest')) next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace },
      );
    },
    [setSearchParams],
  );

  // Keep the input in sync when the URL changes from elsewhere (header, footer, back button).
  useEffect(() => {
    setSearchInput(qParam);
  }, [qParam]);

  // Debounce typing into the ?q= query parameter.
  useEffect(() => {
    const next = searchInput.trim();
    if (next === qParam) return undefined;
    const timer = window.setTimeout(() => {
      updateParams({ q: next || null }, true);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput, qParam, updateParams]);

  useEffect(() => {
    let cancelled = false;

    if (categoryParam && categoriesLoading) {
      setLoading(true);
      return undefined;
    }
    if (categoryInvalid) {
      setItems([]);
      setTotal(0);
      setError(null);
      setLoading(false);
      return undefined;
    }

    async function run() {
      setLoading(true);
      setError(null);
      let query = supabase
        .from('services')
        .select(SERVICE_SELECT, { count: 'exact' })
        .eq('status', 'approved');
      if (selectedCategory) query = query.eq('category_id', selectedCategory.id);
      const orFilter = buildSearchOrFilter(qParam);
      if (orFilter) query = query.or(orFilter);
      query =
        sortParam === 'popular'
          ? query
              .order('likes_count', { ascending: false })
              .order('views_count', { ascending: false })
              .order('created_at', { ascending: false })
          : query.order('created_at', { ascending: false });

      const { data, error: err, count } = await query.range(0, PAGE_SIZE - 1);
      if (cancelled) return;
      if (err) {
        setError('서비스를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
        setItems([]);
        setTotal(0);
      } else {
        setItems((data ?? []) as ServiceWithCategory[]);
        setTotal(count ?? 0);
      }
      setLoading(false);
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [qParam, categoryParam, sortParam, categoriesLoading, selectedCategory, categoryInvalid, reloadTick]);

  async function loadMore() {
    if (loadingMore || loading) return;
    setLoadingMore(true);
    try {
      let query = supabase
        .from('services')
        .select(SERVICE_SELECT, { count: 'exact' })
        .eq('status', 'approved');
      if (selectedCategory) query = query.eq('category_id', selectedCategory.id);
      const orFilter = buildSearchOrFilter(qParam);
      if (orFilter) query = query.or(orFilter);
      query =
        sortParam === 'popular'
          ? query
              .order('likes_count', { ascending: false })
              .order('views_count', { ascending: false })
              .order('created_at', { ascending: false })
          : query.order('created_at', { ascending: false });
      const from = items.length;
      const { data, error: err, count } = await query.range(from, from + PAGE_SIZE - 1);
      if (err) throw err;
      setItems((prev) => [...prev, ...((data ?? []) as ServiceWithCategory[])]);
      if (typeof count === 'number') setTotal(count);
    } catch {
      showToast('서비스를 더 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      setLoadingMore(false);
    }
  }

  function handleSearchSubmit(event: FormEvent) {
    event.preventDefault();
    updateParams({ q: searchInput.trim() || null });
  }

  function resetFilters() {
    setSearchInput('');
    updateParams({ q: null, category: null, sort: null });
  }

  const hasFilter = Boolean(qParam || categoryParam);

  return (
    <div className="container page browse-page">
      <header className="page-head">
        <p className="eyebrow">BROWSE</p>
        <h1>서비스 탐색</h1>
        <p className="page-sub">공개된 서비스를 검색하고 카테고리로 골라보세요.</p>
      </header>

      <div className="browse-controls">
        <form className="browse-search" role="search" onSubmit={handleSearchSubmit}>
          <SearchIcon size={18} className="search-icon" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="이름, 한 줄 소개, 설명으로 검색"
            aria-label="서비스 검색"
          />
          {searchInput ? (
            <button
              type="button"
              className="icon-btn search-clear"
              aria-label="검색어 지우기"
              onClick={() => {
                setSearchInput('');
                updateParams({ q: null }, true);
              }}
            >
              <XIcon size={16} />
            </button>
          ) : null}
        </form>

        <div className="browse-filters">
          <label className="select-wrap">
            <span className="sr-only">카테고리</span>
            <select
              className="select"
              value={selectedCategory ? categoryParam : ''}
              onChange={(e) => updateParams({ category: e.target.value || null })}
            >
              <option value="">모든 카테고리</option>
              {activeCategories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>

          <div className="segmented" role="group" aria-label="정렬">
            <button
              type="button"
              className={sortParam === 'latest' ? 'is-active' : ''}
              aria-pressed={sortParam === 'latest'}
              onClick={() => updateParams({ sort: 'latest' })}
            >
              최신순
            </button>
            <button
              type="button"
              className={sortParam === 'popular' ? 'is-active' : ''}
              aria-pressed={sortParam === 'popular'}
              onClick={() => updateParams({ sort: 'popular' })}
            >
              인기순
            </button>
          </div>
        </div>
      </div>

      <div className="browse-meta" aria-live="polite">
        {loading ? (
          '불러오는 중…'
        ) : (
          <>
            총 <strong>{formatNumber(total)}</strong>개의 서비스
            {selectedCategory ? ` · ${selectedCategory.name}` : ''}
            {qParam ? ` · “${qParam}” 검색 결과` : ''}
          </>
        )}
      </div>

      {error ? <ErrorBanner message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : !error && items.length === 0 ? (
        hasFilter || categoryInvalid ? (
          <EmptyState
            title="조건에 맞는 서비스가 없어요"
            description={
              categoryInvalid
                ? '요청한 카테고리를 찾을 수 없어요. 다른 카테고리를 선택해 보세요.'
                : '검색어를 바꾸거나 필터를 초기화해 다시 찾아보세요.'
            }
            action={
              <button type="button" className="btn btn-outline" onClick={resetFilters}>
                필터 초기화
              </button>
            }
          />
        ) : (
          <EmptyState
            title="아직 공개된 서비스가 없어요"
            description="첫 번째 서비스를 등록해 보세요. 등록과 이용은 무료예요."
            action={
              <Link to="/submit" className="btn btn-coral">
                내 서비스 등록하기
              </Link>
            }
          />
        )
      ) : !error ? (
        <>
          <div className="card-grid">
            {items.map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </div>
          {items.length < total ? (
            <div className="load-more">
              <button type="button" className="btn btn-outline" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? '불러오는 중…' : `더 보기 (${formatNumber(items.length)} / ${formatNumber(total)})`}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
