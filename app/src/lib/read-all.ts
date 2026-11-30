// Supabase 한 번 응답은 1000줄까지 — 끝까지 나눠 읽기(서버 집계용). 순서를 정한 질의를 넘겨야 빠짐·겹침이 없다
type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

export async function readAll<T>(page: (from: number, to: number) => Page<T>) {
  const out: T[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await page(i, i + 999);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < 1000) return out;
  }
}
