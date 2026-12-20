import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ServiceForm } from '../components/ServiceForm';
import { LoginGate } from '../components/LoginGate';
import { PageLoading } from '../components/Spinner';
import { CheckIcon } from '../components/icons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import type { ServicePayload } from '../lib/types';
import { usePageTitle } from '../lib/hooks';

export function SubmitPage() {
  usePageTitle('서비스 등록 — ShipPick');
  const { user, loading } = useAuth();
  const { showToast } = useToast();
  const [submitted, setSubmitted] = useState(false);
  const [formKey, setFormKey] = useState(0);

  async function handleSubmit(payload: ServicePayload) {
    if (!user) throw new Error('로그인이 필요해요. 다시 로그인한 뒤 시도해 주세요.');
    const { error } = await supabase
      .from('services')
      .insert({
        owner_id: user.id,
        name: payload.name,
        tagline: payload.tagline,
        url: payload.url,
        category_id: payload.category_id,
        description: payload.description,
        logo_url: payload.logo_url,
        screenshots: payload.screenshots,
        maker_name: payload.maker_name,
        maker_sns: payload.maker_sns,
        pricing: payload.pricing,
        platforms: payload.platforms,
      })
      .select('id')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new Error(
          '이미 등록되었거나 심사 중인 URL이에요. 같은 URL로는 한 번만 등록할 수 있어요. 내 대시보드에서 기존 서비스를 수정해 주세요.',
        );
      }
      throw new Error(`등록 신청에 실패했어요: ${error.message}`);
    }
    setSubmitted(true);
    showToast('등록 신청을 받았어요. 관리자 확인 후 공개돼요.', 'success');
    window.scrollTo({ top: 0 });
  }

  if (loading) {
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
          title="서비스를 등록하려면 로그인이 필요해요"
          description="Google 계정으로 로그인하면 만든 서비스를 등록하고 조회수·좋아요를 확인할 수 있어요. 12월 31일까지 무료로 등록할 수 있어요."
          returnTo="/submit"
        />
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="container page">
        <section className="success-card card">
          <span className="success-mark" aria-hidden="true">
            <CheckIcon size={28} />
          </span>
          <h1>등록 신청 완료!</h1>
          <p className="success-lead">관리자 승인 후 공개돼요.</p>
          <p className="muted-text">
            승인되면 탐색 페이지와 홈에 소개돼요. 반려된 경우에는 사유가 내 대시보드에 표시돼요.
            <br />
            진행 상황은 언제든 내 대시보드에서 확인할 수 있어요.
          </p>
          <div className="success-actions">
            <Link to="/me" className="btn btn-coral">
              내 대시보드로 가기
            </Link>
            <Link to="/browse" className="btn btn-outline">
              서비스 탐색
            </Link>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setSubmitted(false);
                setFormKey((k) => k + 1);
              }}
            >
              다른 서비스 등록
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="container page form-page">
      <header className="page-head">
        <p className="eyebrow">SUBMIT</p>
        <h1>내 서비스 등록</h1>
        <p className="page-sub">
          만든 서비스를 ShipPick에 소개해 보세요. 12월 31일까지 무료로 등록할 수 있고, 관리자 확인 후 공개돼요.
        </p>
      </header>

      <ServiceForm
        key={formKey}
        mode="create"
        submitLabel="등록 신청하기"
        submittingLabel="등록 신청 중…"
        notice={
          <>
            등록한 서비스는 <strong>관리자 확인 후 공개</strong>돼요. 승인 전까지는 나와 관리자만 볼 수 있어요.
          </>
        }
        onSubmit={handleSubmit}
      />
    </div>
  );
}
