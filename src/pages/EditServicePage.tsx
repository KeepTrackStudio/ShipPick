import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { LoginGate } from '../components/LoginGate';
import { ServiceForm, type ServiceFormInitial } from '../components/ServiceForm';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState, ErrorBanner } from '../components/EmptyState';
import { PageLoading } from '../components/Spinner';
import { CheckIcon } from '../components/icons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import type { Service, ServicePayload } from '../lib/types';
import { usePageTitle } from '../lib/hooks';

export function EditServicePage() {
  usePageTitle('서비스 수정 — ShipPick');
  const { id } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [service, setService] = useState<Service | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (authLoading || !user || !id) return undefined;

    async function run() {
      setLoading(true);
      setError(null);
      const { data, error: err } = await supabase.from('services').select('*').eq('id', id).maybeSingle();
      if (cancelled) return;
      if (err) {
        setError('서비스 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
        setLoading(false);
        return;
      }
      if (!data || (data as Service).owner_id !== user?.id) {
        setService(null);
        setLoading(false);
        return;
      }
      setService(data as Service);
      setLoading(false);
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user?.id, id, reloadTick]);

  async function handleSubmit(payload: ServicePayload) {
    if (!user || !id) throw new Error('로그인이 필요해요. 다시 로그인한 뒤 시도해 주세요.');
    const { error: err } = await supabase.rpc('update_my_service', {
      p_service_id: id,
      p_name: payload.name,
      p_tagline: payload.tagline,
      p_url: payload.url,
      p_category_id: payload.category_id,
      p_description: payload.description,
      p_logo_url: payload.logo_url,
      p_screenshots: payload.screenshots,
      p_maker_name: payload.maker_name,
      p_maker_sns: payload.maker_sns,
      p_pricing: payload.pricing ?? '',
      p_platforms: payload.platforms,
    });
    if (err) {
      if (err.code === '23505') {
        throw new Error(
          '이미 등록되었거나 심사 중인 URL이에요. 다른 URL로 바꾸거나 기존 서비스를 확인해 주세요.',
        );
      }
      if (err.message.includes('invalid url')) throw new Error('서비스 URL을 다시 확인해 주세요.');
      if (err.message.includes('invalid pricing')) throw new Error('가격 정책 값을 다시 확인해 주세요.');
      if (err.message.includes('not owned') || err.message.includes('not found')) {
        throw new Error('이 서비스를 수정할 권한이 없어요. 내 대시보드에서 다시 시도해 주세요.');
      }
      throw new Error(`수정 내용을 저장하지 못했어요: ${err.message}`);
    }
    setSaved(true);
    showToast(
      service?.status === 'approved'
        ? '수정한 내용을 바로 반영했어요.'
        : service?.status === 'hidden'
          ? '수정한 내용을 저장했어요. 비공개 상태는 그대로 유지돼요.'
          : '수정한 내용을 저장했어요. 관리자 승인 후 공개돼요.',
      'success',
    );
    window.scrollTo({ top: 0 });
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
          title="서비스를 수정하려면 로그인이 필요해요"
          description="Google 계정으로 로그인하면 내가 등록한 서비스의 내용을 수정할 수 있어요."
          returnTo={id ? `/me/services/${id}/edit` : '/me'}
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="container page">
        <PageLoading label="서비스 정보를 불러오는 중…" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="container page">
        <ErrorBanner message={error} onRetry={() => setReloadTick((t) => t + 1)} />
      </div>
    );
  }

  if (!service) {
    return (
      <div className="container page">
        <EmptyState
          title="서비스를 찾을 수 없어요"
          description="삭제되었거나 내가 등록한 서비스가 아니에요."
          action={
            <Link to="/me" className="btn btn-primary">
              내 대시보드로
            </Link>
          }
        />
      </div>
    );
  }

  if (saved) {
    if (service.status === 'approved') {
      return (
        <div className="container page">
          <section className="success-card card">
            <span className="success-mark" aria-hidden="true">
              <CheckIcon size={28} />
            </span>
            <h1>수정 내용을 바로 반영했어요</h1>
            <p className="success-lead">별도 승인 없이 서비스 페이지에 바로 반영됐어요.</p>
            <p className="muted-text">
              수정한 내용은 서비스 페이지에서 바로 확인할 수 있어요.
            </p>
            <div className="success-actions">
              <Link to={`/s/${service.slug}`} className="btn btn-coral">
                서비스 페이지 보기
              </Link>
              <Link to="/me" className="btn btn-outline">
                내 대시보드로 가기
              </Link>
            </div>
          </section>
        </div>
      );
    }

    if (service.status === 'hidden') {
      return (
        <div className="container page">
          <section className="success-card card">
            <span className="success-mark" aria-hidden="true">
              <CheckIcon size={28} />
            </span>
            <h1>수정 내용을 저장했어요</h1>
            <p className="success-lead">비공개 상태는 그대로 유지돼요.</p>
            <p className="muted-text">
              관리자가 비공개로 설정한 서비스라 수정한 내용은 저장됐지만 탐색 페이지에는 공개되지 않아요.
            </p>
            <div className="success-actions">
              <Link to="/me" className="btn btn-coral">
                내 대시보드로 가기
              </Link>
            </div>
          </section>
        </div>
      );
    }

    const wasPending = service.status === 'pending';
    return (
      <div className="container page">
        <section className="success-card card">
          <span className="success-mark" aria-hidden="true">
            <CheckIcon size={28} />
          </span>
          <h1>수정 내용을 저장했어요</h1>
          <p className="success-lead">{wasPending ? '관리자 승인 후 공개돼요.' : '관리자 승인 후 다시 공개돼요.'}</p>
          <p className="muted-text">
            {wasPending ? (
              <>
                수정한 서비스는 <strong>승인 대기</strong> 상태로 남아 있고, 관리자가 확인한 뒤 탐색 페이지에
                공개돼요.
              </>
            ) : (
              <>
                수정한 서비스는 다시 <strong>승인 대기</strong> 상태가 되고, 관리자가 확인한 뒤 탐색 페이지에
                다시 공개돼요.
              </>
            )}
          </p>
          <div className="success-actions">
            <Link to="/me" className="btn btn-coral">
              내 대시보드로 가기
            </Link>
            <Link to="/browse" className="btn btn-outline">
              서비스 탐색
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const initial: ServiceFormInitial = {
    name: service.name,
    tagline: service.tagline,
    url: service.url,
    category_id: service.category_id,
    description: service.description,
    logo_url: service.logo_url,
    screenshots: service.screenshots ?? [],
    maker_name: service.maker_name,
    maker_sns: service.maker_sns,
    pricing: service.pricing,
    platforms: service.platforms ?? [],
  };

  return (
    <div className="container page form-page">
      <nav className="breadcrumb" aria-label="위치">
        <Link to="/me">내 대시보드</Link>
        <span aria-hidden="true">/</span>
        <span>서비스 수정</span>
      </nav>

      <header className="page-head">
        <p className="eyebrow">EDIT SERVICE</p>
        <h1>서비스 수정</h1>
        <p className="page-sub">
          {service.name} · 현재 상태 <StatusBadge status={service.status} />
        </p>
      </header>

      <ServiceForm
        mode="edit"
        initial={initial}
        submitLabel="수정 내용 저장"
        submittingLabel="저장 중…"
        cancelLabel="취소하고 대시보드로"
        onCancel={() => window.history.back()}
        notice={
          service.status === 'approved' ? (
            <>
              이미 승인된 서비스는 수정하면 <strong>별도 승인 없이 바로 반영</strong>돼요.
            </>
          ) : service.status === 'hidden' ? (
            <>
              관리자가 비공개로 설정한 서비스는 수정해도 <strong>비공개 상태가 그대로 유지</strong>돼요.
            </>
          ) : (
            <>
              수정한 내용은 <strong>다시 관리자 승인</strong>을 받아야 공개돼요. 저장하면 상태가 ‘승인 대기’로
              바뀌고, 승인 전까지는 탐색 페이지에 노출되지 않아요.
            </>
          )
        }
        onSubmit={handleSubmit}
      />
    </div>
  );
}
