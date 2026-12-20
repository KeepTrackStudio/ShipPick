import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ErrorBanner } from '../../components/EmptyState';
import { PageLoading } from '../../components/Spinner';
import { useCategories } from '../../context/CategoriesContext';
import { useToast } from '../../context/ToastContext';
import { supabase } from '../../lib/supabase';
import type { Category } from '../../lib/types';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

interface Draft {
  name: string;
  sort_order: string;
}

export function CategoriesTab() {
  const { categories, loading, error, reload } = useCategories();
  const { showToast } = useToast();

  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [savingId, setSavingId] = useState<number | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const [newName, setNewName] = useState('');
  const [newSlug, setNewSlug] = useState('');
  const [newOrder, setNewOrder] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const next: Record<number, Draft> = {};
    for (const c of categories) {
      next[c.id] = { name: c.name, sort_order: String(c.sort_order) };
    }
    setDrafts(next);
  }, [categories]);

  const nextSortOrder = useMemo(
    () => (categories.length === 0 ? 1 : Math.max(...categories.map((c) => c.sort_order)) + 1),
    [categories],
  );

  function updateDraft(id: number, patch: Partial<Draft>) {
    setDrafts((prev) => ({ ...prev, [id]: { ...(prev[id] ?? { name: '', sort_order: '0' }), ...patch } }));
  }

  async function createCategory(event: FormEvent) {
    event.preventDefault();
    if (creating) return;
    const name = newName.trim();
    const slug = newSlug.trim().toLowerCase();
    const orderText = newOrder.trim();

    if (!name) {
      setFormError('카테고리 이름을 입력해 주세요.');
      return;
    }
    if (name.length > 30) {
      setFormError('카테고리 이름은 30자 이하로 입력해 주세요.');
      return;
    }
    if (!SLUG_RE.test(slug)) {
      setFormError('slug는 영문 소문자·숫자·하이픈(-)으로 입력해 주세요. 예: ai-tools');
      return;
    }
    const sortOrder = orderText === '' ? nextSortOrder : Number(orderText);
    if (!Number.isInteger(sortOrder)) {
      setFormError('순서는 정수로 입력해 주세요.');
      return;
    }

    setCreating(true);
    setFormError(null);
    const { error: err } = await supabase.from('categories').insert({ name, slug, sort_order: sortOrder });
    if (err) {
      setFormError(
        err.code === '23505'
          ? '이미 같은 이름 또는 slug의 카테고리가 있어요.'
          : `카테고리를 추가하지 못했어요: ${err.message}`,
      );
    } else {
      showToast(`“${name}” 카테고리를 추가했어요.`, 'success');
      setNewName('');
      setNewSlug('');
      setNewOrder('');
      await reload();
    }
    setCreating(false);
  }

  async function saveRow(category: Category) {
    if (savingId !== null) return;
    const draft = drafts[category.id];
    if (!draft) return;
    const name = draft.name.trim();
    const sortOrder = Number(draft.sort_order);

    if (!name) {
      showToast('카테고리 이름을 입력해 주세요.', 'error');
      return;
    }
    if (!Number.isInteger(sortOrder)) {
      showToast('순서는 정수로 입력해 주세요.', 'error');
      return;
    }
    setSavingId(category.id);
    const { error: err } = await supabase
      .from('categories')
      .update({ name, sort_order: sortOrder })
      .eq('id', category.id);
    if (err) {
      showToast(
        err.code === '23505'
          ? '같은 이름의 카테고리가 이미 있어요.'
          : '카테고리를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.',
        'error',
      );
    } else {
      showToast(`“${name}” 카테고리를 저장했어요.`, 'success');
      await reload();
    }
    setSavingId(null);
  }

  async function toggleActive(category: Category) {
    if (togglingId !== null) return;
    setTogglingId(category.id);
    const next = !category.is_active;
    const { error: err } = await supabase.from('categories').update({ is_active: next }).eq('id', category.id);
    if (err) {
      showToast('카테고리 활성 상태를 바꾸지 못했어요.', 'error');
    } else {
      showToast(next ? `“${category.name}” 카테고리를 활성화했어요.` : `“${category.name}” 카테고리를 비활성화했어요.`, 'success');
      await reload();
    }
    setTogglingId(null);
  }

  if (loading && categories.length === 0) return <PageLoading label="카테고리를 불러오는 중…" />;
  if (error && categories.length === 0) return <ErrorBanner message={error} onRetry={() => void reload()} />;

  return (
    <div>
      <div className="admin-section-head">
        <h2>카테고리</h2>
        <p className="muted-text">
          이름과 순서를 바꾸거나 활성 상태를 전환할 수 있어요. 비활성 카테고리는 등록 폼과 탐색 필터에서 숨겨져요.
        </p>
      </div>

      <form className="cat-create card" onSubmit={createCategory} noValidate>
        <h3>새 카테고리 추가</h3>
        <div className="cat-create-grid">
          <div className="field">
            <label className="field-label" htmlFor="cat-new-name">
              <span>
                이름 <span className="req">*</span>
              </span>
            </label>
            <input
              id="cat-new-name"
              className="input"
              type="text"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                setFormError(null);
              }}
              maxLength={30}
              placeholder="예: 마케팅"
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="cat-new-slug">
              <span>
                slug <span className="req">*</span>
              </span>
            </label>
            <input
              id="cat-new-slug"
              className="input mono"
              type="text"
              value={newSlug}
              onChange={(e) => {
                setNewSlug(e.target.value.toLowerCase());
                setFormError(null);
              }}
              maxLength={30}
              placeholder="예: marketing"
              autoCapitalize="off"
              spellCheck={false}
            />
            <p className="field-hint">영문 소문자, 숫자, 하이픈(-)만 사용해요.</p>
          </div>
          <div className="field field--order">
            <label className="field-label" htmlFor="cat-new-order">
              <span>순서</span>
            </label>
            <input
              id="cat-new-order"
              className="input"
              type="number"
              value={newOrder}
              onChange={(e) => {
                setNewOrder(e.target.value);
                setFormError(null);
              }}
              placeholder={String(nextSortOrder)}
            />
          </div>
        </div>
        {formError ? (
          <p className="field-error" role="alert">
            {formError}
          </p>
        ) : null}
        <div className="cat-create-actions">
          <button type="submit" className="btn btn-primary" disabled={creating}>
            {creating ? '추가 중…' : '카테고리 추가'}
          </button>
        </div>
      </form>

      <div className="cat-list">
        {categories.map((category) => {
          const draft = drafts[category.id] ?? { name: category.name, sort_order: String(category.sort_order) };
          const dirty = draft.name.trim() !== category.name || draft.sort_order !== String(category.sort_order);
          const isSaving = savingId === category.id;
          const isToggling = togglingId === category.id;
          return (
            <div className={`cat-row card${category.is_active ? '' : ' cat-row--inactive'}`} key={category.id}>
              <div className="cat-row-slug">
                <span className="mono cat-slug">{category.slug}</span>
                <span className="cat-id">#{category.id}</span>
              </div>
              <div className="cat-row-fields">
                <label className="sr-only" htmlFor={`cat-name-${category.id}`}>
                  카테고리 이름
                </label>
                <input
                  id={`cat-name-${category.id}`}
                  className="input"
                  type="text"
                  value={draft.name}
                  onChange={(e) => updateDraft(category.id, { name: e.target.value })}
                  maxLength={30}
                />
                <label className="sr-only" htmlFor={`cat-order-${category.id}`}>
                  순서
                </label>
                <input
                  id={`cat-order-${category.id}`}
                  className="input cat-order-input"
                  type="number"
                  value={draft.sort_order}
                  onChange={(e) => updateDraft(category.id, { sort_order: e.target.value })}
                />
              </div>
              <div className="cat-row-actions">
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => saveRow(category)}
                  disabled={!dirty || isSaving}
                >
                  {isSaving ? '저장 중…' : '저장'}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${category.is_active ? 'btn-outline' : 'btn-primary'}`}
                  onClick={() => toggleActive(category)}
                  disabled={isToggling}
                >
                  {category.is_active ? '활성 (클릭 시 비활성)' : '비활성 (클릭 시 활성)'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
