// 앱 안 'QR 찍기'가 읽은 글이 줍파민 수거함 QR 인지 가린다(서명 검증은 서버 api/bins/[id]/verify 가 한다).
// 수거함 QR = https://jupamin.vercel.app/bin/{id}?t={서명} (pipeline/make_qr.py). 주소의 앞부분(도메인)은 보지 않는다 —
// 미리보기·로컬 주소에서도 같은 카드가 통하게, 그리고 어차피 우리 앱의 /bin 화면으로만 보내므로 바깥 주소로 나가는 일이 없다.

export type BinQr = { kind: "bin"; id: string; t: string } | { kind: "join" } | { kind: "other" };

export function readBinQr(text: string): BinQr {
  let u: URL;
  try {
    u = new URL(text.trim());
  } catch {
    return { kind: "other" };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { kind: "other" };
  const m = u.pathname.match(/^\/bin\/([A-Za-z0-9_-]{1,32})\/?$/);
  const t = u.searchParams.get("t");
  if (m && t && /^[A-Za-z0-9_-]{1,128}$/.test(t)) return { kind: "bin", id: m[1], t };
  if (/^\/join\/?$/.test(u.pathname)) return { kind: "join" };
  return { kind: "other" };
}

/** 읽은 수거함 QR 로 가는 앱 안 주소 */
export const binPath = (q: { id: string; t: string }) => `/bin/${encodeURIComponent(q.id)}?t=${encodeURIComponent(q.t)}`;
