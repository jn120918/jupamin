"use client";
// 브라우저 Supabase — 공개용(publishable) 키 + 익명 로그인. 세션은 브라우저 저장소에 남는다.
import { createClient, isAuthRetryableFetchError, type Session, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;
export const OFFLINE = "인터넷이 잠깐 끊겼어요. 다시 시도해 주세요";
const TIMEOUT_MS = 30_000;
export const CROWDED = "입장이 한꺼번에 몰렸어요. 와이파이를 끄고 데이터로 다시 들어와 주세요";

export function supabase() {
  if (!client) {
    client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: "jupamin-auth" },
    });
  }
  return client;
}

let joining: Promise<Session> | null = null; // 동시에 여러 번 불러도 계정은 하나만

/** 로그인돼 있지 않으면 익명 로그인. 사용자 id 와 access token 을 돌려준다 */
export function ensureSession(): Promise<Session> {
  joining ??= openSession().finally(() => (joining = null));
  return joining;
}

async function openSession(): Promise<Session> {
  const sb = supabase();
  const { data, error: e1 } = await sb.auth.getSession();
  if (data.session) return data.session;
  // 망이 끊겨 토큰을 못 바꾼 것뿐이면 새 계정을 만들지 않는다(포인트·쿠폰·도감이 새 계정으로 덮이지 않게)
  if (e1 && isAuthRetryableFetchError(e1)) throw new Error(OFFLINE);
  const { data: d2, error } = await sb.auth.signInAnonymously();
  if (error?.status === 429) throw new Error(CROWDED); // 같은 와이파이(IP)에서 시간당 익명 로그인 한도(Supabase 설정)를 넘음
  if (error || !d2.session) throw new Error(error?.message || "익명 로그인 실패");
  return d2.session;
}

/** 30초 안에 안 끝나면 끊긴 것으로 — 토큰을 바꾸다 망이 멈추면 끝없이 기다리게 된다 */
function inTime<T>(p: Promise<T>): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<never>((_, no) => (t = setTimeout(() => no(new Error(OFFLINE)), TIMEOUT_MS)))]).finally(() => clearTimeout(t));
}

/** 우리 API 호출(Authorization 헤더에 토큰). 던지지 않는다 — 망이 끊기거나 30초를 넘기면 status 0 과 안내 문구 */
export async function api<T>(path: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; data: T }> {
  try {
    const s = await inTime(ensureSession());
    const res = await fetch(path, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(TIMEOUT_MS),
      headers: { "content-type": "application/json", ...(init.headers || {}), authorization: `Bearer ${s.access_token}` },
    });
    const data = (await res.json().catch(() => ({}))) as T;
    return { ok: res.ok, status: res.status, data };
  } catch (e) {
    const m = (e as Error).message;
    return { ok: false, status: 0, data: { code: "network", message: m === CROWDED ? CROWDED : OFFLINE } as T };
  }
}
