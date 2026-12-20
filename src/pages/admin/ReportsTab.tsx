import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorBanner } from '../../components/EmptyState';
import { PageLoading } from '../../components/Spinner';
import { useToast } from '../../context/ToastContext';
import { supabase } from '../../lib/supabase';
import type { ReportStatus, ServiceReport } from '../../lib/types';
import { formatDateLong } from '../../lib/utils';

const REPORT_SELECT = '*, service:services(id, slug, name, status)';

const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  open: '접수',
  resolved: '처리완료',
  dismissed: '기각',
};

const FILTERS: { value: 'all' | ReportStatus; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'open', label: '접수' },
  { value: 'resolved', label: '처리완료' },
  { value: 'dismissed', label: '기각' },
];

export function ReportsTab() {
  const { showToast } = useToast();
  const [reports, setReports] = useState<ServiceReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [filter, setFilter] = useState<'all' | ReportStatus>('all');
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('service_reports')
      .select(REPORT_SELECT)
      .order('created_at', { ascending: false })
      .limit(200);
    if (err) {
      setError('신고 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
      setLoading(false);
      return;
    }
    setReports((data ?? []) as ServiceReport[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, reloadTick]);

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: reports.length, open: 0, resolved: 0, dismissed: 0 };
    for (const r of reports) result[r.status] = (result[r.status] ?? 0) + 1;
    return result;
  }, [reports]);

  const filtered = useMemo(
    () => (filter === 'all' ? reports : reports.filter((r) => r.status === filter)),
    [reports, filter],
  );

  async function updateStatus(report: ServiceReport, next: ReportStatus) {
    if (busyId !== null) return;
    setBusyId(report.id);
    const { error: err } = await supabase.from('service_reports').update({ status: next }).eq('id', report.id);
    if (err) {
      showToast('신고 상태를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } else {
      setReports((prev) => prev.map((r) => (r.id === report.id ? { ...r, status: next } : r)));
      showToast(next === 'resolved' ? '신고를 처리완료로 표시했어요.' : '신고를 기각했어요.', 'success');
    }
    setBusyId(null);
  }

  if (loading) return <PageLoading label="신고 목록을 불러오는 중…" />;
  if (error) return <ErrorBanner message={error} onRetry={() => setReloadTick((t) => t + 1)} />;

  return (
    <div>
      <div className="admin-section-head">
        <h2>신고 {counts.open > 0 ? `· 접수 ${counts.open}건` : ''}</h2>
        <p className="muted-text">신고 내용을 확인한 뒤 ‘처리완료’ 또는 ‘기각’으로 상태를 정리해 주세요.</p>
      </div>

      <div className="segmented admin-segmented" role="group" aria-label="신고 상태 필터">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            className={filter === f.value ? 'is-active' : ''}
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
          >
            {f.label} ({counts[f.value] ?? 0})
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="표시할 신고가 없어요"
          description={filter === 'open' ? '새로 접수된 신고가 없어요. 모두 처리되었어요.' : '다른 상태 필터를 선택해 보세요.'}
        />
      ) : (
        <div className="report-list">
          {filtered.map((report) => {
            const isBusy = busyId === report.id;
            return (
              <article className="report-card" key={report.id}>
                <div className="report-head">
                  <div className="report-reason-row">
                    <h3>{report.reason}</h3>
                    <span className={`badge badge--report-${report.status}`}>{REPORT_STATUS_LABELS[report.status]}</span>
                  </div>
                  <span className="report-date">{formatDateLong(report.created_at)}</span>
                </div>

                {report.detail ? (
                  <p className="prewrap report-detail">{report.detail}</p>
                ) : (
                  <p className="muted-text">상세 내용이 없어요.</p>
                )}

                <div className="report-meta">
                  <span>
                    대상 서비스:{' '}
                    {report.service ? (
                      report.service.status === 'approved' ? (
                        <Link to={`/s/${report.service.slug}`} className="text-link">
                          {report.service.name}
                        </Link>
                      ) : (
                        <span className="report-service-plain">{report.service.name} (비공개 상태)</span>
                      )
                    ) : (
                      '서비스 정보 없음'
                    )}
                  </span>
                  <span className="mono">신고자 {report.reporter_id ? `${report.reporter_id.slice(0, 8)}…` : '알 수 없음'}</span>
                </div>

                {report.status === 'open' ? (
                  <div className="report-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => updateStatus(report, 'resolved')}
                      disabled={isBusy}
                    >
                      처리완료
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => updateStatus(report, 'dismissed')}
                      disabled={isBusy}
                    >
                      기각
                    </button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
