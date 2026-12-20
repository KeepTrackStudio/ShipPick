import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ProfileAvatar } from './ProfileAvatar';
import { Modal } from './Modal';
import { ErrorBanner } from './EmptyState';
import { AlertIcon, EditIcon, GoogleIcon, TrashIcon } from './icons';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import type { CommentAuthor, ServiceComment } from '../lib/types';
import { formatDateTime } from '../lib/utils';
import { LIMITS, validateCommentBody } from '../lib/validation';

interface CommentsSectionProps {
  serviceId: string;
  serviceOwnerId: string;
  /** Where Google sign-in should return to (the service detail path). */
  returnTo: string;
}

const COMMENT_SELECT = 'id, service_id, user_id, parent_id, body, created_at, updated_at';

const EDIT_WINDOW_MS = 1000;

function byCreatedAt(a: ServiceComment, b: ServiceComment): number {
  return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
}

function wasEdited(comment: ServiceComment): boolean {
  const created = new Date(comment.created_at).getTime();
  const updated = new Date(comment.updated_at).getTime();
  return Number.isFinite(created) && Number.isFinite(updated) && updated - created > EDIT_WINDOW_MS;
}

function authorName(author: CommentAuthor | null | undefined): string {
  const name = author?.display_name?.trim();
  return name || '사용자';
}

export function CommentsSection({ serviceId, serviceOwnerId, returnTo }: CommentsSectionProps) {
  const { user, loading: authLoading, isAdmin, signInWithGoogle } = useAuth();
  const { showToast } = useToast();

  const [comments, setComments] = useState<ServiceComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [profiles, setProfiles] = useState<Record<string, CommentAuthor | null>>({});
  const requestedProfilesRef = useRef<Set<string>>(new Set());

  const [newBody, setNewBody] = useState('');
  const [postError, setPostError] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const postingRef = useRef(false);

  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [replyError, setReplyError] = useState<string | null>(null);
  const [replyPosting, setReplyPosting] = useState(false);
  const replyPostingRef = useRef(false);

  const [editId, setEditId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const editSavingRef = useRef(false);

  const [deleteTarget, setDeleteTarget] = useState<ServiceComment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);

  const [loginBusy, setLoginBusy] = useState(false);

  // Load comments for the service.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    supabase
      .from('service_comments')
      .select(COMMENT_SELECT)
      .eq('service_id', serviceId)
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setLoadError('댓글을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
          setLoading(false);
          return;
        }
        setComments((data ?? []) as ServiceComment[]);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [serviceId, reloadTick]);

  // When the service changes, clear per-service UI state.
  useEffect(() => {
    setComments([]);
    setNewBody('');
    setPostError(null);
    setReplyTo(null);
    setReplyBody('');
    setReplyError(null);
    setEditId(null);
    setEditBody('');
    setEditError(null);
    setDeleteTarget(null);
  }, [serviceId]);

  // Fetch author profiles in one batch for any new user ids (authors + the service owner).
  useEffect(() => {
    const ids = new Set<string>(comments.map((c) => c.user_id));
    if (serviceOwnerId) ids.add(serviceOwnerId);
    const missing = Array.from(ids).filter((id) => !requestedProfilesRef.current.has(id));
    if (missing.length === 0) return;

    for (const id of missing) requestedProfilesRef.current.add(id);

    supabase
      .from('profiles')
      .select('id, display_name, avatar_url')
      .in('id', missing)
      .then(({ data, error }) => {
        if (error) {
          // Let a later effect retry; keep rendering with the fallback name.
          for (const id of missing) requestedProfilesRef.current.delete(id);
          return;
        }
        const rows = (data ?? []) as { id: string; display_name?: string | null; avatar_url?: string | null }[];
        setProfiles((prev) => {
          const next = { ...prev };
          for (const id of missing) next[id] = null;
          for (const row of rows) {
            next[row.id] = {
              display_name: (row.display_name ?? '').trim(),
              avatar_url: row.avatar_url ?? null,
            };
          }
          return next;
        });
      });
  }, [comments, serviceOwnerId]);

  const topLevel = useMemo(() => comments.filter((c) => c.parent_id === null).sort(byCreatedAt), [comments]);

  const repliesByParent = useMemo(() => {
    const map = new Map<string, ServiceComment[]>();
    for (const comment of comments) {
      if (!comment.parent_id) continue;
      const list = map.get(comment.parent_id) ?? [];
      list.push(comment);
      map.set(comment.parent_id, list);
    }
    for (const list of map.values()) list.sort(byCreatedAt);
    return map;
  }, [comments]);

  const total = comments.length;

  const handleLogin = useCallback(async () => {
    if (loginBusy) return;
    setLoginBusy(true);
    try {
      await signInWithGoogle(returnTo);
    } catch {
      setLoginBusy(false);
      showToast('로그인을 시작하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    }
  }, [loginBusy, returnTo, showToast, signInWithGoogle]);

  async function handlePost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || postingRef.current) return;
    const invalid = validateCommentBody(newBody);
    if (invalid) {
      setPostError(invalid);
      return;
    }
    postingRef.current = true;
    setPosting(true);
    setPostError(null);
    try {
      const { data, error } = await supabase
        .from('service_comments')
        .insert({ service_id: serviceId, user_id: user.id, parent_id: null, body: newBody.trim() })
        .select(COMMENT_SELECT)
        .single();
      if (error || !data) throw error ?? new Error('empty response');
      setComments((prev) => [...prev, data as ServiceComment]);
      setNewBody('');
      showToast('댓글을 등록했어요.', 'success');
    } catch {
      setPostError('댓글 등록에 실패했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      postingRef.current = false;
      setPosting(false);
    }
  }

  function toggleReply(commentId: string) {
    if (replyTo === commentId) {
      setReplyTo(null);
      setReplyBody('');
      setReplyError(null);
      return;
    }
    setReplyTo(commentId);
    setReplyBody('');
    setReplyError(null);
  }

  async function handleReply(event: FormEvent<HTMLFormElement>, parentId: string) {
    event.preventDefault();
    if (!user || replyPostingRef.current) return;
    const invalid = validateCommentBody(replyBody);
    if (invalid) {
      setReplyError(invalid);
      return;
    }
    replyPostingRef.current = true;
    setReplyPosting(true);
    setReplyError(null);
    try {
      const { data, error } = await supabase
        .from('service_comments')
        .insert({ service_id: serviceId, user_id: user.id, parent_id: parentId, body: replyBody.trim() })
        .select(COMMENT_SELECT)
        .single();
      if (error || !data) throw error ?? new Error('empty response');
      setComments((prev) => [...prev, data as ServiceComment]);
      setReplyTo(null);
      setReplyBody('');
      showToast('답글을 등록했어요.', 'success');
    } catch {
      setReplyError('답글 등록에 실패했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      replyPostingRef.current = false;
      setReplyPosting(false);
    }
  }

  function startEdit(comment: ServiceComment) {
    setEditId(comment.id);
    setEditBody(comment.body);
    setEditError(null);
    setReplyTo((current) => (current === comment.id ? null : current));
  }

  function cancelEdit() {
    setEditId(null);
    setEditBody('');
    setEditError(null);
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>, comment: ServiceComment) {
    event.preventDefault();
    if (!user || editSavingRef.current) return;
    const invalid = validateCommentBody(editBody);
    if (invalid) {
      setEditError(invalid);
      return;
    }
    const trimmed = editBody.trim();
    if (trimmed === comment.body) {
      cancelEdit();
      return;
    }
    editSavingRef.current = true;
    setEditSaving(true);
    setEditError(null);
    try {
      const { data, error } = await supabase
        .from('service_comments')
        .update({ body: trimmed })
        .eq('id', comment.id)
        .select(COMMENT_SELECT)
        .single();
      if (error || !data) throw error ?? new Error('empty response');
      setComments((prev) => prev.map((item) => (item.id === comment.id ? (data as ServiceComment) : item)));
      cancelEdit();
      showToast('댓글을 수정했어요.', 'success');
    } catch {
      setEditError('댓글 수정에 실패했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      editSavingRef.current = false;
      setEditSaving(false);
    }
  }

  function requestDelete(comment: ServiceComment) {
    if (deletingRef.current) return;
    setDeleteTarget(comment);
  }

  async function confirmDelete() {
    if (!deleteTarget || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    try {
      const { error } = await supabase.from('service_comments').delete().eq('id', deleteTarget.id);
      if (error) throw error;
      const removedId = deleteTarget.id;
      setComments((prev) => prev.filter((c) => c.id !== removedId && c.parent_id !== removedId));
      if (editId === removedId) cancelEdit();
      if (replyTo === removedId) {
        setReplyTo(null);
        setReplyBody('');
        setReplyError(null);
      }
      setDeleteTarget(null);
      showToast('댓글을 삭제했어요.', 'success');
    } catch {
      showToast('댓글을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  }

  function renderAuthor(comment: ServiceComment) {
    const author = profiles[comment.user_id];
    const name = authorName(author);
    return (
      <div className="comment-author-row">
        <Link to={`/u/${comment.user_id}`} className="comment-author">
          <ProfileAvatar name={name} avatarUrl={author?.avatar_url ?? null} size={32} />
          <span className="comment-author-name">{name}</span>
        </Link>
        {comment.user_id === serviceOwnerId ? <span className="comment-owner-badge">만든 사람</span> : null}
      </div>
    );
  }

  function renderComment(comment: ServiceComment, isReply: boolean) {
    const isOwn = Boolean(user && user.id === comment.user_id);
    const canDelete = isOwn || isAdmin;
    const canReply = Boolean(user) && !isReply;
    const editing = editId === comment.id;
    const edited = wasEdited(comment);
    const replyOpen = replyTo === comment.id;

    return (
      <li key={comment.id} className={`comment${isReply ? ' comment--reply' : ''}`}>
        <div className="comment-head">
          {renderAuthor(comment)}
          <span className="comment-meta">
            <time dateTime={comment.created_at}>{formatDateTime(comment.created_at)}</time>
            {edited ? <span className="comment-edited"> (수정됨)</span> : null}
          </span>
        </div>

        {editing ? (
          <form className="comment-inline-form" onSubmit={(event) => void saveEdit(event, comment)}>
            <label className="sr-only" htmlFor={`comment-edit-${comment.id}`}>
              댓글 수정
            </label>
            <textarea
              id={`comment-edit-${comment.id}`}
              className={`textarea${editError ? ' is-invalid' : ''}`}
              value={editBody}
              onChange={(event) => {
                setEditBody(event.target.value);
                setEditError(null);
              }}
              rows={3}
              disabled={editSaving}
              aria-invalid={Boolean(editError)}
            />
            <div className="comment-inline-foot">
              <span className={`counter${editBody.length > LIMITS.commentBody ? ' is-over' : ''}`}>
                {editBody.length}/{LIMITS.commentBody}
              </span>
              <div className="comment-inline-actions">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={cancelEdit}
                  disabled={editSaving}
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={editSaving || !editBody.trim()}
                >
                  {editSaving ? '저장 중…' : '저장'}
                </button>
              </div>
            </div>
            {editError ? (
              <p className="field-error" role="alert">
                <AlertIcon size={14} /> {editError}
              </p>
            ) : null}
          </form>
        ) : (
          <p className="comment-body">{comment.body}</p>
        )}

        {!editing ? (
          <div className="comment-actions">
            {canReply ? (
              <button
                type="button"
                className="comment-action"
                onClick={() => toggleReply(comment.id)}
                aria-expanded={replyOpen}
              >
                {replyOpen ? '답글 취소' : '답글'}
              </button>
            ) : null}
            {isOwn ? (
              <button type="button" className="comment-action" onClick={() => startEdit(comment)}>
                <EditIcon size={13} /> 수정
              </button>
            ) : null}
            {canDelete ? (
              <button
                type="button"
                className="comment-action comment-action--danger"
                onClick={() => requestDelete(comment)}
              >
                <TrashIcon size={13} /> 삭제
              </button>
            ) : null}
          </div>
        ) : null}

        {replyOpen && user ? (
          <form className="comment-inline-form comment-reply-form" onSubmit={(event) => void handleReply(event, comment.id)}>
            <label className="field-label" htmlFor={`comment-reply-${comment.id}`}>
              <span>답글 남기기</span>
              <span className={`counter${replyBody.length > LIMITS.commentBody ? ' is-over' : ''}`}>
                {replyBody.length}/{LIMITS.commentBody}
              </span>
            </label>
            <textarea
              id={`comment-reply-${comment.id}`}
              className={`textarea${replyError ? ' is-invalid' : ''}`}
              value={replyBody}
              onChange={(event) => {
                setReplyBody(event.target.value);
                setReplyError(null);
              }}
              placeholder="답글을 남겨 주세요. (최대 1000자)"
              rows={2}
              disabled={replyPosting}
              aria-invalid={Boolean(replyError)}
            />
            {replyError ? (
              <p className="field-error" role="alert">
                <AlertIcon size={14} /> {replyError}
              </p>
            ) : null}
            <div className="comment-inline-actions">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => toggleReply(comment.id)}
                disabled={replyPosting}
              >
                취소
              </button>
              <button
                type="submit"
                className="btn btn-primary btn-sm"
                disabled={replyPosting || !replyBody.trim()}
              >
                {replyPosting ? '등록 중…' : '답글 등록'}
              </button>
            </div>
          </form>
        ) : null}

        {!isReply && (repliesByParent.get(comment.id)?.length ?? 0) > 0 ? (
          <ul className="comment-replies">
            {repliesByParent.get(comment.id)!.map((reply) => renderComment(reply, true))}
          </ul>
        ) : null}
      </li>
    );
  }

  return (
    <section className="comments card" id="comments" aria-labelledby="comments-title">
      <h2 id="comments-title" className="comments-title">
        댓글 <span className="comment-count">{total}</span>
      </h2>

      {authLoading ? (
        <div className="comment-auth-loading" aria-hidden="true">
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line" />
        </div>
      ) : user ? (
        <form className="comment-form" onSubmit={(event) => void handlePost(event)}>
          <label className="field-label" htmlFor="comment-body">
            <span>댓글 남기기</span>
            <span className={`counter${newBody.length > LIMITS.commentBody ? ' is-over' : ''}`}>
              {newBody.length}/{LIMITS.commentBody}
            </span>
          </label>
          <textarea
            id="comment-body"
            className={`textarea${postError ? ' is-invalid' : ''}`}
            value={newBody}
            onChange={(event) => {
              setNewBody(event.target.value);
              setPostError(null);
            }}
            placeholder="이 서비스에 대한 의견을 남겨 주세요. (최대 1000자)"
            rows={3}
            disabled={posting}
            aria-invalid={Boolean(postError)}
          />
          {postError ? (
            <p className="field-error" role="alert">
              <AlertIcon size={14} /> {postError}
            </p>
          ) : null}
          <div className="comment-form-foot">
            <span className="field-hint">욕설·비방·광고성 댓글은 예고 없이 삭제될 수 있어요.</span>
            <button type="submit" className="btn btn-primary btn-sm" disabled={posting || !newBody.trim()}>
              {posting ? '등록 중…' : '댓글 등록'}
            </button>
          </div>
        </form>
      ) : (
        <div className="comment-login-prompt">
          <p>댓글을 남기려면 Google로 로그인하세요.</p>
          <button type="button" className="btn btn-google btn-sm" onClick={() => void handleLogin()} disabled={loginBusy}>
            <GoogleIcon size={16} />
            {loginBusy ? '로그인으로 이동 중…' : 'Google로 로그인'}
          </button>
        </div>
      )}

      {loading ? (
        <div className="comment-list comment-list--loading" aria-hidden="true">
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line skeleton-line--short" />
          <div className="skeleton skeleton-line" />
        </div>
      ) : loadError ? (
        <ErrorBanner message={loadError} onRetry={() => setReloadTick((tick) => tick + 1)} />
      ) : topLevel.length === 0 ? (
        <p className="comment-empty">아직 댓글이 없어요. 첫 댓글을 남겨 보세요.</p>
      ) : (
        <ul className="comment-list">{topLevel.map((comment) => renderComment(comment, false))}</ul>
      )}

      <Modal
        open={deleteTarget !== null}
        title="댓글 삭제"
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        size="sm"
        footer={
          <>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deleting}
            >
              취소
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void confirmDelete()} disabled={deleting}>
              {deleting ? '삭제 중…' : '삭제'}
            </button>
          </>
        }
      >
        {deleteTarget ? (
          <p>
            {deleteTarget.parent_id === null && (repliesByParent.get(deleteTarget.id)?.length ?? 0) > 0
              ? '이 댓글을 삭제할까요? 달린 답글도 함께 삭제되며 되돌릴 수 없어요.'
              : '이 댓글을 삭제할까요? 되돌릴 수 없어요.'}
          </p>
        ) : null}
      </Modal>
    </section>
  );
}
