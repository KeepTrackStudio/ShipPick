-- 2026-12-21: 승인된 서비스 수정 시 재승인 없이 즉시 반영
--
-- 정책 변경 (유찬님 지시: "수정은 승인 없이도 가능하도록 하자. Shippick")
--   approved -> approved 유지 (승인 없이 즉시 반영, approved_at 유지)
--   pending  -> pending 유지
--   rejected -> pending 전환 후 재심사, reject_reason 초기화
--   hidden   -> hidden 유지 (관리자가 비공개로 설정한 서비스는 수정해도 풀리지 않음)
--
-- services_prepare 트리거는 INSERT 시에만 status를 'pending'으로 강제하고
-- UPDATE 시에는 updated_at만 갱신하므로 변경하지 않는다. (확인: 2026-12-21)
-- services 테이블에는 소유자용 UPDATE RLS 정책이 없어 수정은 이 RPC로만 이뤄진다.
-- 기존 검증(로그인·소유권·URL 형식·가격 값·URL 중복 unique 제약)은 그대로 유지한다.

create or replace function public.update_my_service(
  p_service_id uuid,
  p_name text,
  p_tagline text,
  p_url text,
  p_category_id smallint,
  p_description text default null,
  p_logo_url text default null,
  p_screenshots text[] default '{}'::text[],
  p_maker_name text default null,
  p_maker_sns text default null,
  p_pricing text default null,
  p_platforms text[] default '{}'::text[]
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if p_url is null or p_url !~* '^https?://' then
    raise exception 'invalid url';
  end if;
  if coalesce(p_pricing, '') not in ('', 'free', 'freemium', 'paid') then
    raise exception 'invalid pricing';
  end if;

  update public.services
  set name = btrim(p_name),
      tagline = btrim(p_tagline),
      url = btrim(p_url),
      url_normalized = public.normalize_url(p_url),
      category_id = p_category_id,
      description = p_description,
      logo_url = p_logo_url,
      screenshots = coalesce(p_screenshots, '{}'),
      maker_name = p_maker_name,
      maker_sns = p_maker_sns,
      pricing = nullif(p_pricing, ''),
      platforms = coalesce(p_platforms, '{}'),
      -- 승인된 서비스는 상태를 유지해 즉시 반영, 반려된 서비스만 재심사 대기로 전환
      status = case when status = 'rejected' then 'pending' else status end,
      reject_reason = case when status = 'rejected' then null else reject_reason end,
      updated_at = now()
  where id = p_service_id and owner_id = auth.uid();

  if not found then
    raise exception 'service not found or not owned';
  end if;
end
$function$;
