import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LoginGate } from '../components/LoginGate';
import { ProfileAvatar } from '../components/ProfileAvatar';
import { ErrorBanner } from '../components/EmptyState';
import { PageLoading } from '../components/Spinner';
import { AlertIcon, UploadIcon, XIcon } from '../components/icons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { usePageTitle } from '../lib/hooks';
import { supabase } from '../lib/supabase';
import type { Profile } from '../lib/types';
import { uploadServiceImage } from '../lib/upload';
import { setOwnerProfileCache } from '../lib/ownerProfiles';
import { validateImageFile } from '../lib/utils';
import {
  PROFILE_LIMITS,
  validateProfileForm,
  type ProfileFormErrors,
} from '../lib/validation';

function fallbackDisplayName(user: { email?: string | null; user_metadata?: Record<string, unknown> }): string {
  const meta = user.user_metadata ?? {};
  const fullName = typeof meta.full_name === 'string' ? meta.full_name.trim() : '';
  const name = typeof meta.name === 'string' ? meta.name.trim() : '';
  if (fullName) return fullName;
  if (name) return name;
  if (user.email) return user.email.split('@')[0];
  return '';
}

export function ProfileEditPage() {
  usePageTitle('프로필 편집 — ShipPick');
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);

  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  const revokePreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  }, []);

  useEffect(() => revokePreview, [revokePreview]);

  const loadProfile = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setLoadError(null);
    const { data, error: err } = await supabase
      .from('profiles')
      .select('id, display_name, bio, website_url, avatar_url')
      .eq('id', user.id)
      .maybeSingle();

    if (err) {
      setLoadError('프로필을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
      setLoading(false);
      return;
    }

    if (data) {
      const p = data as Pick<Profile, 'display_name' | 'bio' | 'website_url' | 'avatar_url'>;
      setDisplayName(p.display_name ?? '');
      setBio(p.bio ?? '');
      setWebsiteUrl(p.website_url ?? '');
      setAvatarUrl(p.avatar_url ?? null);
    } else {
      // No row yet (e.g. signed up before the profile trigger existed): prefill from the Google account.
      setDisplayName(fallbackDisplayName(user));
      setBio('');
      setWebsiteUrl('');
      const metaAvatar = user.user_metadata?.avatar_url;
      setAvatarUrl(typeof metaAvatar === 'string' && metaAvatar ? metaAvatar : null);
    }
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    if (!authLoading && user) void loadProfile();
  }, [authLoading, user?.id, loadProfile, reloadTick]);

  function clearError(key: keyof ProfileFormErrors) {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Allow picking the same file again after "제거".
    event.target.value = '';
    if (!file) return;

    const check = validateImageFile(file);
    if (!check.ok) {
      setAvatarError(check.error ?? '이미지를 올릴 수 없어요.');
      return;
    }

    revokePreview();
    const preview = URL.createObjectURL(file);
    previewUrlRef.current = preview;
    setAvatarFile(file);
    setAvatarPreview(preview);
    setAvatarError(null);
  }

  function removeAvatar() {
    revokePreview();
    setAvatarFile(null);
    setAvatarPreview(null);
    setAvatarUrl(null);
    setAvatarError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || saving) return;

    const nextErrors = validateProfileForm({ displayName, bio, websiteUrl });
    setErrors(nextErrors);
    setFormError(null);
    setAvatarError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      let finalAvatarUrl = avatarUrl;
      if (avatarFile) {
        try {
          finalAvatarUrl = await uploadServiceImage(user.id, avatarFile);
        } catch (err) {
          const message =
            err instanceof Error && err.message ? err.message : '프로필 사진 업로드에 실패했어요.';
          setAvatarError(message);
          setFormError('프로필 사진을 올리지 못해 저장하지 않았어요. 잠시 후 다시 시도해 주세요.');
          return;
        }
      }

      const { error: err } = await supabase.from('profiles').upsert({
        id: user.id,
        display_name: displayName.trim(),
        bio: bio.trim(),
        website_url: websiteUrl.trim() || null,
        avatar_url: finalAvatarUrl,
      });
      if (err) throw err;

      showToast('프로필을 저장했어요.', 'success');
      setOwnerProfileCache(user.id, {
        display_name: displayName.trim(),
        avatar_url: finalAvatarUrl ?? null,
      });
      navigate(`/u/${user.id}`);
    } catch {
      setFormError('프로필 저장에 실패했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setSaving(false);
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
          title="프로필을 편집하려면 로그인이 필요해요"
          description="Google 계정으로 로그인하면 프로필 사진·이름·소개·웹사이트 링크를 설정하고 공개 프로필 페이지를 만들 수 있어요."
          returnTo="/me/profile"
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="container page">
        <PageLoading label="프로필을 불러오는 중…" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="container page form-page">
        <ErrorBanner message={loadError} onRetry={() => setReloadTick((t) => t + 1)} />
      </div>
    );
  }

  const avatarDisplay = avatarPreview ?? avatarUrl;
  const nameForAvatar = displayName.trim() || fallbackDisplayName(user) || '개발자';

  return (
    <div className="container page form-page profile-edit-page">
      <header className="page-head">
        <p className="eyebrow">MY PROFILE</p>
        <h1>프로필 편집</h1>
        <p className="page-sub">
          서비스 상세 페이지의 &ldquo;만든 사람&rdquo; 영역과 공개 프로필 페이지에 표시돼요.
        </p>
      </header>

      <form className="form-card card profile-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <span className="field-label">프로필 사진</span>
          <div className="profile-avatar-edit">
            <ProfileAvatar name={nameForAvatar} avatarUrl={avatarDisplay} size={88} />
            <div className="profile-avatar-actions">
              <button
                type="button"
                className="btn btn-sm btn-outline"
                onClick={() => fileInputRef.current?.click()}
                disabled={saving}
              >
                <UploadIcon size={15} />
                {avatarDisplay ? '사진 변경' : '사진 업로드'}
              </button>
              {avatarDisplay ? (
                <button type="button" className="btn btn-sm btn-ghost" onClick={removeAvatar} disabled={saving}>
                  <XIcon size={15} />
                  제거
                </button>
              ) : null}
              <p className="field-hint">정사각형 이미지를 권장해요. PNG·JPG·WEBP·GIF, 2MB 이하.</p>
            </div>
            <input
              ref={fileInputRef}
              id="profile-avatar-file"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="sr-only"
              onChange={handleAvatarChange}
            />
          </div>
          {avatarError ? (
            <p className="field-error" role="alert">
              <AlertIcon size={14} /> {avatarError}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field-label" htmlFor="profile-display-name">
            <span>
              이름 <span className="req">*</span>
            </span>
            <span className={`counter${displayName.length > PROFILE_LIMITS.displayName ? ' is-over' : ''}`}>
              {displayName.length}/{PROFILE_LIMITS.displayName}
            </span>
          </label>
          <input
            id="profile-display-name"
            type="text"
            className={`input${errors.displayName ? ' is-invalid' : ''}`}
            value={displayName}
            onChange={(e) => {
              setDisplayName(e.target.value);
              clearError('displayName');
            }}
            placeholder="예: 홍길동 / KeepTrackStudio"
            autoComplete="name"
            aria-invalid={Boolean(errors.displayName)}
          />
          {errors.displayName ? (
            <p className="field-error" role="alert">
              <AlertIcon size={14} /> {errors.displayName}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field-label" htmlFor="profile-bio">
            <span>소개</span>
            <span className={`counter${bio.length > PROFILE_LIMITS.bio ? ' is-over' : ''}`}>
              {bio.length}/{PROFILE_LIMITS.bio}
            </span>
          </label>
          <textarea
            id="profile-bio"
            className={`textarea${errors.bio ? ' is-invalid' : ''}`}
            rows={4}
            value={bio}
            onChange={(e) => {
              setBio(e.target.value);
              clearError('bio');
            }}
            placeholder={'어떤 것을 만드는 개발자인지 소개해 주세요. 줄바꿈은 그대로 표시돼요.'}
            aria-invalid={Boolean(errors.bio)}
          />
          {errors.bio ? (
            <p className="field-error" role="alert">
              <AlertIcon size={14} /> {errors.bio}
            </p>
          ) : (
            <p className="field-hint">프로필 페이지와 서비스 상세 페이지에 표시돼요. (선택)</p>
          )}
        </div>

        <div className="field">
          <label className="field-label" htmlFor="profile-website-url">
            <span>웹사이트 URL</span>
          </label>
          <input
            id="profile-website-url"
            type="url"
            inputMode="url"
            className={`input${errors.websiteUrl ? ' is-invalid' : ''}`}
            value={websiteUrl}
            onChange={(e) => {
              setWebsiteUrl(e.target.value);
              clearError('websiteUrl');
            }}
            placeholder="https://example.com"
            aria-invalid={Boolean(errors.websiteUrl)}
          />
          {errors.websiteUrl ? (
            <p className="field-error" role="alert">
              <AlertIcon size={14} /> {errors.websiteUrl}
            </p>
          ) : (
            <p className="field-hint">포트폴리오·블로그·스레드 등 나를 소개하는 링크를 입력해 주세요. (선택)</p>
          )}
        </div>

        {formError ? (
          <p className="form-error" role="alert">
            <AlertIcon size={15} /> {formError}
          </p>
        ) : null}

        <div className="form-actions profile-form-actions">
          <Link to="/me" className="btn btn-outline">
            취소
          </Link>
          <button type="submit" className="btn btn-coral" disabled={saving}>
            {saving ? '저장 중…' : '저장하기'}
          </button>
        </div>
      </form>
    </div>
  );
}
