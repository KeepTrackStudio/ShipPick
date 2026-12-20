import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LoginGate } from '../components/LoginGate';
import { Modal } from '../components/Modal';
import { ServiceLogo } from '../components/ServiceLogo';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState, ErrorBanner } from '../components/EmptyState';
import { PageLoading } from '../components/Spinner';
import { EditIcon, ExternalIcon, PlusIcon, TrashIcon } from '../components/icons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import type { ServiceWithCategory } from '../lib/types';
import { displayUrl, formatDate, formatNumber } from '../lib/utils';
import { usePageTitle } from '../lib/hooks';

export function DashboardPage() {
  usePageTitle('내 대시보드 — ShipPick');
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [services, setServices] = useState<ServiceWithCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [deleteTarget, setDeleteTarget] = useState<ServiceWithCategory | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('services')
      .select('*, category:categories(id, slug, name)')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });
    if (err) {
      setError('내 서비스 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
      setLoading(false);
      return;
    }
    setServices((data ?? []) as ServiceWithCategory[]);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    if (!authLoading && user) void load();
  }, [authLoading, user?.id, load, reloadTick]);

  async function confirmDelete() {
    if (!deleteTarget || !user || deleting) return;
    setDeleting(true);
    try {
      const { error: err } = await supabase
        .from('services')
        .delete()
        .eq('id', deleteTarget.id)
        .eq('owner_id', user.id);
      if (err) throw err;
      setServices((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      setDeleteTarget(null);
      showToast('서비스를 삭제했어요.', 'success');
    } catch {
      showToast('서비스 삭제에 실패했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  async function confirmAccountDelete() {
    if (deletingAccount || !user) return;
    setDeletingAccount(true);
    try {
      // Best-effort cleanup of the user's uploaded images before the account row is removed.
      try {
        const { data: files } = await supabase.storage
          .from('service-media')
          .list(user.id, { limit: 1000 });
        const paths = (files ?? [])
          .filter((item) => item.id && item.name)
          .map((item) => `${user.id}/${item.name}`);
        if (paths.length > 0) {
          await supabase.storage.from('service-media').remove(paths);
        }
      } catch {
        // Images are removed on a best-effort basis; account deletion still proceeds.
      }

      const { error: err } = await supabase.rpc('delete_my_account');
      if (err) throw err;
      try {
        await supabase.auth.signOut();
      } catch {
        // The account is already gone server-side; continue to the home page.
      }
      setAccountModalOpen(false);
      navigate('/', { replace: true });
      showToast('계정을 삭제했어요. 그동안 함께해 주셔서 감사해요.', 'success');
    } catch {
      showToast('계정 삭제에 실패했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      setDeletingAccount(false);
    }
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
          title="내 대시보드는 로그인 후 볼 수 있어요"
          description="Google 계정으로 로그인하면 등록한 서비스의 승인 상태와 조회수·클릭수·좋아요를 확인할 수 있어요."
          returnTo="/me"
        />
      </div>
    );
  }

  const displayName =
    (user.user_metadata?.full_name as string | undefined) ||
    (user.user_metadata?.name as string | undefined) ||
    user.email ||
    '개발자';

  return (
    <div className="container page dashboard-page">
      <header className="page-head page-head--row">
        <div>
          <p className="eyebrow">MY SERVICES</p>
          <h1>내 대시보드</h1>
          <p className="page-sub">
            {displayName}님이 등록한 서비스 {formatNumber(services.length)}개를 관리하고 있어요.
          </p>
        </div>
        <div className="page-head-actions">
          <Link to="/me/profile" className="btn btn-outline">
            <EditIcon size={16} />
            프로필 편집
          </Link>
          <Link to={`/u/${user.id}`} className="btn btn-outline">
            <ExternalIcon size={15} />
            내 프로필 보기
          </Link>
          <Link to="/submit" className="btn btn-coral">
            <PlusIcon size={17} />
            새 서비스 등록
          </Link>
        </div>
      </header>

      {error ? <ErrorBanner message={error} onRetry={() => setReloadTick((t) => t + 1)} /> : null}

      {loading ? (
        <PageLoading label="내 서비스를 불러오는 중…" />
      ) : !error && services.length === 0 ? (
        <EmptyState
          title="아직 등록한 서비스가 없어요"
          description="만든 서비스를 등록해 제일 먼저 발견되게 해보세요. 등록은 무료이고, 관리자 승인 후 공개돼요."
          action={
            <Link to="/submit" className="btn btn-coral">
              <PlusIcon size={17} />첫 서비스 등록하기
            </Link>
          }
        />
      ) : !error ? (
        <div className="dash-list">
          {services.map((service) => (
            <article className="dash-card card" key={service.id}>
              <div className="dash-card-main">
                <ServiceLogo name={service.name} logoUrl={service.logo_url} size={52} />
                <div className="dash-card-text">
                  <div className="dash-title-row">
                    <h3>
                      {service.status === 'approved' ? (
                        <Link to={`/s/${service.slug}`} className="dash-name-link">
                          {service.name}
                        </Link>
                      ) : (
                        service.name
                      )}
                    </h3>
                    <StatusBadge status={service.status} />
                  </div>
                  <p className="dash-tagline">{service.tagline}</p>
                  <div className="dash-meta">
                    {service.category ? <span className="card-cat">{service.category.name}</span> : null}
                    <span>등록 {formatDate(service.created_at)}</span>
                    <span className="dash-url">{displayUrl(service.url)}</span>
                  </div>
                  {service.status === 'rejected' ? (
                    <div className="dash-notice dash-notice--rejected">
                      <strong>반려 사유</strong>
                      <span>{service.reject_reason || '사유가 기록되지 않았어요.'}</span>
                    </div>
                  ) : null}
                  {service.status === 'pending' ? (
                    <p className="dash-hint">관리자 승인을 기다리고 있어요. 승인되면 탐색 페이지에 공개돼요.</p>
                  ) : null}
                  {service.status === 'hidden' ? (
                    <p className="dash-hint">
                      관리자가 비공개로 설정한 서비스예요. 문의는 oyc2902@gmail.com으로 보내 주세요.
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="dash-card-side">
                <dl className="dash-stats">
                  <div>
                    <dt>조회</dt>
                    <dd>{formatNumber(service.views_count)}</dd>
                  </div>
                  <div>
                    <dt>클릭</dt>
                    <dd>{formatNumber(service.clicks_count)}</dd>
                  </div>
                  <div>
                    <dt>좋아요</dt>
                    <dd>{formatNumber(service.likes_count)}</dd>
                  </div>
                </dl>
                <div className="dash-actions">
                  <Link to={`/me/services/${service.id}/edit`} className="btn btn-sm btn-outline">
                    <EditIcon size={15} />
                    수정
                  </Link>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger-outline"
                    onClick={() => setDeleteTarget(service)}
                  >
                    <TrashIcon size={15} />
                    삭제
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : null}

      <section className="danger-zone card">
        <div>
          <h2>계정 삭제</h2>
          <p className="muted-text">
            계정을 삭제하면 등록한 서비스, 좋아요, 로그인 정보가 모두 삭제되고 되돌릴 수 없어요.
          </p>
        </div>
        <button type="button" className="btn btn-danger-outline" onClick={() => setAccountModalOpen(true)}>
          계정 삭제
        </button>
      </section>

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
          <strong>{deleteTarget?.name}</strong> 서비스를 삭제하면 조회수·좋아요·신고 기록도 함께 사라지고,
          되돌릴 수 없어요.
        </p>
      </Modal>

      <Modal
        open={accountModalOpen}
        title="계정을 삭제할까요?"
        onClose={() => {
          if (!deletingAccount) setAccountModalOpen(false);
        }}
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setAccountModalOpen(false)}
              disabled={deletingAccount}
            >
              취소
            </button>
            <button type="button" className="btn btn-danger" onClick={confirmAccountDelete} disabled={deletingAccount}>
              {deletingAccount ? '삭제 중…' : '계정 삭제'}
            </button>
          </>
        }
      >
        <p>
          계정을 삭제하면 등록한 서비스 {formatNumber(services.length)}개, 좋아요, Google 계정으로 만든 로그인 정보가
          모두 삭제돼요. 한 번 삭제하면 되돌릴 수 없어요.
        </p>
      </Modal>
    </div>
  );
}
