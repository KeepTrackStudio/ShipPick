import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GoogleIcon } from '../components/icons';
import { consumeReturnTo, useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { usePageTitle } from '../lib/hooks';

function safeRedirect(target: string | null): string {
  if (!target) return '/';
  if (!target.startsWith('/') || target.startsWith('//')) return '/';
  if (target.startsWith('/auth/callback')) return '/';
  return target;
}

export function AuthCallbackPage() {
  usePageTitle('로그인 확인 중 — ShipPick');
  const navigate = useNavigate();
  const { signInWithGoogle } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    function finish() {
      if (finishedRef.current) return;
      finishedRef.current = true;
      navigate(safeRedirect(consumeReturnTo()), { replace: true });
    }

    const url = new URL(window.location.href);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const oauthError =
      url.searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      url.searchParams.get('error') ||
      hashParams.get('error');
    if (oauthError) {
      setError('로그인에 실패했어요. 잠시 후 다시 시도해 주세요.');
      finishedRef.current = true;
      return undefined;
    }

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) finish();
    });

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (data.session?.user) finish();
      })
      .catch(() => undefined);

    const timeout = window.setTimeout(async () => {
      if (finishedRef.current) return;
      const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
      if (data.session?.user) {
        finish();
      } else {
        finishedRef.current = true;
        setError('로그인 세션을 확인하지 못했어요. 다시 로그인해 주세요.');
      }
    }, 8000);

    return () => {
      window.clearTimeout(timeout);
      subscription.subscription.unsubscribe();
    };
  }, [navigate]);

  return (
    <div className="container page">
      <section className="gate card callback-card">
        {error ? (
          <>
            <p className="eyebrow">SIGN IN</p>
            <h1>로그인을 마무리하지 못했어요</h1>
            <p className="gate-desc">{error}</p>
            <div className="callback-actions">
              <button
                type="button"
                className="btn btn-google"
                onClick={() => {
                  void signInWithGoogle('/').catch(() => setError('로그인을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.'));
                }}
              >
                <GoogleIcon size={18} />
                Google로 다시 로그인
              </button>
              <Link to="/" className="btn btn-outline">
                홈으로
              </Link>
            </div>
          </>
        ) : (
          <div className="callback-wait" role="status">
            <span className="spinner" aria-hidden="true" />
            <h1>로그인 확인 중…</h1>
            <p className="gate-desc">잠시만 기다려 주세요. 원래 보던 페이지로 바로 이동할게요.</p>
          </div>
        )}
      </section>
    </div>
  );
}
