import { Link, useSearchParams } from 'react-router-dom';
import { LoginGate } from '../../components/LoginGate';
import { PageLoading } from '../../components/Spinner';
import { useAuth } from '../../context/AuthContext';
import { usePageTitle } from '../../lib/hooks';
import { PendingTab } from './PendingTab';
import { ServicesTab } from './ServicesTab';
import { ReportsTab } from './ReportsTab';
import { CategoriesTab } from './CategoriesTab';
import { StatsTab } from './StatsTab';

const TABS = [
  { key: 'pending', label: '승인 대기' },
  { key: 'services', label: '전체 서비스' },
  { key: 'reports', label: '신고' },
  { key: 'categories', label: '카테고리' },
  { key: 'stats', label: '통계' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

function isTabKey(value: string | null): value is TabKey {
  return TABS.some((t) => t.key === value);
}

export function AdminPage() {
  usePageTitle('관리자 — ShipPick');
  const { user, loading: authLoading, isAdmin, adminLoading } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab: TabKey = isTabKey(tabParam) ? tabParam : 'pending';

  function selectTab(key: TabKey) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (key === 'pending') next.delete('tab');
        else next.set('tab', key);
        return next;
      },
      { replace: true },
    );
  }

  if (authLoading) {
    return (
      <div className="container page">
        <PageLoading label="로그인 상태를 확인하는 중…" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="container page">
        <LoginGate
          title="관리자 페이지는 로그인이 필요해요"
          description="ShipPick 관리자 계정으로 Google 로그인해 주세요."
          returnTo="/admin"
        />
      </div>
    );
  }

  if (adminLoading) {
    return (
      <div className="container page">
        <PageLoading label="관리자 권한을 확인하는 중…" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="container page">
        <section className="gate card">
          <p className="eyebrow">RESTRICTED</p>
          <h1>접근할 수 없는 페이지예요</h1>
          <p className="gate-desc">
            이 페이지는 ShipPick 관리자만 볼 수 있어요. 관리자 권한이 필요하다면 운영자에게 문의해 주세요.
          </p>
          <div className="callback-actions">
            <Link to="/" className="btn btn-primary">
              홈으로
            </Link>
            <Link to="/me" className="btn btn-outline">
              내 대시보드
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="container page admin-page">
      <header className="page-head">
        <p className="eyebrow">ADMIN</p>
        <h1>관리자</h1>
        <p className="page-sub">서비스 승인과 신고, 카테고리와 통계를 관리해요.</p>
      </header>

      <div className="admin-tabs" role="tablist" aria-label="관리자 메뉴">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            id={`admin-tab-${tab.key}`}
            aria-selected={activeTab === tab.key}
            aria-controls={`admin-panel-${tab.key}`}
            className={`admin-tab${activeTab === tab.key ? ' is-active' : ''}`}
            onClick={() => selectTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        className="admin-panel"
        role="tabpanel"
        id={`admin-panel-${activeTab}`}
        aria-labelledby={`admin-tab-${activeTab}`}
      >
        {activeTab === 'pending' ? <PendingTab /> : null}
        {activeTab === 'services' ? <ServicesTab /> : null}
        {activeTab === 'reports' ? <ReportsTab /> : null}
        {activeTab === 'categories' ? <CategoriesTab /> : null}
        {activeTab === 'stats' ? <StatsTab /> : null}
      </div>
    </div>
  );
}
