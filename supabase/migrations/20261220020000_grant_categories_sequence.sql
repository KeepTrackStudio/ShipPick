-- 13. categories_id_seq 시퀀스 권한 부여 (2026-12-20)
-- 관리자 카테고리 추가 시 "permission denied for sequence categories_id_seq" 오류 수정.
-- categories.id 가 smallserial 인데 authenticated 에게 테이블 권한만 주고 시퀀스 권한을 빠뜨렸음
-- (service_reports_id_seq 는 schema.sql 에서 이미 부여 중).
grant usage, select on sequence public.categories_id_seq to authenticated;

-- 확인용 (2026-12-20 Supabase SQL Editor 실행 결과: usage_ok=true, select_ok=true)
select has_sequence_privilege('authenticated', 'public.categories_id_seq', 'USAGE') as usage_ok,
       has_sequence_privilege('authenticated', 'public.categories_id_seq', 'SELECT') as select_ok;
