import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCategories } from '../context/CategoriesContext';
import { useToast } from '../context/ToastContext';
import { ChevronDownIcon, GoogleIcon, MenuIcon, XIcon } from './icons';
import { useOwnerProfile } from '../lib/ownerProfiles';

export function Header() {
  const { user, loading, isAdmin, signInWithGoogle, signOut } = useAuth();
  const { activeCategories } = useCategories();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [catOpen, setCatOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCatOpen(false);
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!catOpen) return undefined;
    function handleOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setCatOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [catOpen]);

  async function handleLogin() {
    try {
      const returnTo =
        location.pathname === '/auth/callback' ? '/' : `${location.pathname}${location.search}`;
      await signInWithGoogle(returnTo);
    } catch {
      showToast('로그인을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    }
  }

  async function handleSignOut() {
    try {
      await signOut();
      showToast('로그아웃했어요.');
      navigate('/');
    } catch {
      showToast('로그아웃에 실패했어요. 잠시 후 다시 시도해 주세요.', 'error');
    }
  }

  const profile = useOwnerProfile(user?.id);
  const displayName: string =
    profile?.display_name?.trim() ||
    (user?.user_metadata?.full_name as string | undefined) ||
    (user?.user_metadata?.name as string | undefined) ||
    user?.email ||
    '내 계정';
  // Follow the profile edited on ShipPick (uploaded photo / removed photo);
  // fall back to the Google account photo only before a profile row exists.
  const avatarUrl: string | undefined = profile
    ? (profile.avatar_url ?? undefined)
    : ((user?.user_metadata?.avatar_url as string | undefined) || undefined);

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link to="/" className="brand" aria-label="ShipPick 홈">
          <img src="/logo.svg" alt="" width={30} height={30} />
          <span className="brand-word">ShipPick</span>
        </Link>

        <nav className="desktop-nav" aria-label="주요 메뉴">
          <NavLink to="/browse" className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}>
            서비스 탐색
          </NavLink>
          <div className="nav-dropdown" ref={dropdownRef}>
            <button
              type="button"
              className={`nav-link nav-drop-btn${catOpen ? ' is-open' : ''}`}
              aria-expanded={catOpen}
              aria-haspopup="true"
              onClick={() => setCatOpen((v) => !v)}
            >
              카테고리
              <ChevronDownIcon size={15} />
            </button>
            {catOpen ? (
              <div className="dropdown-panel" role="menu">
                {activeCategories.length === 0 ? (
                  <span className="dropdown-empty">표시할 카테고리가 없어요.</span>
                ) : (
                  activeCategories.map((c) => (
                    <Link
                      key={c.id}
                      role="menuitem"
                      to={`/browse?category=${encodeURIComponent(c.slug)}`}
                      className="dropdown-item"
                      onClick={() => setCatOpen(false)}
                    >
                      {c.name}
                    </Link>
                  ))
                )}
              </div>
            ) : null}
          </div>
          <NavLink to="/submit" className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}>
            서비스 등록
          </NavLink>
        </nav>

        <div className="header-spacer" />

        <div className="header-auth">
          {loading ? (
            <span className="skeleton header-auth-skeleton" aria-hidden="true" />
          ) : user ? (
            <>
              <Link to={`/u/${user.id}`} className="avatar-link" aria-label="내 프로필 보기" title="내 프로필 보기">
                {avatarUrl ? (
                  <img className="avatar" src={avatarUrl} alt="" width={28} height={28} referrerPolicy="no-referrer" />
                ) : (
                  <span className="avatar avatar--fallback" aria-hidden="true">
                    {Array.from(displayName)[0]?.toUpperCase() ?? 'U'}
                  </span>
                )}
              </Link>
              <NavLink to="/me" className={({ isActive }) => `nav-link nav-link--user${isActive ? ' is-active' : ''}`}>
                내 대시보드
              </NavLink>
              {isAdmin ? (
                <NavLink to="/admin" className={({ isActive }) => `nav-link nav-link--admin${isActive ? ' is-active' : ''}`}>
                  관리자
                </NavLink>
              ) : null}
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleSignOut}>
                로그아웃
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-google btn-sm" onClick={handleLogin}>
              <GoogleIcon size={16} />
              Google 로그인
            </button>
          )}
        </div>

        <button
          type="button"
          className="icon-btn menu-toggle"
          aria-label={mobileOpen ? '메뉴 닫기' : '메뉴 열기'}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((v) => !v)}
        >
          {mobileOpen ? <XIcon size={22} /> : <MenuIcon size={22} />}
        </button>
      </div>

      {mobileOpen ? (
        <div className="mobile-nav">
          <div className="container">
            <nav aria-label="모바일 메뉴" className="mobile-links">
              <Link to="/browse" className="mobile-link">
                서비스 탐색
              </Link>
              <Link to="/submit" className="mobile-link">
                서비스 등록
              </Link>
              {user ? (
                <>
                  <Link to="/me" className="mobile-link">
                    내 대시보드
                  </Link>
                  <Link to={`/u/${user.id}`} className="mobile-link">
                    내 프로필
                  </Link>
                  {isAdmin ? (
                    <Link to="/admin" className="mobile-link">
                      관리자
                    </Link>
                  ) : null}
                  <button type="button" className="btn btn-outline mobile-auth-btn" onClick={handleSignOut}>
                    로그아웃
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-google mobile-auth-btn" onClick={handleLogin}>
                  <GoogleIcon size={16} />
                  Google 로그인
                </button>
              )}
            </nav>
            {activeCategories.length > 0 ? (
              <div className="mobile-cats">
                <span className="mobile-cats-label">카테고리</span>
                <div className="chip-row">
                  {activeCategories.map((c) => (
                    <Link
                      key={c.id}
                      className="chip-btn chip-btn--sm"
                      to={`/browse?category=${encodeURIComponent(c.slug)}`}
                    >
                      {c.name}
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </header>
  );
}
