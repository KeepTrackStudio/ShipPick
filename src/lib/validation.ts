import { isHttpUrl, PLATFORM_OPTIONS } from './utils';

export interface ServiceFormInput {
  name: string;
  tagline: string;
  url: string;
  categoryId: string;
  description: string;
  makerName: string;
  makerSns: string;
  pricing: string;
}

export type ServiceFormErrors = Partial<Record<keyof ServiceFormInput, string>>;

export const LIMITS = {
  name: 60,
  tagline: 120,
  description: 5000,
  makerName: 60,
  makerSns: 300,
  reportReason: 200,
  reportDetail: 1000,
  rejectReason: 300,
  commentBody: 1000,
} as const;

const PRICING_VALUES = ['', 'free', 'freemium', 'paid'];

/** Client-side mirror of the DB checks in schema.sql so users get inline errors. */
export function validateServiceForm(input: ServiceFormInput): ServiceFormErrors {
  const errors: ServiceFormErrors = {};
  const name = input.name.trim();
  const tagline = input.tagline.trim();
  const url = input.url.trim();
  const makerSns = input.makerSns.trim();

  if (!name) errors.name = '서비스 이름을 입력해 주세요.';
  else if (name.length > LIMITS.name) errors.name = `서비스 이름은 ${LIMITS.name}자 이하로 입력해 주세요.`;

  if (!tagline) errors.tagline = '한 줄 소개를 입력해 주세요.';
  else if (tagline.length > LIMITS.tagline) {
    errors.tagline = `한 줄 소개는 ${LIMITS.tagline}자 이하로 입력해 주세요.`;
  }

  if (!url) errors.url = '서비스 URL을 입력해 주세요.';
  else if (!isHttpUrl(url)) errors.url = 'http:// 또는 https://로 시작하는 올바른 주소를 입력해 주세요.';

  if (!input.categoryId || !/^\d+$/.test(input.categoryId)) {
    errors.categoryId = '카테고리를 선택해 주세요.';
  }

  if (input.description.length > LIMITS.description) {
    errors.description = `상세 설명은 ${LIMITS.description}자 이하로 입력해 주세요.`;
  }

  if (input.makerName.trim().length > LIMITS.makerName) {
    errors.makerName = `개발자/팀 이름은 ${LIMITS.makerName}자 이하로 입력해 주세요.`;
  }

  if (makerSns) {
    if (makerSns.length > LIMITS.makerSns) {
      errors.makerSns = `SNS 링크는 ${LIMITS.makerSns}자 이하로 입력해 주세요.`;
    } else if (!isHttpUrl(makerSns)) {
      errors.makerSns = 'https://로 시작하는 링크를 입력해 주세요.';
    }
  }

  if (!PRICING_VALUES.includes(input.pricing)) {
    errors.pricing = '가격 정책 값을 확인해 주세요.';
  }

  return errors;
}

export const PROFILE_LIMITS = {
  displayName: 40,
  bio: 200,
} as const;

export interface ProfileFormInput {
  displayName: string;
  bio: string;
  websiteUrl: string;
}

export type ProfileFormErrors = Partial<Record<keyof ProfileFormInput, string>>;

/** Client-side validation for the developer profile editor (/me/profile). */
export function validateProfileForm(input: ProfileFormInput): ProfileFormErrors {
  const errors: ProfileFormErrors = {};
  const displayName = input.displayName.trim();
  const websiteUrl = input.websiteUrl.trim();

  if (!displayName) errors.displayName = '이름을 입력해 주세요.';
  else if (displayName.length > PROFILE_LIMITS.displayName) {
    errors.displayName = `이름은 ${PROFILE_LIMITS.displayName}자 이하로 입력해 주세요.`;
  }

  if (input.bio.length > PROFILE_LIMITS.bio) {
    errors.bio = `소개는 ${PROFILE_LIMITS.bio}자 이하로 입력해 주세요.`;
  }

  if (websiteUrl && !isHttpUrl(websiteUrl)) {
    errors.websiteUrl = 'http:// 또는 https://로 시작하는 올바른 주소를 입력해 주세요.';
  }

  return errors;
}

/**
 * Mirrors the service_comments body check in schema.sql §14:
 * char_length(trim(body)) between 1 and 1000.
 * Returns a Korean error message when invalid, or null when valid.
 */
export function validateCommentBody(body: string): string | null {
  const trimmed = body.trim();
  if (!trimmed) return '댓글 내용을 입력해 주세요.';
  if (trimmed.length > LIMITS.commentBody) {
    return `댓글은 ${LIMITS.commentBody}자 이하로 입력해 주세요.`;
  }
  return null;
}

export function normalizePlatforms(platforms: string[]): string[] {
  const allowed = new Set<string>(PLATFORM_OPTIONS);
  return Array.from(new Set(platforms.filter((p) => allowed.has(p))));
}

export function mapAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('23505') || lower.includes('duplicate key')) {
    return '이미 등록되었거나 심사 중인 URL이에요. 같은 URL로는 한 번만 등록할 수 있어요. 내 대시보드에서 기존 서비스를 수정해 주세요.';
  }
  return message;
}
