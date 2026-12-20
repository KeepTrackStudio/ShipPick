import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CardGridSkeleton, ServiceCard } from '../components/ServiceCard';
import { ServiceLogo } from '../components/ServiceLogo';
import { EmptyState, ErrorBanner } from '../components/EmptyState';
import { ArrowRightIcon, SearchIcon } from '../components/icons';
import { useCategories } from '../context/CategoriesContext';
import { supabase } from '../lib/supabase';
import type { ServiceWithCategory } from '../lib/types';
import { DEFAULT_DOCUMENT_TITLE } from '../lib/utils';
import { usePageTitle } from '../lib/hooks';

const SERVICE_SELECT = '*, category:categories(id, slug, name)';
const SECTION_LIMIT = 6;

interface HomeData {
  likes: ServiceWithCategory[];
  recent: ServiceWithCategory[];
  views: ServiceWithCategory[];
}

export function HomePage() {
  usePageTitle(DEFAULT_DOCUMENT_TITLE);
  const navigate = useNavigate();
  const { activeCategories } = useCategories();

  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [catInitialized, setCatInitialized] = useState(false);
  const [catCounts, setCatCounts] = useState<Record<number, number>>({});
  const [catServices, setCatServices] = useState<ServiceWithCategory[]>([]);
  const [catLoading, setCatLoading] = useState(true);
  const [catError, setCatError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const base = () => supabase.from('services').select(SERVICE_SELECT).eq('status', 'approved');
      const [likesRes, recentRes, viewsRes, idsRes] = await Promise.all([
        base()
          .order('likes_count', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(SECTION_LIMIT),
        base().order('created_at', { ascending: false }).limit(SECTION_LIMIT),
        base()
          .order('views_count', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(SECTION_LIMIT),
        supabase.from('services').select('category_id').eq('status', 'approved').limit(1000),
      ]);

      const firstError = likesRes.error || recentRes.error || viewsRes.error;
      if (firstError) throw firstError;

      const counts: Record<number, number> = {};
      if (!idsRes.error && idsRes.data) {
        for (const row of idsRes.data as { category_id: number }[]) {
          counts[row.category_id] = (counts[row.category_id] ?? 0) + 1;
        }
      }
      setCatCounts(counts);
      setData({
        likes: (likesRes.data ?? []) as ServiceWithCategory[],
        recent: (recentRes.data ?? []) as ServiceWithCategory[],
        views: (viewsRes.data ?? []) as ServiceWithCategory[],
      });
    } catch {
      setError('서비스를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Pick the first category that actually has services, otherwise show all.
  useEffect(() => {
    if (catInitialized || activeCategories.length === 0) return;
    const firstWithServices = activeCategories.find((c) => (catCounts[c.id] ?? 0) > 0);
    setSelectedCat(firstWithServices ? String(firstWithServices.id) : 'all');
    setCatInitialized(true);
  }, [activeCategories, catCounts, catInitialized]);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setCatLoading(true);
      setCatError(null);
      let query = supabase.from('services').select(SERVICE_SELECT).eq('status', 'approved');
      if (selectedCat !== 'all') query = query.eq('category_id', Number(selectedCat));
      const { data: rows, error: err } = await query
        .order('created_at', { ascending: false })
        .limit(SECTION_LIMIT);
      if (cancelled) return;
      if (err) {
        setCatError('카테고리별 서비스를 불러오지 못했어요.');
        setCatServices([]);
      } else {
        setCatServices((rows ?? []) as ServiceWithCategory[]);
      }
      setCatLoading(false);
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [selectedCat]);

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    const q = search.trim();
    navigate(q ? `/browse?q=${encodeURIComponent(q)}` : '/browse');
  }

  const hasAny = data ? data.recent.length > 0 : false;
  const selectedCategory = activeCategories.find((c) => String(c.id) === selectedCat) ?? null;
  const categoryBrowseHref = selectedCategory
    ? `/browse?category=${encodeURIComponent(selectedCategory.slug)}`
    : '/browse';

  return (
    <div className="home">
      <section className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <p className="eyebrow">
              <span className="eyebrow-mark" aria-hidden="true" />
              SERVICE DISCOVERY BOARD · KOREA
            </p>
            <h1>
              세상에 아직 알려지지 않은
              <br />
              좋은 서비스를 발견하세요.
            </h1>
            <p className="hero-sub">
              1인 개발자부터 작은 스타트업까지, 새로운 서비스와 아이디어가 모이는 공간.
            </p>
            <p className="hero-promo">
              <span className="hero-promo-dot" aria-hidden="true" />
              12월 31일까지 서비스 등록 무료
            </p>
            <div className="hero-cta">
              <Link to="/browse" className="btn btn-primary btn-lg">
                서비스 둘러보기
                <ArrowRightIcon size={18} />
              </Link>
              <Link to="/submit" className="btn btn-outline btn-lg">
                내 서비스 등록하기
              </Link>
            </div>
            <form className="hero-search" role="search" onSubmit={handleSearch}>
              <SearchIcon size={18} className="search-icon" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="서비스 이름이나 키워드로 검색"
                aria-label="서비스 검색"
              />
              <button type="submit" className="btn btn-primary">
                검색
              </button>
            </form>
          </div>

          <aside className="hero-board" aria-label="최근 등록된 서비스">
            <div className="hero-board-head">
              <span className="eyebrow eyebrow--plain">JUST SHIPPED</span>
              <Link to="/browse" className="text-link">
                전체 보기
                <ArrowRightIcon size={14} />
              </Link>
            </div>
            {loading ? (
              <div className="hero-board-skel" aria-hidden="true">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="mini-item-skel">
                    <span className="skeleton skeleton-tile" />
                    <span className="mini-item-skel-lines">
                      <span className="skeleton skeleton-line" />
                      <span className="skeleton skeleton-line skeleton-line--short" />
                    </span>
                  </div>
                ))}
              </div>
            ) : data && data.recent.length > 0 ? (
              <ul className="mini-list">
                {data.recent.slice(0, 3).map((service) => (
                  <li key={service.id}>
                    <Link to={`/s/${service.slug}`} className="mini-item">
                      <ServiceLogo name={service.name} logoUrl={service.logo_url} size={40} />
                      <span className="mini-text">
                        <strong>{service.name}</strong>
                        <span>{service.tagline}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="hero-board-empty">
                <p>
                  아직 공개된 서비스가 없어요.
                  <br />
                  첫 번째 서비스를 등록해 보세요.
                </p>
                <Link to="/submit" className="btn btn-sm btn-outline">
                  내 서비스 등록하기
                </Link>
              </div>
            )}
            <p className="hero-board-foot">모든 서비스는 운영자 확인 후 공개돼요.</p>
          </aside>
        </div>
      </section>

      <div className="container home-body">
        {error ? <ErrorBanner message={error} onRetry={() => void load()} /> : null}

        {loading ? (
          <div aria-hidden="true">
            {Array.from({ length: 3 }).map((_, i) => (
              <section className="section" key={i}>
                <div className="skeleton skeleton-heading" />
                <CardGridSkeleton count={3} />
              </section>
            ))}
          </div>
        ) : !error && data && !hasAny ? (
          <section className="section">
            <EmptyState
              title="아직 보드가 비어 있어요"
              description="첫 번째 서비스를 등록하면 이곳에서 소개해 드릴게요. 등록은 무료이고, Google 계정으로 로그인하면 바로 시작할 수 있어요."
              action={
                <>
                  <Link to="/submit" className="btn btn-coral">
                    내 서비스 등록하기
                  </Link>
                  <Link to="/browse" className="btn btn-outline">
                    서비스 둘러보기
                  </Link>
                </>
              }
            />
          </section>
        ) : data ? (
          <>
            <section className="section" aria-labelledby="home-trending">
              <div className="section-head">
                <div>
                  <p className="eyebrow">TRENDING TODAY</p>
                  <h2 id="home-trending">오늘의 인기 서비스</h2>
                  <p className="section-sub">지금 가장 많은 좋아요를 받고 있는 서비스예요.</p>
                </div>
                <Link to="/browse?sort=popular" className="text-link">
                  더 보기
                  <ArrowRightIcon size={14} />
                </Link>
              </div>
              {data.likes.length > 0 ? (
                <div className="card-grid">
                  {data.likes.map((service) => (
                    <ServiceCard key={service.id} service={service} />
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="아직 인기 서비스가 없어요"
                  description="서비스가 공개되고 좋아요를 받으면 이곳에 모여요."
                />
              )}
            </section>

            <section className="section" aria-labelledby="home-new">
              <div className="section-head">
                <div>
                  <p className="eyebrow">JUST SHIPPED</p>
                  <h2 id="home-new">신규 등록 서비스</h2>
                  <p className="section-sub">막 공개된 따끈따끈한 서비스를 가장 먼저 만나보세요.</p>
                </div>
                <Link to="/browse" className="text-link">
                  더 보기
                  <ArrowRightIcon size={14} />
                </Link>
              </div>
              <div className="card-grid">
                {data.recent.map((service) => (
                  <ServiceCard key={service.id} service={service} />
                ))}
              </div>
            </section>

            <section className="section" aria-labelledby="home-popular">
              <div className="section-head">
                <div>
                  <p className="eyebrow">MOST VIEWED</p>
                  <h2 id="home-popular">전체 인기 서비스</h2>
                  <p className="section-sub">방문자들이 가장 많이 둘러본 서비스예요.</p>
                </div>
                <Link to="/browse" className="text-link">
                  더 보기
                  <ArrowRightIcon size={14} />
                </Link>
              </div>
              <div className="card-grid">
                {data.views.map((service) => (
                  <ServiceCard key={service.id} service={service} />
                ))}
              </div>
            </section>

            <section className="section" aria-labelledby="home-category">
              <div className="section-head">
                <div>
                  <p className="eyebrow">BY CATEGORY</p>
                  <h2 id="home-category">카테고리별 서비스</h2>
                  <p className="section-sub">관심 있는 분야를 골라 둘러보세요.</p>
                </div>
                <Link to={categoryBrowseHref} className="text-link">
                  카테고리 전체 보기
                  <ArrowRightIcon size={14} />
                </Link>
              </div>
              <div className="chip-row" role="tablist" aria-label="카테고리 선택">
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedCat === 'all'}
                  className={`chip-btn${selectedCat === 'all' ? ' is-active' : ''}`}
                  onClick={() => setSelectedCat('all')}
                >
                  전체
                </button>
                {activeCategories.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    role="tab"
                    aria-selected={selectedCat === String(category.id)}
                    className={`chip-btn${selectedCat === String(category.id) ? ' is-active' : ''}`}
                    onClick={() => setSelectedCat(String(category.id))}
                  >
                    {category.name}
                    {catCounts[category.id] ? <span className="chip-count">{catCounts[category.id]}</span> : null}
                  </button>
                ))}
              </div>
              <div className="category-results">
                {catLoading ? (
                  <CardGridSkeleton count={3} />
                ) : catError ? (
                  <ErrorBanner message={catError} />
                ) : catServices.length > 0 ? (
                  <div className="card-grid">
                    {catServices.map((service) => (
                      <ServiceCard key={service.id} service={service} />
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    title="이 카테고리에는 아직 공개된 서비스가 없어요"
                    description="혹시 이 분야의 서비스를 만들고 있다면, 가장 먼저 소개해 보세요."
                    action={
                      <Link to="/submit" className="btn btn-outline">
                        내 서비스 등록하기
                      </Link>
                    }
                  />
                )}
              </div>
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
