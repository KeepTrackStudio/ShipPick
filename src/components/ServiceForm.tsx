import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { useAuth } from '../context/AuthContext';
import { useCategories } from '../context/CategoriesContext';
import { uploadServiceImage } from '../lib/upload';
import type { Pricing, ServicePayload } from '../lib/types';
import {
  MAX_SCREENSHOTS,
  PLATFORM_OPTIONS,
  platformLabel,
  validateImageFile,
} from '../lib/utils';
import { LIMITS, normalizePlatforms, validateServiceForm, type ServiceFormErrors } from '../lib/validation';
import { UploadIcon, XIcon } from './icons';

export interface ServiceFormInitial {
  name?: string;
  tagline?: string;
  url?: string;
  category_id?: number;
  description?: string | null;
  logo_url?: string | null;
  screenshots?: string[];
  maker_name?: string | null;
  maker_sns?: string | null;
  pricing?: string | null;
  platforms?: string[];
}

interface ServiceFormProps {
  mode: 'create' | 'edit';
  initial?: ServiceFormInitial;
  submitLabel: string;
  submittingLabel?: string;
  notice?: ReactNode;
  onSubmit: (payload: ServicePayload) => Promise<void>;
  onCancel?: () => void;
  cancelLabel?: string;
}

interface NewShot {
  file: File;
  preview: string;
}

const PRICING_CHOICES: { value: string; label: string; hint: string }[] = [
  { value: '', label: '선택 안 함', hint: '' },
  { value: 'free', label: '무료', hint: '전체 기능 무료' },
  { value: 'freemium', label: '부분 유료', hint: '무료 + 유료 플랜' },
  { value: 'paid', label: '유료', hint: '유료 결제 필요' },
];

function Counter({ value, max }: { value: number; max: number }) {
  return (
    <span className={`counter${value > max ? ' is-over' : ''}`}>
      {value}/{max}
    </span>
  );
}

export function ServiceForm({
  mode,
  initial,
  submitLabel,
  submittingLabel = '저장 중…',
  notice,
  onSubmit,
  onCancel,
  cancelLabel = '취소',
}: ServiceFormProps) {
  const { user } = useAuth();
  const { categories, loading: categoriesLoading } = useCategories();

  const [name, setName] = useState(initial?.name ?? '');
  const [tagline, setTagline] = useState(initial?.tagline ?? '');
  const [url, setUrl] = useState(initial?.url ?? '');
  const [categoryId, setCategoryId] = useState(initial?.category_id ? String(initial.category_id) : '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [makerName, setMakerName] = useState(initial?.maker_name ?? '');
  const [makerSns, setMakerSns] = useState(initial?.maker_sns ?? '');
  const [pricing, setPricing] = useState(initial?.pricing ?? '');
  const [platforms, setPlatforms] = useState<string[]>(normalizePlatforms(initial?.platforms ?? []));

  const [logoUrl, setLogoUrl] = useState<string | null>(initial?.logo_url ?? null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [existingShots, setExistingShots] = useState<string[]>(initial?.screenshots ?? []);
  const [newShots, setNewShots] = useState<NewShot[]>([]);

  const [errors, setErrors] = useState<ServiceFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const shotsInputRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.length = 0;
    };
  }, []);

  const logoDisplay = logoPreview ?? logoUrl;
  const shotTotal = existingShots.length + newShots.length;

  function clearError(key: keyof ServiceFormErrors) {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function handleLogoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const check = validateImageFile(file);
    if (!check.ok) {
      setImageError(check.error ?? '이미지를 올릴 수 없어요.');
      return;
    }
    setImageError(null);
    const preview = URL.createObjectURL(file);
    objectUrlsRef.current.push(preview);
    setLogoFile(file);
    setLogoPreview(preview);
  }

  function removeLogo() {
    setLogoFile(null);
    setLogoPreview(null);
    setLogoUrl(null);
  }

  function handleShotsChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;

    const remaining = MAX_SCREENSHOTS - shotTotal;
    if (remaining <= 0) {
      setImageError(`스크린샷은 최대 ${MAX_SCREENSHOTS}장까지 올릴 수 있어요.`);
      return;
    }

    const accepted: NewShot[] = [];
    let message: string | null = null;
    for (const file of files) {
      if (accepted.length >= remaining) {
        message = `스크린샷은 최대 ${MAX_SCREENSHOTS}장까지 올릴 수 있어요.`;
        break;
      }
      const check = validateImageFile(file);
      if (!check.ok) {
        message = `${file.name}: ${check.error ?? '올릴 수 없는 파일이에요.'}`;
        continue;
      }
      const preview = URL.createObjectURL(file);
      objectUrlsRef.current.push(preview);
      accepted.push({ file, preview });
    }
    if (accepted.length > 0) setNewShots((prev) => [...prev, ...accepted]);
    setImageError(message);
  }

  function removeExistingShot(index: number) {
    setExistingShots((prev) => prev.filter((_, i) => i !== index));
    setImageError(null);
  }

  function removeNewShot(index: number) {
    setNewShots((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((_, i) => i !== index);
    });
    setImageError(null);
  }

  function togglePlatform(value: string) {
    setPlatforms((prev) => (prev.includes(value) ? prev.filter((p) => p !== value) : [...prev, value]));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (!user) {
      setFormError('로그인 정보를 확인하지 못했어요. 다시 로그인한 뒤 시도해 주세요.');
      return;
    }

    const input = { name, tagline, url, categoryId, description, makerName, makerSns, pricing };
    const nextErrors = validateServiceForm(input);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      setFormError('입력한 내용 중 확인이 필요한 항목이 있어요.');
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>('.is-invalid');
        el?.focus({ preventScroll: false });
      });
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      let finalLogo = logoUrl;
      if (logoFile) {
        finalLogo = await uploadServiceImage(user.id, logoFile);
      }
      const finalShots = [...existingShots];
      for (const shot of newShots) {
        finalShots.push(await uploadServiceImage(user.id, shot.file));
      }

      const payload: ServicePayload = {
        name: name.trim(),
        tagline: tagline.trim(),
        url: url.trim(),
        category_id: Number(categoryId),
        description: description.trim() ? description.trim() : null,
        logo_url: finalLogo,
        screenshots: finalShots.slice(0, MAX_SCREENSHOTS),
        maker_name: makerName.trim() ? makerName.trim() : null,
        maker_sns: makerSns.trim() ? makerSns.trim() : null,
        pricing: pricing ? (pricing as Pricing) : null,
        platforms: normalizePlatforms(platforms),
      };
      await onSubmit(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : '저장에 실패했어요. 잠시 후 다시 시도해 주세요.';
      setFormError(message);
      requestAnimationFrame(() => errorRef.current?.scrollIntoView({ block: 'center' }));
    } finally {
      setSubmitting(false);
    }
  }

  const categoryOptions = categories.filter((c) => c.is_active || String(c.id) === categoryId);
  const fieldPrefix = mode === 'create' ? 'create' : 'edit';
  const errorClass = (key: keyof ServiceFormErrors) => (errors[key] ? ' is-invalid' : '');

  return (
    <form className="form-card" onSubmit={handleSubmit} noValidate>
      {notice ? <div className="form-notice">{notice}</div> : null}
      {formError ? (
        <div className="form-error" role="alert" ref={errorRef}>
          {formError}
        </div>
      ) : null}

      <fieldset className="form-fieldset">
        <legend className="form-section-title">
          <span className="step-index">01</span> 기본 정보
        </legend>

        <div className="field">
          <label className="field-label" htmlFor={`${fieldPrefix}-name`}>
            <span>
              서비스 이름 <span className="req">*</span>
            </span>
            <Counter value={name.length} max={LIMITS.name} />
          </label>
          <input
            id={`${fieldPrefix}-name`}
            className={`input${errorClass('name')}`}
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              clearError('name');
            }}
            maxLength={LIMITS.name + 20}
            placeholder="예: ShipPick"
            autoComplete="off"
            aria-invalid={Boolean(errors.name)}
          />
          {errors.name ? <p className="field-error">{errors.name}</p> : null}
        </div>

        <div className="field">
          <label className="field-label" htmlFor={`${fieldPrefix}-tagline`}>
            <span>
              한 줄 소개 <span className="req">*</span>
            </span>
            <Counter value={tagline.length} max={LIMITS.tagline} />
          </label>
          <input
            id={`${fieldPrefix}-tagline`}
            className={`input${errorClass('tagline')}`}
            type="text"
            value={tagline}
            onChange={(e) => {
              setTagline(e.target.value);
              clearError('tagline');
            }}
            maxLength={LIMITS.tagline + 20}
            placeholder="무엇을 해 주는 서비스인지 한 문장으로 소개해 주세요."
            aria-invalid={Boolean(errors.tagline)}
          />
          {errors.tagline ? <p className="field-error">{errors.tagline}</p> : null}
        </div>

        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor={`${fieldPrefix}-url`}>
              <span>
                서비스 URL <span className="req">*</span>
              </span>
            </label>
            <input
              id={`${fieldPrefix}-url`}
              className={`input${errorClass('url')}`}
              type="url"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                clearError('url');
              }}
              placeholder="https://example.com"
              inputMode="url"
              autoCapitalize="off"
              spellCheck={false}
              aria-invalid={Boolean(errors.url)}
              aria-describedby={`${fieldPrefix}-url-hint`}
            />
            <p className="field-hint" id={`${fieldPrefix}-url-hint`}>
              방문자가 “서비스 방문하기”를 누르면 이동하는 주소예요. 같은 URL은 한 번만 등록할 수 있어요.
            </p>
            {errors.url ? <p className="field-error">{errors.url}</p> : null}
          </div>

          <div className="field">
            <label className="field-label" htmlFor={`${fieldPrefix}-category`}>
              <span>
                카테고리 <span className="req">*</span>
              </span>
            </label>
            <select
              id={`${fieldPrefix}-category`}
              className={`select${errorClass('categoryId')}`}
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                clearError('categoryId');
              }}
              disabled={categoriesLoading}
              aria-invalid={Boolean(errors.categoryId)}
            >
              <option value="">{categoriesLoading ? '카테고리 불러오는 중…' : '카테고리 선택'}</option>
              {categoryOptions.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                  {c.is_active ? '' : ' (비활성)'}
                </option>
              ))}
            </select>
            {errors.categoryId ? <p className="field-error">{errors.categoryId}</p> : null}
          </div>
        </div>
      </fieldset>

      <fieldset className="form-fieldset">
        <legend className="form-section-title">
          <span className="step-index">02</span> 소개 자료
        </legend>

        <div className="field">
          <label className="field-label" htmlFor={`${fieldPrefix}-description`}>
            <span>상세 설명</span>
            <Counter value={description.length} max={LIMITS.description} />
          </label>
          <textarea
            id={`${fieldPrefix}-description`}
            className={`textarea${errorClass('description')}`}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              clearError('description');
            }}
            rows={7}
            placeholder={'어떤 문제를 해결하는 서비스인지, 누구에게 유용한지, 주요 기능은 무엇인지 적어 주세요.\n줄바꿈은 그대로 표시돼요.'}
            aria-invalid={Boolean(errors.description)}
          />
          {errors.description ? <p className="field-error">{errors.description}</p> : null}
        </div>

        <div className="field-row field-row--images">
          <div className="field">
            <span className="field-label">로고 이미지</span>
            <div className="uploader">
              {logoDisplay ? (
                <div className="upload-preview">
                  <img src={logoDisplay} alt="로고 미리보기" />
                  <button type="button" className="upload-remove" aria-label="로고 제거" onClick={removeLogo}>
                    <XIcon size={14} />
                  </button>
                </div>
              ) : null}
              <button type="button" className="upload-tile" onClick={() => logoInputRef.current?.click()}>
                <UploadIcon size={20} />
                <span>{logoDisplay ? '로고 변경' : '로고 올리기'}</span>
              </button>
              <input
                ref={logoInputRef}
                id={`${fieldPrefix}-logo`}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                onChange={handleLogoChange}
              />
            </div>
            <p className="field-hint">정사각형에 가까운 이미지를 권장해요. PNG·JPG·WEBP·GIF, 2MB 이하.</p>
          </div>

          <div className="field">
            <span className="field-label">
              <span>스크린샷</span>
              <span className="counter">
                {shotTotal}/{MAX_SCREENSHOTS}
              </span>
            </span>
            <div className="uploader">
              {existingShots.map((src, index) => (
                <div className="upload-preview upload-preview--shot" key={`existing-${src}`}>
                  <img src={src} alt={`스크린샷 ${index + 1}`} />
                  <button
                    type="button"
                    className="upload-remove"
                    aria-label={`스크린샷 ${index + 1} 제거`}
                    onClick={() => removeExistingShot(index)}
                  >
                    <XIcon size={14} />
                  </button>
                </div>
              ))}
              {newShots.map((shot, index) => (
                <div className="upload-preview upload-preview--shot" key={shot.preview}>
                  <img src={shot.preview} alt={`새 스크린샷 ${index + 1}`} />
                  <button
                    type="button"
                    className="upload-remove"
                    aria-label={`새 스크린샷 ${index + 1} 제거`}
                    onClick={() => removeNewShot(index)}
                  >
                    <XIcon size={14} />
                  </button>
                </div>
              ))}
              {shotTotal < MAX_SCREENSHOTS ? (
                <button
                  type="button"
                  className="upload-tile upload-tile--shot"
                  onClick={() => shotsInputRef.current?.click()}
                >
                  <UploadIcon size={20} />
                  <span>스크린샷 추가</span>
                </button>
              ) : null}
              <input
                ref={shotsInputRef}
                id={`${fieldPrefix}-screenshots`}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                multiple
                className="sr-only"
                onChange={handleShotsChange}
              />
            </div>
            <p className="field-hint">최대 3장. 서비스 화면이 잘 보이는 16:10 비율을 추천해요. 2MB 이하.</p>
          </div>
        </div>
        {imageError ? (
          <p className="field-error" role="alert">
            {imageError}
          </p>
        ) : null}
      </fieldset>

      <fieldset className="form-fieldset">
        <legend className="form-section-title">
          <span className="step-index">03</span> 만든 사람 · 이용 정보
        </legend>

        <div className="field-row">
          <div className="field">
            <label className="field-label" htmlFor={`${fieldPrefix}-maker-name`}>
              <span>개발자 / 팀 이름</span>
              <Counter value={makerName.length} max={LIMITS.makerName} />
            </label>
            <input
              id={`${fieldPrefix}-maker-name`}
              className={`input${errorClass('makerName')}`}
              type="text"
              value={makerName}
              onChange={(e) => {
                setMakerName(e.target.value);
                clearError('makerName');
              }}
              placeholder="예: KeepTrackStudio"
              aria-invalid={Boolean(errors.makerName)}
            />
            {errors.makerName ? <p className="field-error">{errors.makerName}</p> : null}
          </div>

          <div className="field">
            <label className="field-label" htmlFor={`${fieldPrefix}-maker-sns`}>
              <span>개발자 SNS · 링크</span>
            </label>
            <input
              id={`${fieldPrefix}-maker-sns`}
              className={`input${errorClass('makerSns')}`}
              type="url"
              value={makerSns}
              onChange={(e) => {
                setMakerSns(e.target.value);
                clearError('makerSns');
              }}
              placeholder="https://x.com/yourhandle"
              inputMode="url"
              autoCapitalize="off"
              spellCheck={false}
              aria-invalid={Boolean(errors.makerSns)}
            />
            {errors.makerSns ? <p className="field-error">{errors.makerSns}</p> : null}
          </div>
        </div>

        <div className="field">
          <span className="field-label">가격 정책</span>
          <div className="option-row" role="radiogroup" aria-label="가격 정책">
            {PRICING_CHOICES.map((choice) => (
              <label key={choice.value || 'none'} className="option-pill">
                <input
                  type="radio"
                  name={`${fieldPrefix}-pricing`}
                  value={choice.value}
                  checked={pricing === choice.value}
                  onChange={() => setPricing(choice.value)}
                />
                <span>{choice.label}</span>
                {choice.hint ? <span className="option-hint">{choice.hint}</span> : null}
              </label>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field-label">지원 플랫폼</span>
          <div className="option-row" role="group" aria-label="지원 플랫폼">
            {PLATFORM_OPTIONS.map((platform) => (
              <label key={platform} className="option-pill">
                <input
                  type="checkbox"
                  checked={platforms.includes(platform)}
                  onChange={() => togglePlatform(platform)}
                />
                <span>{platformLabel(platform)}</span>
              </label>
            ))}
          </div>
          <p className="field-hint">해당하는 플랫폼을 모두 선택해 주세요.</p>
        </div>
      </fieldset>

      <div className="form-actions">
        {onCancel ? (
          <button type="button" className="btn btn-outline" onClick={onCancel} disabled={submitting}>
            {cancelLabel}
          </button>
        ) : null}
        <button type="submit" className="btn btn-coral" disabled={submitting}>
          {submitting ? submittingLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}
