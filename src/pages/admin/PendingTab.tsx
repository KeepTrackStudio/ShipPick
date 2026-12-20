import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ServiceLogo } from '../../components/ServiceLogo';
import { EmptyState, ErrorBanner } from '../../components/EmptyState';
import { PageLoading } from '../../components/Spinner';
import { AlertIcon, ExternalIcon } from '../../components/icons';
import { useToast } from '../../context/ToastContext';
import { supabase } from '../../lib/supabase';
import type { ServiceStatus, ServiceWithCategory } from '../../lib/types';
import {
  STATUS_LABELS,
  displayUrl,
  findUrlDuplicates,
  formatDateLong,
  isHttpUrl,
  platformLabel,
  pricingLabel,
} from '../../lib/utils';
import { LIMITS } from '../../lib/validation';

const SERVICE_SELECT = '*, category:categories(id, slug, name)';

interface DupRow {
  id: string;
  name: string;
  url: string;
  url_normalized: string;
  status: ServiceStatus;
  slug: string;
}

export function PendingTab() {
  const { showToast } = useToast();
  const [services, setServices] = useState<ServiceWithCategory[]>([]);
  const [all, setAll] = useState<DupRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState<Record<string, boolean>>({});
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [rejectErrors, setRejectErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [pendingRes, allRes] = await Promise.all([
      supabase
        .from('services')
        .select(SERVICE_SELECT)
        .eq('status', 'pending')
        .order('created_at', { ascending: true }),
      supabase.from('services').select('id, name, url, url_normalized, status, slug').limit(1000),
    ]);
    if (pendingRes.error) {
      setError('승인 대기 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
      setLoading(false);
      return;
    }
    setServices((pendingRes.data ?? []) as ServiceWithCategory[]);
    if (!allRes.error) setAll((allRes.data ?? []) as DupRow[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load, reloadTick]);

  async function approve(service: ServiceWithCategory) {
    if (busyId) return;
    setBusyId(service.id);
    try {
      const { error: err } = await supabase
        .from('services')
        .update({
          status: 'approved',
          approved_at: new Date().toISOString(),
          reject_reason: null,
        })
        .eq('id', service.id);
      if (err) {
        if (err.code === '23505') {
          throw new Error(
            '같은 URL의 서비스가 이미 승인되었거나 심사 중이에요. 중복 여부를 확인한 뒤 먼저 처리해 주세요.',
          );
        }
        throw err;
      }
      setServices((prev) => prev.filter((s) => s.id !== service.id));
      setAll((prev) => prev.map((s) => (s.id === service.id ? { ...s, status: 'approved' } : s)));
      showToast(`“${service.name}” 서비스를 승인했어요. 이제 공개됩니다.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '승인에 실패했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function reject(service: ServiceWithCategory) {
    if (busyId) return;
    const reason = (rejectReasons[service.id] ?? '').trim();
    if (!reason) {
      setRejectErrors((prev) => ({ ...prev, [service.id]: '반려 사유를 입력해 주세요.' }));
      return;
    }
    if (reason.length > LIMITS.rejectReason) {
      setRejectErrors((prev) => ({
        ...prev,
        [service.id]: `반려 사유는 ${LIMITS.rejectReason}자 이하로 입력해 주세요.`,
      }));
      return;
    }
    setBusyId(service.id);
    try {
      const { error: err } = await supabase
        .from('services')
        .update({ status: 'rejected', reject_reason: reason })
        .eq('id', service.id);
      if (err) throw err;
      setServices((prev) => prev.filter((s) => s.id !== service.id));
      showToast(`“${service.name}” 서비스를 반려했어요.`, 'success');
    } catch {
      showToast('반려 처리에 실패했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <PageLoading label="승인 대기 서비스를 불러오는 중…" />;
  if (error) return <ErrorBanner message={error} onRetry={() => setReloadTick((t) => t + 1)} />;

  if (services.length === 0) {
    return (
      <EmptyState
        title="승인 대기 중인 서비스가 없어요"
        description="새 서비스가 등록되면 이곳에 표시돼요. 모두 처리되었어요."
      />
    );
  }

  return (
    <div>
      <div className="admin-section-head">
        <h2>승인 대기 {services.length}건</h2>
        <p className="muted-text">서비스 원문을 확인하고 승인하거나, 사유를 적어 반려해 주세요. 오래된 신청이 위에 표시돼요.</p>
      </div>

      <div className="pending-list">
        {services.map((service) => {
          const dups = findUrlDuplicates(service, all);
          const isBusy = busyId === service.id;
          return (
            <article className="pending-card" key={service.id}>
              <div className="pending-head">
                <div className="pending-head-main">
                  <ServiceLogo name={service.name} logoUrl={service.logo_url} size={56} />
                  <div className="pending-head-text">
                    <div className="pending-title-row">
                      <h3>{service.name}</h3>
                      {dups.length > 0 ? <span className="badge badge--pending">중복 URL 의심</span> : null}
                    </div>
                    <p className="pending-tagline">{service.tagline}</p>
                    <div className="pending-meta">
                      {service.category ? <span className="card-cat">{service.category.name}</span> : null}
                      <span>신청 {formatDateLong(service.created_at)}</span>
                      <span className="mono">소유자 {service.owner_id.slice(0, 8)}…</span>
                    </div>
                  </div>
                </div>
                <a href={service.url} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-outline">
                  원문 URL
                  <ExternalIcon size={14} />
                </a>
              </div>

              {dups.length > 0 ? (
                <div className="dup-alert" role="note">
                  <strong className="dup-alert-title">
                    <AlertIcon size={15} />
                    중복 URL 의심
                  </strong>
                  <span>
                    같은 URL 또는 같은 도메인의 서비스가 이미 있어요:{' '}
                    {dups.map((dup, index) => (
                      <span key={dup.id}>
                        {index > 0 ? ', ' : ''}
                        <Link to={`/s/${dup.slug}`} className="text-link">
                          {dup.name}
                        </Link>{' '}
                        ({STATUS_LABELS[dup.status] ?? dup.status})
                      </span>
                    ))}
                  </span>
                </div>
              ) : null}

              <div className="pending-url">
                <span className="pending-label">서비스 URL</span>
                <a
                  href={service.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pending-url-link"
                >
                  {displayUrl(service.url)}
                  <ExternalIcon size={13} />
                </a>
              </div>

              <div className="pending-section">
                <h4>상세 설명</h4>
                {service.description ? (
                  <p className="prewrap pending-desc">{service.description}</p>
                ) : (
                  <p className="muted-text">상세 설명이 없어요.</p>
                )}
              </div>

              {service.screenshots && service.screenshots.length > 0 ? (
                <div className="pending-section">
                  <h4>스크린샷 ({service.screenshots.length})</h4>
                  <div className="pending-shots">
                    {service.screenshots.map((src, index) => (
                      <a
                        key={`${src}-${index}`}
                        href={src}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pending-shot"
                        aria-label={`스크린샷 ${index + 1} 새 창에서 보기`}
                      >
                        <img src={src} alt={`${service.name} 스크린샷 ${index + 1}`} loading="lazy" />
                      </a>
                    ))}
                  </div>
                </div>
              ) : null}

              <dl className="pending-info-grid">
                <div>
                  <dt>개발자 / 팀</dt>
                  <dd>{service.maker_name || '-'}</dd>
                </div>
                <div>
                  <dt>SNS 링크</dt>
                  <dd>
                    {service.maker_sns ? (
                      isHttpUrl(service.maker_sns) ? (
                        <a
                          href={service.maker_sns}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-link"
                        >
                          {displayUrl(service.maker_sns)}
                        </a>
                      ) : (
                        service.maker_sns
                      )
                    ) : (
                      '-'
                    )}
                  </dd>
                </div>
                <div>
                  <dt>가격 정책</dt>
                  <dd>{service.pricing ? pricingLabel(service.pricing) : '-'}</dd>
                </div>
                <div>
                  <dt>지원 플랫폼</dt>
                  <dd>
                    {service.platforms && service.platforms.length > 0
                      ? service.platforms.map(platformLabel).join(', ')
                      : '-'}
                  </dd>
                </div>
                <div>
                  <dt>정규화 URL</dt>
                  <dd className="mono">{service.url_normalized}</dd>
                </div>
                <div>
                  <dt>Slug</dt>
                  <dd className="mono">{service.slug}</dd>
                </div>
              </dl>

              <div className="pending-actions">
                <button type="button" className="btn btn-primary" onClick={() => approve(service)} disabled={isBusy}>
                  {isBusy ? '처리 중…' : '승인'}
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setRejectOpen((prev) => ({ ...prev, [service.id]: !prev[service.id] }));
                    setRejectErrors((prev) => ({ ...prev, [service.id]: '' }));
                  }}
                  disabled={isBusy}
                >
                  반려…
                </button>
                <span className="pending-slug mono">/s/{service.slug}</span>
              </div>

              {rejectOpen[service.id] ? (
                <div className="reject-box">
                  <label className="field-label" htmlFor={`reject-${service.id}`}>
                    <span>
                      반려 사유 <span className="req">*</span>
                    </span>
                    <span className="counter">
                      {(rejectReasons[service.id] ?? '').length}/{LIMITS.rejectReason}
                    </span>
                  </label>
                  <textarea
                    id={`reject-${service.id}`}
                    className={`textarea${rejectErrors[service.id] ? ' is-invalid' : ''}`}
                    rows={2}
                    value={rejectReasons[service.id] ?? ''}
                    onChange={(e) => {
                      const value = e.target.value;
                      setRejectReasons((prev) => ({ ...prev, [service.id]: value }));
                      setRejectErrors((prev) => ({ ...prev, [service.id]: '' }));
                    }}
                    placeholder="등록자에게 표시될 반려 사유를 구체적으로 적어 주세요."
                  />
                  {rejectErrors[service.id] ? <p className="field-error">{rejectErrors[service.id]}</p> : null}
                  <div className="reject-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => setRejectOpen((prev) => ({ ...prev, [service.id]: false }))}
                      disabled={isBusy}
                    >
                      취소
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => reject(service)}
                      disabled={isBusy}
                    >
                      {isBusy ? '처리 중…' : '반려 확정'}
                    </button>
                  </div>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}
