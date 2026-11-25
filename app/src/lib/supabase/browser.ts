"use client";
// 브라우저 Supabase — 공개용(publishable) 키 + 익명 로그인. 세션은 브라우저 저장소에 남는다.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export function supabase() {
  if (!client) {
    client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: "jupamin-auth" },
    });
  }
  return client;
}

/** 로그인돼 있지 않으면 익명 로그인. 사용자 id 와 access token 을 돌려준다 */
export async function ensureSession() {
  const sb = supabase();
  const { data } = await sb.auth.getSession();
  if (data.session) return data.session;
  const { data: d2, error } = await sb.auth.signInAnonymously();
  if (error || !d2.session) throw new Error(error?.message || "익명 로그인 실패");
  return d2.session;
}

/** 우리 API 호출(Authorization 헤더에 토큰) */
export async function api<T>(path: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; data: T }> {
  const s = await ensureSession();
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init.headers || {}), authorization: `Bearer ${s.access_token}` },
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}
