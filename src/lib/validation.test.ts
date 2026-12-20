import { describe, expect, it } from 'vitest';
import {
  LIMITS,
  mapAuthError,
  normalizePlatforms,
  validateCommentBody,
  validateProfileForm,
  validateServiceForm,
} from './validation';

const valid = {
  name: 'ShipPick',
  tagline: '좋은 서비스를 발견하는 곳',
  url: 'https://shippick.pages.dev',
  categoryId: '1',
  description: '',
  makerName: '',
  makerSns: '',
  pricing: '',
};

describe('validateServiceForm', () => {
  it('accepts a minimal valid service', () => {
    expect(validateServiceForm(valid)).toEqual({});
  });

  it('requires name, tagline, url and category', () => {
    const errors = validateServiceForm({
      ...valid,
      name: '   ',
      tagline: '',
      url: '',
      categoryId: '',
    });
    expect(Object.keys(errors).sort()).toEqual(['categoryId', 'name', 'tagline', 'url']);
  });

  it('enforces the same length limits as the database schema', () => {
    expect(validateServiceForm({ ...valid, name: 'a'.repeat(61) }).name).toBeTruthy();
    expect(validateServiceForm({ ...valid, tagline: '가'.repeat(121) }).tagline).toBeTruthy();
    expect(validateServiceForm({ ...valid, description: 'x'.repeat(5001) }).description).toBeTruthy();
    expect(validateServiceForm({ ...valid, makerName: 'n'.repeat(61) }).makerName).toBeTruthy();
    expect(validateServiceForm({ ...valid, name: 'a'.repeat(60) }).name).toBeUndefined();
  });

  it('validates URL protocol and optional SNS link', () => {
    expect(validateServiceForm({ ...valid, url: 'shippick.pages.dev' }).url).toBeTruthy();
    expect(validateServiceForm({ ...valid, url: 'http://ok.example' }).url).toBeUndefined();
    expect(validateServiceForm({ ...valid, makerSns: 'x.com/me' }).makerSns).toBeTruthy();
    expect(validateServiceForm({ ...valid, makerSns: 'https://x.com/me' }).makerSns).toBeUndefined();
  });

  it('only allows known pricing values', () => {
    expect(validateServiceForm({ ...valid, pricing: 'free' }).pricing).toBeUndefined();
    expect(validateServiceForm({ ...valid, pricing: 'freemium' }).pricing).toBeUndefined();
    expect(validateServiceForm({ ...valid, pricing: 'paid' }).pricing).toBeUndefined();
    expect(validateServiceForm({ ...valid, pricing: 'expensive' }).pricing).toBeTruthy();
  });
});

describe('normalizePlatforms', () => {
  it('keeps known platforms, dedupes and drops unknown values', () => {
    expect(normalizePlatforms(['web', 'ios', 'web', 'tv', 'pc'])).toEqual(['web', 'ios', 'pc']);
  });
});

describe('mapAuthError', () => {
  it('explains duplicate URLs', () => {
    expect(mapAuthError('duplicate key value (23505)')).toContain('URL');
    expect(mapAuthError('network error')).toBe('network error');
  });
});

describe('validateProfileForm', () => {
  const validProfile = { displayName: '홍길동', bio: '1인 개발자', websiteUrl: '' };

  it('accepts a minimal valid profile without a website', () => {
    expect(validateProfileForm(validProfile)).toEqual({});
  });

  it('requires a non-blank display name', () => {
    expect(validateProfileForm({ ...validProfile, displayName: '   ' }).displayName).toBeTruthy();
  });

  it('enforces the 40-character name and 200-character bio limits', () => {
    expect(validateProfileForm({ ...validProfile, displayName: '가'.repeat(40) }).displayName).toBeUndefined();
    expect(validateProfileForm({ ...validProfile, displayName: '가'.repeat(41) }).displayName).toBeTruthy();
    expect(validateProfileForm({ ...validProfile, bio: '가'.repeat(200) }).bio).toBeUndefined();
    expect(validateProfileForm({ ...validProfile, bio: '가'.repeat(201) }).bio).toBeTruthy();
  });

  it('only accepts http(s) website URLs when provided', () => {
    expect(validateProfileForm({ ...validProfile, websiteUrl: 'https://shippick.pages.dev' }).websiteUrl).toBeUndefined();
    expect(validateProfileForm({ ...validProfile, websiteUrl: 'http://example.com' }).websiteUrl).toBeUndefined();
    expect(validateProfileForm({ ...validProfile, websiteUrl: 'example.com' }).websiteUrl).toBeTruthy();
    expect(validateProfileForm({ ...validProfile, websiteUrl: 'javascript:alert(1)' }).websiteUrl).toBeTruthy();
  });
});

describe('validateCommentBody', () => {
  it('accepts a typical comment', () => {
    expect(validateCommentBody('유용하게 잘 쓰고 있어요.')).toBeNull();
    expect(LIMITS.commentBody).toBe(1000);
  });

  it('rejects empty or whitespace-only comments', () => {
    expect(validateCommentBody('')).toBeTruthy();
    expect(validateCommentBody('   \n\t ')).toBeTruthy();
  });

  it('measures the limit after trimming (same as the DB check)', () => {
    expect(validateCommentBody('a'.repeat(1000))).toBeNull();
    expect(validateCommentBody('  ' + 'a'.repeat(1000) + '  ')).toBeNull();
    expect(validateCommentBody('a'.repeat(1001))).toBeTruthy();
    expect(validateCommentBody('  ' + 'a'.repeat(1001) + '  ')).toBeTruthy();
  });
});
