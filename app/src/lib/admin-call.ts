// 운영 화면(운영 콘솔·상인·구청·기업 리포트) 공용 호출 — x-admin-key 를 붙이고, 망이 끊겨도 던지지 않는다(status 0)
export async function adminCall<T>(code: string, path: string, init: RequestInit = {}) {
  try {
    const res = await fetch(path, {
      ...init,
      cache: "no-store",
      signal: init.signal ?? AbortSignal.timeout(20_000),
      headers: { "content-type": "application/json", "x-admin-key": code, ...(init.headers || {}) },
    });
    const data = (await res.json().catch(() => ({}))) as T & { message?: string };
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: { message: "연결이 끊겼어요. 다시 시도해 주세요" } as T & { message?: string } };
  }
}
