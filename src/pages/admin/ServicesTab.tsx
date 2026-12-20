import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorBanner } from '../../components/EmptyState';
import { Modal } from '../../components/Modal';
import { ServiceLogo } from '../../components/ServiceLogo';
import { StatusBadge } from '../../components/StatusBadge';
import { PageLoading } from '../../components/Spinner';
import { SearchIcon } from '../../components/icons';
import { useToast } from '../../context/ToastContext';
import { supabase } from '../../lib/supabase';
import type { ServiceStatus, ServiceWithCategory } from '../../lib/types';
import { displayUrl, formatDate, formatNumber } from '../../lib/utils';

const SERVICE_SELECT = '*, category:categories(id, slug, name)';

const STATUS_FILTERS: { value: 'all' | ServiceStatus; label: string }[] = [
  { value: 'all', label: '모든 상태' },
  { value: 'pending', label: '승인 대기' },
  { value: 'approved', label: '공개 중' },
  { value: 'rejected', label: '반려' },
  { value: 'hidden', label: '비공개' },
];

export function ServicesTab() {
  const { showToast } = useToast();
  const [services, setServices] = useState<ServiceWithCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ServiceStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ServiceWithCategory | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('services')
      .select(SERVICE_SELECT)
      .order('created_at', { ascending: false })
      .limit(500);
    if (err) {
      setError('서비스 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
      setLoading(false);
      return;
    }
    setServices((data ?? []) as ServiceWithCategory[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, reloadTick]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((s) => {
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      return [s.name, s.tagline, s.url, s.maker_name ?? '', s.slug].some((v) =>
        v.toLowerCase().includes(q),
      );
    });
  }, [services, query, statusFilter]);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { all: services.length };
    for (const s of services) counts[s.status] = (counts[s.status] ?? 0) + 1;
    return counts;
  }, [services]);

  function patchLocal(id: string, patch: Partial<ServiceWithCategory>) {
    setServices((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }

  async function toggleVisibility(service: ServiceWithCategory) {
    if (busyId) return;
    const nextStatus: ServiceStatus = service.status === 'approved' ? 'hidden' : 'approved';
    setBusyId(service.id);
    const patch: Partial<ServiceWithCategory> =
      nextStatus === 'approved'
        ? {
            status: 'approved',
            approved_at: service.approved_at ?? new Date().toISOString(),
            reject_reason: null,
          }
        : { status: 'hidden' };

    const { error: err } = await supabase.from('services').update(patch).eq('id', service.id);
    if (err) {
      showToast(
        err.code === '23505'
          ? '같은 URL의 서비스가 이미 공개 중이에요. 중복 서비스를 먼저 정리해 주세요.'
          : '상태를 변경하지 못했어요. 잠시 후 다시 시도해 주세요.',
        'error',
      );
    } else {
      patchLocal(service.id, patch);
      showToast(
        nextStatus === 'approved'
          ? `“${service.name}” 서비스를 공개 상태로 전환했어요.`
          : `“${service.name}” 서비스를 비공개로 전환했어요.`,
        'success',
      );
    }
    setBusyId(null);
  }

  async function toggleFeatured(service: ServiceWithCategory) {
    if (busyId) return;
    const next = !service.is_featured;
    setBusyId(service.id);
    const { error: err } = await supabase.from('services').update({ is_featured: next }).eq('id', service.id);
    if (err) {
      showToast('추천 설정을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } else {
      patchLocal(service.id, { is_featured: next });
      showToast(
        next ? `“${service.name}” 서비스를 추천으로 지정했어요.` : `“${service.name}” 서비스의 추천을 해제했어요.`,
        'success',
      );
    }
    setBusyId(null);
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const { error: err } = await supabase.from('services').delete().eq('id', deleteTarget.id);
      if (err) throw err;
      setServices((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      showToast(`“${deleteTarget.name}” 서비스를 삭제했어요.`, 'success');
      setDeleteTarget(null);
    } catch {
      showToast('서비스를 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  if (loading) return <PageLoading label="전체 서비스를 불러오는 중…" />;
  if (error) return <ErrorBanner message={error} onRetry={() => setReloadTick((t) => t + 1)} />;

  return (
    <div>
      <div className="admin-section-head">
        <h2>전체 서비스</h2>
        <p className="muted-text">상태를 바꾸거나 추천 지정, 삭제를 할 수 있어요. 삭제는 되돌릴 수 없어요.</p>
      </div>

      <div className="admin-controls">
        <div className="browse-search admin-search">
          <SearchIcon size={18} className="search-icon" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="이름, URL, 개발자 이름으로 검색"
            aria-label="서비스 검색"
          />
        </div>
        <label className="select-wrap">
          <span className="sr-only">상태 필터</span>
          <select
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ServiceStatus)}
          >
            {STATUS_FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label} ({statusCounts[f.value] ?? 0})
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="admin-count" aria-live="polite">
        전체 {formatNumber(services.length)}개 중 {formatNumber(filtered.length)}개 표시
      </p>

      {filtered.length === 0 ? (
        <EmptyState
          title="조건에 맞는 서비스가 없어요"
          description="검색어나 상태 필터를 바꿔 보세요."
        />
      ) : (
        <div className="admin-list">
          {filtered.map((service) => {
            const isBusy = busyId === service.id;
            return (
              <div className="admin-row" key={service.id}>
                <div className="admin-row-main">
                  <ServiceLogo name={service.name} logoUrl={service.logo_url} size={40} />
                  <div className="admin-row-text">
                    <div className="admin-row-title">
                      <strong>{service.name}</strong>
                      {service.is_featured ? <span className="badge badge--featured">추천</span> : null}
                    </div>
                    <span className="admin-row-sub">
                      {service.category?.name ?? '카테고리 없음'} · {displayUrl(service.url)}
                    </span>
                  </div>
                </div>
                <div className="admin-row-status">
                  <StatusBadge status={service.status} />
                </div>
                <div className="admin-row-stats" aria-label="통계">
                  조회 {formatNumber(service.views_count)} · 클릭 {formatNumber(service.clicks_count)} · 좋아요{' '}
                  {formatNumber(service.likes_count)}
                </div>
                <div className="admin-row-date">{formatDate(service.created_at)}</div>
                <div className="admin-row-actions">
                  {service.status === 'approved' || service.status === 'hidden' ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => toggleVisibility(service)}
                      disabled={isBusy}
                    >
                      {service.status === 'approved' ? '비공개' : '공개'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={`btn btn-sm ${service.is_featured ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => toggleFeatured(service)}
                    disabled={isBusy}
                  >
                    {service.is_featured ? '추천 해제' : '추천'}
                  </button>
                  {service.status === 'approved' ? (
                    <Link to={`/s/${service.slug}`} className="btn btn-sm btn-ghost">
                      보기
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-sm btn-danger-outline"
                    onClick={() => setDeleteTarget(service)}
                    disabled={isBusy}
                  >
                    삭제
                  </button>
                </div>
                {service.status === 'rejected' && service.reject_reason ? (
                  <div className="admin-row-note">반려 사유: {service.reject_reason}</div>
                ) : null}
                {service.status === 'pending' ? (
                  <div className="admin-row-note">승인 대기 서비스는 ‘승인 대기’ 탭에서 승인·반려할 수 있어요.</div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={deleteTarget !== null}
        title="서비스를 삭제할까요?"
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              취소
            </button>
            <button type="button" className="btn btn-danger" onClick={confirmDelete} disabled={deleting}>
              {deleting ? '삭제 중…' : '삭제'}
            </button>
          </>
        }
      >
        <p>
          <strong>{deleteTarget?.name}</strong> 서비스를 완전히 삭제할까요? 조회수·좋아요·신고 기록도 함께
          삭제되고 되돌릴 수 없어요.
        </p>
      </Modal>
    </div>
  );
}
