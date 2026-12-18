"use client";
// 운영 콘솔 — 레이드 만들기·시작·종료, 진행 현황, 전광판 열기. 운영 암호는 이 탭(sessionStorage)에만 기억.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, FileChartColumn, HandCoins, Landmark, LogOut, MonitorPlay, Play, Square, Store } from "lucide-react";
import PlayGuard from "@/components/admin/PlayGuard";
import RaidAdvisor from "@/components/admin/RaidAdvisor";
import InfoTip from "@/components/InfoTip";
import { adminCall as call } from "@/lib/admin-call";
import { fmtClock, phaseOf, remainingMs, useServerNow, type Raid } from "@/lib/raid";

const KEY = "jupamin-admin";
type AdminRaid = Raid & { crews: number; pickups: number; cleared: number; created_at: string };
type Bin = { id: string; label: string; cell_id: string };
type Data = { raids: AdminRaid[]; bins: Bin[] };

const hhmm = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Seoul" }).format(new Date(iso)) : "—";

export default function AdminView() {
  const [code, setCode] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("본선 미니 레이드");
  const [minutes, setMinutes] = useState(5);
  const now = useServerNow(500);
  const locked = useRef(false); // 잠근 뒤 늦게 온 응답이 다시 열지 않게

  const apply = useCallback((c: string, r: Awaited<ReturnType<typeof call<Data>>>) => {
    if (locked.current) return false;
    if (r.status === 401) {
      sessionStorage.removeItem(KEY);
      setCode(null);
      setError(r.data.message || "운영 암호가 맞지 않아요");
      return false;
    }
    if (!r.ok) {
      setError(r.data.message || "불러오지 못했어요");
      return false;
    }
    sessionStorage.setItem(KEY, c);
    setCode(c);
    setError(null);
    setData(r.data);
    return true;
  }, []);
  const load = useCallback((c: string) => call<Data>(c, "/api/admin/raids").then((r) => apply(c, r)), [apply]);

  // 이 탭에서 이미 연 적 있으면 바로
  useEffect(() => {
    const saved = sessionStorage.getItem(KEY);
    if (saved) call<Data>(saved, "/api/admin/raids").then((r) => apply(saved, r));
  }, [apply]);

  // 4초마다 현황 갱신
  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => load(code), 4000);
    return () => clearInterval(t);
  }, [code, load]);

  async function act(path: string, body: object) {
    if (!code) return;
    setBusy(true);
    const r = await call<{ id?: string }>(code, path, { method: "POST", body: JSON.stringify(body) });
    await load(code);
    setBusy(false);
    if (!r.ok) setError(r.data.message || "실패했어요"); // 다시 읽기가 지우지 않게 나중에
  }

  if (!code) {
    return (
      <main className="grid min-h-dvh place-items-center bg-ink2 px-5" data-testid="admin-page" data-auth="0">
        <form
          className="w-full max-w-sm rounded-[18px] border border-white/10 bg-ink p-6"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            locked.current = false;
            await load(input.trim());
            setBusy(false);
          }}
        >
          <h1 className="font-head text-[26px] text-white">운영 콘솔</h1>
          <p className="mt-1 text-[14px] text-on-dark2">운영 암호를 넣어 주세요</p>
          <input
            type="password"
            autoComplete="current-password"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="운영 암호"
            className="mt-5 h-12 w-full rounded-[11px] border border-white/20 bg-ink2 px-4 text-[16px] text-white outline-none focus:border-lime"
            data-testid="admin-code"
          />
          {error && (
            <p className="mt-2 text-[14px] text-coral" role="alert" data-testid="admin-error">
              {error}
            </p>
          )}
          <button
            disabled={busy || !input}
            className="mt-4 h-12 w-full rounded-[11px] bg-lime text-[16px] font-extrabold text-ink disabled:opacity-50"
            data-testid="admin-login"
          >
            열기
          </button>
        </form>
      </main>
    );
  }

  const raids = data?.raids ?? [];
  const live = raids.find((r) => phaseOf(r, now) === "live") ?? null;
  const ready = raids.filter((r) => r.status === "ready");

  return (
    <main className="min-h-dvh bg-ink2 px-5 py-6 text-on-dark" data-testid="admin-page" data-auth="1" data-live={live?.id ?? ""}>
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="font-head text-[28px] text-white">운영 콘솔</h1>
          <span className="chip chip-od">클린 레이드 · 건대맛의거리</span>
          <Link
            href="/report/brand"
            className="ml-auto flex h-11 items-center gap-2 rounded-[10px] bg-white px-3 text-[14px] font-extrabold text-ink"
            data-testid="admin-open-report"
          >
            <FileChartColumn className="h-4 w-4" /> 파트너 리포트
          </Link>
          <Link
            href="/report/bounty"
            className="flex h-11 items-center gap-2 rounded-[10px] border border-[#f2c14e]/60 px-3 text-[14px] font-extrabold text-[#f2c14e]"
            data-testid="admin-open-bounty"
          >
            <HandCoins className="h-4 w-4" /> 회수 후원
          </Link>
          <Link
            href="/report/gu"
            className="flex h-11 items-center gap-2 rounded-[10px] bg-white px-3 text-[14px] font-extrabold text-ink"
            data-testid="admin-open-gu"
          >
            <Landmark className="h-4 w-4" /> 구청 대시보드
          </Link>
          <Link
            href="/shop"
            className="flex h-11 items-center gap-2 rounded-[10px] bg-white px-3 text-[14px] font-extrabold text-ink"
            data-testid="admin-open-shop"
          >
            <Store className="h-4 w-4" /> 상인 화면
          </Link>
          <button
            onClick={() => {
              locked.current = true;
              sessionStorage.removeItem(KEY);
              setCode(null);
              setData(null);
            }}
            className="flex h-11 items-center gap-2 rounded-[10px] border border-white/20 px-3 text-[14px] font-bold text-on-dark2"
          >
            <LogOut className="h-4 w-4" /> 잠그기
          </button>
        </header>
        {error && (
          <p className="mt-3 rounded-[10px] border border-coral/60 bg-coral/10 px-4 py-2 text-[14px] text-white" role="alert">
            {error}
          </p>
        )}

        <div className="mt-5 grid gap-4 md:grid-cols-[1.4fr_1fr]">
          {/* 진행 중 */}
          <section className="flex flex-col rounded-[18px] border border-white/10 bg-ink p-5" data-testid="admin-live">
            <div className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${live ? "bg-coral shadow-[0_0_10px_rgba(255,107,69,0.9)]" : "bg-on-dark3"}`} />
              <b className="text-[17px] text-white">{live ? live.name : "진행 중인 레이드 없음"}</b>
              {live && <span className="chip chip-lime ml-auto">진행 중</span>}
            </div>
            {live ? (
              <>
                <p className="font-num mt-3 text-[64px] leading-none text-white" data-testid="admin-clock">
                  {fmtClock(remainingMs(live, now))}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <Tile v={`${live.target_cells.length - live.cleared}`} unit="칸" label="남은 칸" coral />
                  <Tile v={`${live.crews}`} unit="명" label="참여" />
                  <Tile v={`${live.pickups}`} unit="개" label="줍기" />
                </div>
                <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
                  <Link
                    href={`/stage/${live.id}`}
                    target="_blank"
                    className="flex h-12 items-center justify-center gap-2 rounded-[11px] bg-lime text-[15px] font-extrabold text-ink"
                    data-testid="admin-open-stage"
                  >
                    <MonitorPlay className="h-5 w-5" /> 전광판 열기
                  </Link>
                  <button
                    disabled={busy}
                    onClick={() => act(`/api/admin/raids/${live.id}`, { action: "end" })}
                    className="flex h-12 items-center justify-center gap-2 rounded-[11px] border-[1.5px] border-coral text-[15px] font-extrabold text-coral disabled:opacity-50"
                    data-testid="admin-end"
                  >
                    <Square className="h-4 w-4" /> 지금 종료
                  </button>
                </div>
              </>
            ) : (
              <p className="mt-3 text-[14px] text-on-dark2">레이드를 시작하면 여기에 남은 시간이 나와요.</p>
            )}
          </section>

          {/* 새 레이드 */}
          <section className="rounded-[18px] border border-white/10 bg-ink p-5">
            <b className="text-[17px] text-white">새 레이드</b>
            <label className="mt-3 block text-[13px] font-bold text-on-dark2" htmlFor="raid-name">
              이름
            </label>
            <input
              id="raid-name"
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 h-11 w-full rounded-[10px] border border-white/20 bg-ink2 px-3 text-[15px] text-white outline-none focus:border-lime"
              data-testid="admin-name"
            />
            <p className="mt-3 text-[13px] font-bold text-on-dark2">길이</p>
            <div className="mt-1 grid grid-cols-3 gap-2" role="radiogroup" aria-label="레이드 길이">
              {[5, 10, 30].map((m) => (
                <button
                  key={m}
                  role="radio"
                  aria-checked={minutes === m}
                  onClick={() => setMinutes(m)}
                  className={`h-11 rounded-[10px] text-[15px] font-extrabold ${minutes === m ? "bg-white text-ink" : "border border-white/20 text-on-dark2"}`}
                  data-testid={`admin-min-${m}`}
                >
                  {m}분
                </button>
              ))}
            </div>
            <p className="mt-3 text-[13px] text-on-dark2">목표: 수거함 {data?.bins.length ?? 0}곳이 있는 골목</p>
            {live && <p className="mt-1 text-[13px] text-coral">지금 레이드는 끝나고 새로 시작해요</p>}
            <button
              disabled={busy || !name.trim()}
              onClick={() => act("/api/admin/raids", { name, minutes, start: true })}
              className="mt-3 flex h-[52px] w-full items-center justify-center gap-2 rounded-[12px] bg-lime text-[17px] font-extrabold text-ink disabled:opacity-50"
              data-testid="admin-start"
            >
              <Play className="h-5 w-5" /> 레이드 시작
            </button>
          </section>
        </div>

        <PlayGuard code={code} />

        <RaidAdvisor />

        {/* 최근 레이드 */}
        <section className="mt-4 rounded-[18px] border border-white/10 bg-ink p-5" data-testid="admin-raids">
          <b className="text-[17px] text-white">최근 레이드</b>
          <div className="overflow-x-auto">
          <table className="mt-3 w-full text-left text-[14px] sm:min-w-[560px]">
            <thead className="text-on-dark3">
              <tr>
                <th className="py-1 font-bold">이름</th>
                <th className="font-bold">상태</th>
                <th className="hidden font-bold sm:table-cell">시작</th>
                <th className="hidden font-bold sm:table-cell">참여 · 줍기 · 정화</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {raids.map((r) => {
                const ph = phaseOf(r, now);
                return (
                  <tr key={r.id} className="border-t border-white/8" data-raid-id={r.id} data-phase={ph}>
                    <td className="py-2 pr-2 font-bold text-white">{r.name}</td>
                    <td className="pr-2">
                      <span className={`chip h-6 text-[12px] ${ph === "live" ? "chip-lime" : ph === "ended" ? "chip-coral" : "chip-od"}`}>
                        {ph === "live" ? "진행 중" : ph === "ended" ? "종료" : "대기"}
                      </span>
                    </td>
                    <td className="font-num hidden text-on-dark2 sm:table-cell">{hhmm(r.starts_at)}</td>
                    <td className="hidden text-on-dark2 sm:table-cell">
                      {r.crews}명 · {r.pickups}개 · {r.cleared}/{r.target_cells.length}칸
                    </td>
                    <td className="text-right whitespace-nowrap">
                      {ready.includes(r) && (
                        <button
                          onClick={() => act(`/api/admin/raids/${r.id}`, { action: "start" })}
                          className="mr-3 font-bold text-lime underline"
                        >
                          시작
                        </button>
                      )}
                      <Link href={`/stage/${r.id}`} target="_blank" className="inline-flex items-center gap-1 font-bold text-on-dark2 underline">
                        전광판 <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                      <Link href={`/report/brand?p=raid:${r.id}`} className="ml-3 font-bold text-on-dark2 underline" data-testid="admin-raid-report">
                        리포트
                      </Link>
                    </td>
                  </tr>
                );
              })}
              {raids.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-3 text-on-dark3">
                    아직 레이드가 없어요
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          </div>
        </section>

        {/* 수거함 */}
        <section className="mt-4 rounded-[18px] border border-white/10 bg-ink p-5">
          <div className="flex items-center gap-1.5">
            <b className="text-[17px] text-white">시연 수거함</b>
            <InfoTip label="QR 인쇄물 만들기" title="QR 인쇄물" test="admin-print-info">
              입장 QR 포스터와 수거함 QR 카드는 <code className="text-white">pnpm print:qr</code> 로 만들어요. 결과는 <code className="text-white">bins/print_a4.pdf</code>.
            </InfoTip>
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-4">
            {(data?.bins ?? []).map((b) => (
              <li key={b.id} className="rounded-[12px] border border-white/10 bg-ink2 px-3 py-2">
                <b className="font-num text-[18px] text-lime">{b.id}</b>
                <p className="text-[14px] font-bold text-white">{b.label}</p>
                <p className="text-[12px] text-on-dark3">칸 {b.cell_id}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

function Tile({ v, unit, label, coral = false }: { v: string; unit: string; label: string; coral?: boolean }) {
  return (
    <div className={`rounded-[12px] px-3 py-2.5 ${coral ? "border-[1.5px] border-coral bg-coral/15" : "border border-white/10 bg-ink2"}`}>
      <p className={`font-num text-[30px] leading-none ${coral ? "text-coral" : "text-white"}`}>
        {v}
        <small className="font-sans text-[14px] font-extrabold">{unit}</small>
      </p>
      <p className="mt-1 text-[13px] text-on-dark2">{label}</p>
    </div>
  );
}
