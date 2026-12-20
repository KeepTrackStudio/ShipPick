import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { GoogleIcon } from './icons';

interface LoginGateProps {
  title: string;
  description: string;
  returnTo: string;
  footnote?: string;
}

export function LoginGate({ title, description, returnTo, footnote }: LoginGateProps) {
  const { signInWithGoogle } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin() {
    setBusy(true);
    setError(null);
    try {
      await signInWithGoogle(returnTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : '로그인을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.');
      setBusy(false);
    }
  }

  return (
    <section className="gate card">
      <p className="eyebrow">MEMBER ONLY</p>
      <h1>{title}</h1>
      <p className="gate-desc">{description}</p>
      <button type="button" className="btn btn-google" onClick={handleLogin} disabled={busy}>
        <GoogleIcon size={18} />
        {busy ? 'Google 로그인으로 이동 중…' : 'Google로 로그인'}
      </button>
      {error ? <p className="field-error">{error}</p> : null}
      <p className="gate-hint">
        {footnote ?? `로그인하면 이 화면(${returnTo})으로 다시 돌아와요.`}
        <br />
        로그인 없이도 <Link to="/browse">서비스 탐색</Link>은 자유롭게 이용할 수 있어요.
      </p>
    </section>
  );
}
