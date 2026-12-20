import { useCallback, useEffect, useState } from 'react';
import { ErrorBanner } from '../../components/EmptyState';
import { PageLoading } from '../../components/Spinner';
import { RefreshIcon } from '../../components/icons';
import { supabase } from '../../lib/supabase';
import type { AdminStats } from '../../lib/types';
import { formatNumber } from '../../lib/utils';

function StatCard({ label, value, hint }: { label: string; value: number | undefined; hint?: string }) {
  return (
    <div className="stat-card">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value === undefined ? '-' : formatNumber(value)}</span>
      {hint ? <span className="stat-hint">{hint}</span> : null}
    </div>
  );
}

export function StatsTab() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase.rpc('admin_stats');
    if (err) {
      setError('통계를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
    } else {
      setStats((data ?? null) as AdminStats | null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <PageLoading label="통계를 불러오는 중…" />;
  if (error) return <ErrorBanner message={error} onRetry={() => void load()} />;
  if (!stats) return <ErrorBanner message="통계 데이터가 비어 있어요." onRetry={() => void load()} />;

  return (
    <div>
      <div className="admin-section-head admin-section-head--row">
        <div>
          <h2>통계</h2>
          <p className="muted-text">날짜 기준은 한국 시간(KST)이고, 같은 방문자의 하루 중복 조회·클릭은 한 번만 집계돼요.</p>
        </div>
        <button type="button" className="btn btn-sm btn-outline" onClick={() => void load()}>
          <RefreshIcon size={15} />
          새로고침
        </button>
      </div>

      <h3 className="stat-group-title">서비스 현황</h3>
      <div className="stat-grid">
        <StatCard label="전체 서비스" value={stats.services_total} />
        <StatCard label="승인 대기" value={stats.services_pending} />
        <StatCard label="공개 중" value={stats.services_approved} />
        <StatCard label="반려" value={stats.services_rejected} />
        <StatCard label="비공개" value={stats.services_hidden} />
      </div>

      <h3 className="stat-group-title">누적 활동</h3>
      <div className="stat-grid">
        <StatCard label="좋아요 합계" value={stats.likes_total} />
        <StatCard label="조회 합계" value={stats.views_total} />
        <StatCard label="클릭 합계" value={stats.clicks_total} />
      </div>

      <h3 className="stat-group-title">오늘 (KST)</h3>
      <div className="stat-grid">
        <StatCard label="오늘 방문자" value={stats.visitors_today} />
        <StatCard label="오늘 조회" value={stats.views_today} />
        <StatCard label="오늘 클릭" value={stats.clicks_today} />
      </div>

      <h3 className="stat-group-title">운영</h3>
      <div className="stat-grid">
        <StatCard label="전체 방문자" value={stats.visitors_total} hint="고유 방문자 기준" />
        <StatCard label="신고 접수" value={stats.reports_open} hint="처리 대기 중" />
        <StatCard label="가입자 수" value={stats.users_total} hint="Google 로그인 계정" />
      </div>
    </div>
  );
}
