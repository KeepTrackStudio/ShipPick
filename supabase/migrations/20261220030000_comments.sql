-- 14. 서비스 상세 페이지 댓글 / 1단계 대댓글 (2026-12-20)
-- service_comments: 최상위 댓글(parent_id null) + 1단계 대댓글만 허용.
create table if not exists public.service_comments (
  id uuid primary key default gen_random_uuid(),
  service_id uuid not null references public.services(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  parent_id uuid null references public.service_comments(id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_service_comments_service_created
  on public.service_comments (service_id, created_at asc);

-- insert: parent_id 가 있으면 같은 service_id 의 최상위 댓글인지 검증 (대댓글의 대댓글 금지)
-- update: updated_at 갱신, service_id / user_id / parent_id / created_at 변경 방지
create or replace function public.service_comments_prepare()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  parent_service_id uuid;
  parent_parent_id uuid;
begin
  if tg_op = 'INSERT' then
    if new.parent_id is not null then
      select c.service_id, c.parent_id
        into parent_service_id, parent_parent_id
        from public.service_comments c
       where c.id = new.parent_id;

      if not found then
        raise exception '부모 댓글을 찾을 수 없습니다.';
      end if;

      if parent_service_id <> new.service_id then
        raise exception '다른 서비스의 댓글에는 답글을 달 수 없습니다.';
      end if;

      if parent_parent_id is not null then
        raise exception '대댓글에는 다시 답글을 달 수 없습니다.';
      end if;
    end if;

    new.updated_at := now();
    return new;
  end if;

  if new.service_id is distinct from old.service_id
     or new.user_id is distinct from old.user_id
     or new.parent_id is distinct from old.parent_id then
    raise exception '댓글의 서비스, 작성자, 부모 댓글은 변경할 수 없습니다.';
  end if;

  new.created_at := old.created_at;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists service_comments_prepare on public.service_comments;
create trigger service_comments_prepare
  before insert or update on public.service_comments
  for each row execute function public.service_comments_prepare();

-- RLS & GRANT (이 프로젝트는 자동 GRANT 가 꺼져 있어 명시 필요)
alter table public.service_comments enable row level security;

grant select on public.service_comments to anon, authenticated;
grant insert, update, delete on public.service_comments to authenticated;

drop policy if exists comments_select_visible on public.service_comments;
create policy comments_select_visible on public.service_comments
  for select using (
    exists (
      select 1 from public.services s
      where s.id = service_comments.service_id
        and (s.status = 'approved' or s.owner_id = auth.uid())
    )
    or auth.uid() = user_id
    or public.is_admin()
  );

drop policy if exists comments_insert_own on public.service_comments;
create policy comments_insert_own on public.service_comments
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.services s
      where s.id = service_comments.service_id
        and (s.status = 'approved' or s.owner_id = auth.uid() or public.is_admin())
    )
  );

drop policy if exists comments_update_own on public.service_comments;
create policy comments_update_own on public.service_comments
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists comments_delete_own_or_admin on public.service_comments;
create policy comments_delete_own_or_admin on public.service_comments
  for delete to authenticated
  using (auth.uid() = user_id or public.is_admin());
