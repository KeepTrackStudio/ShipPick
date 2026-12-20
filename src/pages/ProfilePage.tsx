import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ServiceCard } from '../components/ServiceCard';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { EmptyState, ErrorBanner } from '../components/EmptyState';
import { PageLoading } from '../components/Spinner';
import { ExternalIcon } from '../components/icons';
import { supabase } from '../lib/supabase';
import type { Profile, ServiceWithCategory } from '../lib/types';
import { displayUrl, formatNumber, isHttpUrl } from '../lib/utils';
import { usePageTitle } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';

const SERVICE_SELECT = '*, category:categories(id, slug, name)';

export function ProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const isOwner = Boolean(user && id && user.id === id);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [services, setServices] = useState<ServiceWithCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const displayName = profile?.display_name?.trim() || '개발자';

  usePageTitle(profile ? `${displayName} — ShipPick` : '개발자 프로필 — ShipPick');

  useEffect(() => {
    let cancelled = false;

    if (!id) {
      setNotFound(true);
      setLoading(false);
      return undefined;
    }

    async function run() {
      setLoading(true);
      setError(null);
      setNotFound(false);
      setProfile(null);
      setServices([]);

      const { data: profileRow, error: profileErr } = await supabase
        .from('profiles')
        .select('id, display_name, bio, website_url, avatar_url, created_at, updated_at')
        .eq('id', id)
        .maybeSingle();

      if (cancelled) return;
      if (profileErr) {
        setError('프로필을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
        setLoading(false);
        return;
      }
      if (!profileRow) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      setProfile(profileRow as Profile);

      const { data: serviceRows, error: servicesErr } = await supabase
        .from('services')
        .select(SERVICE_SELECT)
        .eq('owner_id', id)
        .eq('status', 'approved')
        .order('created_at', { ascending: false });

      if (cancelled) return;
      if (servicesErr) {
        // The profile itself loaded; show it without the service list rather than failing the page.
        setServices([]);
      } else {
        setServices((serviceRows ?? []) as ServiceWithCategory[]);
      }
      setLoading(false);
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [id, reloadTick]);

  if (loading) {
    return (
      <div className="container page profile-page">
        <PageLoading label="프로필을 불러오는 중…" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="container page profile-page">
        <ErrorBanner message={error} onRetry={() => setReloadTick((t) => t + 1)} />
      </div>
    );
  }

  if (notFound || !profile) {
    return (
      <div className="container page profile-page">
        <EmptyState
          title="프로필을 찾을 수 없어요"
          description="주소가 잘못되었거나 아직 공개되지 않은 프로필이에요."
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

  const bio = profile.bio?.trim() ?? '';
  const websiteUrl = profile.website_url?.trim() ?? '';
  const hasWebsite = websiteUrl.length > 0 && isHttpUrl(websiteUrl);

  return (
    <div className="container page profile-page">
      <header className="profile-head card">
        <ProfileAvatar name={displayName} avatarUrl={profile.avatar_url} size={96} />
        <div className="profile-info">
          <p className="eyebrow">DEVELOPER</p>
          <h1 className="profile-name">{displayName}</h1>
          {bio ? (
            <p className="profile-bio prewrap">{bio}</p>
          ) : (
            <p className="profile-bio profile-bio--empty">아직 소개가 없어요.</p>
          )}
          <div className="profile-actions">
            {isOwner ? (
              <Link to="/me/profile" className="btn btn-sm btn-coral">
                프로필 편집
              </Link>
            ) : null}
            {hasWebsite ? (
              <a
                className="btn btn-sm btn-outline profile-site"
                href={websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                웹사이트
                <span className="profile-site-host">{displayUrl(websiteUrl)}</span>
                <ExternalIcon size={14} />
              </a>
            ) : null}
            <span className="profile-count">공개 서비스 {formatNumber(services.length)}개</span>
          </div>
        </div>
      </header>

      <section className="profile-services section" aria-labelledby="profile-services-title">
        <div className="section-head">
          <div>
            <p className="eyebrow">SERVICES</p>
            <h2 id="profile-services-title">{displayName}님이 공개한 서비스</h2>
          </div>
        </div>
        {services.length === 0 ? (
          <EmptyState
            title="아직 공개된 서비스가 없어요"
            description="관리자 승인을 받은 서비스가 생기면 이곳에 표시돼요."
            action={
              <Link to="/browse" className="btn btn-outline">
                다른 서비스 탐색
              </Link>
            }
          />
        ) : (
          <div className="card-grid">
            {services.map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
