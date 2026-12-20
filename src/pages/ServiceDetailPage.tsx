import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ServiceCard } from '../components/ServiceCard';
import { ServiceLogo } from '../components/ServiceLogo';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { CommentsSection } from '../components/CommentsSection';
import { EmptyState, ErrorBanner } from '../components/EmptyState';
import { Modal } from '../components/Modal';
import { GoogleIcon, HeartIcon, ShareIcon, FlagIcon, ExternalIcon, AlertIcon, EditIcon, ArrowRightIcon } from '../components/icons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { copyTextToClipboard } from '../lib/clipboard';
import { supabase } from '../lib/supabase';
import type { Profile, ServiceWithCategory } from '../lib/types';
import { displayUrl, formatDateLong, formatNumber, isHttpUrl, platformLabel, pricingLabel } from '../lib/utils';
import { getVisitorToken } from '../lib/visitor';
import { LIMITS } from '../lib/validation';

const SERVICE_SELECT = '*, category:categories(id, slug, name)';

const REPORT_REASONS = [
  '스팸 또는 중복 등록',
  '잘못된 정보 (링크 오류 등)',
  '서비스와 관련 없는 내용',
  '부적절한 콘텐츠',
  '기타',
];

export function ServiceDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user, signInWithGoogle } = useAuth();
  const { showToast } = useToast();

  const [service, setService] = useState<ServiceWithCategory | null>(null);
  const [ownerProfile, setOwnerProfile] = useState<
    Pick<Profile, 'id' | 'display_name' | 'avatar_url'> | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [related, setRelated] = useState<ServiceWithCategory[]>([]);

  const [liked, setLiked] = useState(false);
  const [likesCount, setLikesCount] = useState(0);
  const [likeBusy, setLikeBusy] = useState(false);
  const [loginPrompt, setLoginPrompt] = useState<'like' | 'report' | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDetail, setReportDetail] = useState('');
  const [reportError, setReportError] = useState<string | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState(false);

  const [lightbox, setLightbox] = useState<number | null>(null);

  const viewedRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (!slug) {
      setNotFound(true);
      setLoading(false);
      return undefined;
    }

    async function run() {
      setLoading(true);
      setError(null);
      setNotFound(false);
      setService(null);
      setOwnerProfile(null);
      setRelated([]);
      setLiked(false);
      setLightbox(null);

      const { data, error: err } = await supabase
        .from('services')
        .select(SERVICE_SELECT)
        .eq('slug', slug)
        .eq('status', 'approved')
        .maybeSingle();

      if (cancelled) return;
      if (err) {
        setError('서비스 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
        setLoading(false);
        return;
      }
      if (!data) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      const svc = data as ServiceWithCategory;
      setService(svc);
      setLikesCount(svc.likes_count);
      setLoading(false);

      // The maker's profile is optional: if it fails or has no row, the existing maker info still shows.
      supabase
        .from('profiles')
        .select('id, display_name, avatar_url')
        .eq('id', svc.owner_id)
        .maybeSingle()
        .then(({ data: profileRow, error: profileErr }) => {
          if (!cancelled && !profileErr && profileRow) {
            setOwnerProfile(profileRow as Pick<Profile, 'id' | 'display_name' | 'avatar_url'>);
          }
        });

      if (viewedRef.current !== svc.id) {
        viewedRef.current = svc.id;
        void supabase
          .rpc('record_service_view', { p_service_id: svc.id, p_visitor: getVisitorToken() })
          .then(async () => {
            // DB counts at most one view per visitor per day, so read back the value
            // instead of guessing whether this visit was counted.
            const { data: fresh } = await supabase
              .from('services')
              .select('views_count')
              .eq('id', svc.id)
              .maybeSingle();
            if (!cancelled && fresh && typeof fresh.views_count === 'number') {
              setService((prev) => (prev && prev.id === svc.id ? { ...prev, views_count: fresh.views_count } : prev));
            }
          }, () => undefined);
      }

      const { data: rel } = await supabase
        .from('services')
        .select(SERVICE_SELECT)
        .eq('status', 'approved')
        .eq('category_id', svc.category_id)
        .neq('id', svc.id)
        .order('created_at', { ascending: false })
        .limit(3);
      if (!cancelled) setRelated((rel ?? []) as ServiceWithCategory[]);
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [slug, reloadTick]);

  useEffect(() => {
    if (service) document.title = `${service.name} — ShipPick`;
    else if (notFound) document.title = '서비스를 찾을 수 없어요 — ShipPick';
  }, [service, notFound]);

  useEffect(() => {
    let cancelled = false;
    if (!service || !user) {
      setLiked(false);
      return undefined;
    }
    supabase
      .from('service_likes')
      .select('service_id')
      .eq('service_id', service.id)
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setLiked(Boolean(data));
      });
    return () => {
      cancelled = true;
    };
  }, [service?.id, user?.id]);

  async function handleLike() {
    if (!service) return;
    if (!user) {
      setLoginPrompt('like');
      return;
    }
    if (likeBusy) return;

    const next = !liked;
    setLikeBusy(true);
    setLiked(next);
    setLikesCount((count) => Math.max(0, count + (next ? 1 : -1)));

    try {
      if (next) {
        const { error: err } = await supabase
          .from('service_likes')
          .insert({ service_id: service.id, user_id: user.id });
        if (err && err.code !== '23505') throw err;
      } else {
        const { error: err } = await supabase
          .from('service_likes')
          .delete()
          .eq('service_id', service.id)
          .eq('user_id', user.id);
        if (err) throw err;
      }
    } catch {
      setLiked(!next);
      setLikesCount((count) => Math.max(0, count + (next ? -1 : 1)));
      showToast('좋아요 처리에 실패했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      setLikeBusy(false);
    }
  }

  async function handleShare() {
    if (!service) return;
    const url = `${window.location.origin}/s/${service.slug}`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: `${service.name} — ShipPick`, text: service.tagline, url });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        // fall through to copy
      }
    }
    const copied = await copyTextToClipboard(url);
    showToast(
      copied ? '링크를 복사했어요.' : '링크 복사에 실패했어요. 주소창의 URL을 복사해 주세요.',
      copied ? 'success' : 'error',
    );
  }

  function openReport() {
    if (!user) {
      setLoginPrompt('report');
      return;
    }
    setReportError(null);
    setReportReason('');
    setReportDetail('');
    setReportOpen(true);
  }

  async function submitReport() {
    if (!service || !user || reportSubmitting) return;
    if (!reportReason) {
      setReportError('신고 사유를 선택해 주세요.');
      return;
    }
    if (reportDetail.length > LIMITS.reportDetail) {
      setReportError(`상세 내용은 ${LIMITS.reportDetail}자 이하로 입력해 주세요.`);
      return;
    }
    setReportSubmitting(true);
    setReportError(null);
    try {
      const { error: err } = await supabase.from('service_reports').insert({
        service_id: service.id,
        reporter_id: user.id,
        reason: reportReason,
        detail: reportDetail.trim() ? reportDetail.trim() : null,
      });
      if (err) throw err;
      setReportOpen(false);
      showToast('신고가 접수되었어요. 확인 후 조치할게요.', 'success');
    } catch {
      setReportError('신고 접수에 실패했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setReportSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="container page detail-page">
        <div className="skeleton skeleton-line skeleton-line--short" aria-hidden="true" />
        <div className="skeleton skeleton-detail" aria-hidden="true" />
      </div>
    );
  }

  if (error && !service) {
    return (
      <div className="container page detail-page">
        <ErrorBanner message={error} onRetry={() => setReloadTick((t) => t + 1)} />
      </div>
    );
  }

  if (notFound || !service) {
    return (
      <div className="container page detail-page">
        <EmptyState
          title="서비스를 찾을 수 없어요"
          description="주소가 잘못되었거나 아직 공개되지 않은 서비스예요."
          action={
            <>
              <Link to="/browse" className="btn btn-primary">
                서비스 탐색
              </Link>
              <Link to="/" className="btn btn-outline">
                홈으로
              </Link>
            </>
          }
        />
      </div>
    );
  }

  const shots = (service.screenshots ?? []).filter((src) => typeof src === 'string' && src.length > 0);
  const makerSns = service.maker_sns?.trim() ?? '';
  const activeShot = lightbox !== null ? shots[lightbox] : null;
  const isOwner = Boolean(user && user.id === service.owner_id);
  const makerTeam = service.maker_name?.trim() ?? '';
  const makerDisplayName = makerTeam || ownerProfile?.display_name?.trim() || '개발자';
  const ownerProfileHref = `/u/${service.owner_id}`;

  return (
    <div className="container page detail-page">
      <nav className="breadcrumb" aria-label="위치">
        <Link to="/browse">서비스 탐색</Link>
        {service.category ? (
          <>
            <span aria-hidden="true">/</span>
            <Link to={`/browse?category=${encodeURIComponent(service.category.slug)}`}>
              {service.category.name}
            </Link>
          </>
        ) : null}
      </nav>

      <article>
        <header className="detail-head card">
          <div className="detail-head-top">
            <ServiceLogo name={service.name} logoUrl={service.logo_url} size={84} />
            <div className="detail-head-text">
              <h1>{service.name}</h1>
              <p className="detail-tagline">{service.tagline}</p>
              <div className="meta-row">
                {service.category ? (
                  <Link
                    className="chip-link"
                    to={`/browse?category=${encodeURIComponent(service.category.slug)}`}
                  >
                    {service.category.name}
                  </Link>
                ) : null}
                <span>등록 {formatDateLong(service.created_at)}</span>
                <span>조회 {formatNumber(service.views_count)}</span>
                {service.pricing ? <span>{pricingLabel(service.pricing)}</span> : null}
              </div>
            </div>
          </div>

          <div className="detail-actions">
            <a
              className="btn btn-coral btn-lg detail-visit"
              href={`/go/${service.slug}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              서비스 방문하기
              <ExternalIcon size={17} />
            </a>
            <button
              type="button"
              className={`btn btn-like${liked ? ' is-liked' : ''}`}
              onClick={handleLike}
              aria-pressed={liked}
              disabled={likeBusy}
            >
              <HeartIcon size={17} filled={liked} />
              좋아요
              <span className="like-count">{formatNumber(likesCount)}</span>
            </button>
            <button type="button" className="btn btn-outline" onClick={handleShare}>
              <ShareIcon size={17} />
              공유
            </button>
            {isOwner ? (
              <Link to={`/me/services/${service.id}/edit`} className="btn btn-outline detail-edit">
                <EditIcon size={16} />
                수정
              </Link>
            ) : null}
            <button type="button" className="btn btn-ghost detail-report" onClick={openReport}>
              <FlagIcon size={16} />
              신고
            </button>
          </div>
        </header>

        {shots.length > 0 ? (
          <section className="detail-shots" aria-label="스크린샷">
            {shots.slice(0, 3).map((src, index) => (
              <button
                key={`${src}-${index}`}
                type="button"
                className="shot-btn"
                onClick={() => setLightbox(index)}
                aria-label={`${service.name} 스크린샷 ${index + 1} 크게 보기`}
              >
                <img src={src} alt={`${service.name} 스크린샷 ${index + 1}`} loading="lazy" />
              </button>
            ))}
          </section>
        ) : null}

        <div className="detail-body">
          <section className="detail-main card">
            <h2>서비스 소개</h2>
            {service.description ? (
              <p className="prewrap">{service.description}</p>
            ) : (
              <p className="muted-text">
                아직 상세 설명이 등록되지 않았어요. “서비스 방문하기”로 직접 확인해 보세요.
              </p>
            )}
          </section>

          <aside className="detail-side card" aria-label="개발자 정보">
            <h2>만든 사람</h2>
            <dl className="info-list">
              <div>
                <dt>개발자 / 팀</dt>
                <dd className="maker-cell">
                  {makerTeam || ownerProfile ? (
                    <Link to={ownerProfileHref} className="maker-link">
                      {ownerProfile ? (
                        <ProfileAvatar
                          name={makerDisplayName}
                          avatarUrl={ownerProfile.avatar_url}
                          size={28}
                        />
                      ) : null}
                      <span>{makerDisplayName}</span>
                    </Link>
                  ) : (
                    '미입력'
                  )}
                  <Link to={ownerProfileHref} className="profile-link">
                    프로필 보기
                    <ArrowRightIcon size={14} />
                  </Link>
                </dd>
              </div>
              <div>
                <dt>SNS · 링크</dt>
                <dd>
                  {makerSns ? (
                    isHttpUrl(makerSns) ? (
                      <a href={makerSns} target="_blank" rel="noopener noreferrer" className="side-link">
                        {displayUrl(makerSns)}
                        <ExternalIcon size={13} />
                      </a>
                    ) : (
                      makerSns
                    )
                  ) : (
                    '미입력'
                  )}
                </dd>
              </div>
              <div>
                <dt>가격 정책</dt>
                <dd>{service.pricing ? pricingLabel(service.pricing) : '미표시'}</dd>
              </div>
              <div>
                <dt>지원 플랫폼</dt>
                <dd>
                  {service.platforms && service.platforms.length > 0 ? (
                    <span className="tag-list">
                      {service.platforms.map((p) => (
                        <span key={p} className="tag">
                          {platformLabel(p)}
                        </span>
                      ))}
                    </span>
                  ) : (
                    '미표시'
                  )}
                </dd>
              </div>
            </dl>
            <p className="side-note">
              이 서비스는 등록자가 직접 소개한 정보예요. 이용 전 서비스의 약관과 개인정보처리방침을 확인해 주세요.
            </p>
          </aside>
        </div>

        <CommentsSection
          serviceId={service.id}
          serviceOwnerId={service.owner_id}
          returnTo={`/s/${service.slug}`}
        />

        {related.length > 0 ? (
          <section className="related section" aria-labelledby="related-title">
            <div className="section-head">
              <div>
                <p className="eyebrow">MORE LIKE THIS</p>
                <h2 id="related-title">비슷한 카테고리의 서비스</h2>
              </div>
              {service.category ? (
                <Link
                  to={`/browse?category=${encodeURIComponent(service.category.slug)}`}
                  className="text-link"
                >
                  {service.category.name} 전체 보기
                </Link>
              ) : null}
            </div>
            <div className="card-grid">
              {related.map((item) => (
                <ServiceCard key={item.id} service={item} />
              ))}
            </div>
          </section>
        ) : null}
      </article>

      <Modal
        open={lightbox !== null}
        title={lightbox !== null ? `${service.name} 스크린샷 ${lightbox + 1}` : ''}
        onClose={() => setLightbox(null)}
        size="lg"
      >
        {activeShot ? <img className="lightbox-img" src={activeShot} alt={`${service.name} 스크린샷`} /> : null}
        {shots.length > 1 ? (
          <div className="lightbox-nav">
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setLightbox((i) => (i === null ? 0 : (i - 1 + shots.length) % shots.length))}
            >
              이전
            </button>
            <span className="lightbox-count">
              {(lightbox ?? 0) + 1} / {shots.length}
            </span>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setLightbox((i) => (i === null ? 0 : (i + 1) % shots.length))}
            >
              다음
            </button>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={loginPrompt !== null}
        title="로그인이 필요해요"
        onClose={() => setLoginPrompt(null)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setLoginPrompt(null)}>
              취소
            </button>
            <button
              type="button"
              className="btn btn-google"
              onClick={() => {
                const target = service ? `/s/${service.slug}` : '/';
                setLoginPrompt(null);
                void signInWithGoogle(target).catch(() => {
                  showToast('로그인을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
                });
              }}
            >
              <GoogleIcon size={16} />
              Google로 로그인
            </button>
          </>
        }
      >
        <p>
          {loginPrompt === 'like'
            ? '좋아요를 누르려면 Google 로그인이 필요해요. 로그인하면 이 서비스 페이지로 다시 돌아와요.'
            : '서비스를 신고하려면 Google 로그인이 필요해요. 로그인 후 다시 시도해 주세요.'}
        </p>
      </Modal>

      <Modal
        open={reportOpen}
        title="서비스 신고"
        onClose={() => setReportOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setReportOpen(false)} disabled={reportSubmitting}>
              취소
            </button>
            <button type="button" className="btn btn-danger" onClick={submitReport} disabled={reportSubmitting}>
              {reportSubmitting ? '접수 중…' : '신고 접수'}
            </button>
          </>
        }
      >
        <div className="field">
          <label className="field-label" htmlFor="report-reason">
            <span>
              신고 사유 <span className="req">*</span>
            </span>
          </label>
          <select
            id="report-reason"
            className="select"
            value={reportReason}
            onChange={(e) => {
              setReportReason(e.target.value);
              setReportError(null);
            }}
          >
            <option value="">사유를 선택해 주세요</option>
            {REPORT_REASONS.map((reason) => (
              <option key={reason} value={reason}>
                {reason}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field-label" htmlFor="report-detail">
            <span>상세 내용</span>
            <span className="counter">
              {reportDetail.length}/{LIMITS.reportDetail}
            </span>
          </label>
          <textarea
            id="report-detail"
            className="textarea"
            rows={4}
            value={reportDetail}
            onChange={(e) => setReportDetail(e.target.value)}
            placeholder="어떤 문제가 있는지 알려 주시면 확인에 도움이 돼요. (선택)"
          />
        </div>
        {reportError ? (
          <p className="field-error" role="alert">
            <AlertIcon size={14} /> {reportError}
          </p>
        ) : null}
      </Modal>
    </div>
  );
}
