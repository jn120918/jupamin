-- 요청 번호 없는 옛 쿠폰 발급 함수 지우기 — 요청 번호를 보내는 앱이 운영에 배포된 뒤에 적용한다.
drop function if exists public.take_coupon (uuid, text, text, integer, integer);
notify pgrst, 'reload schema';
