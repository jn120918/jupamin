"use client";
// 수거함 QR(휴대폰 기본 카메라) → /bin/[id]?t=서명 → 서버 인증 → 수집 완료 · 칸 밝힘
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Camera, MapPinned } from "lucide-react";
import AlleyPhoto from "@/components/app/AlleyPhoto";
import ItemIcon from "@/components/app/ItemIcon";
import { LEVELS, alleyLevel, hasAlley, type AlleyState } from "@/lib/alleys";
import { api } from "@/lib/supabase/browser";

type Ok = {
  item: { name: string; icon: string };
  points: number;
  cellId: string;
  road: string;
  bin: { id: string; label: string };
  alleys: { scope: "raid" | "night"; list: AlleyState[] } | null;
};
type Fail = { code: string; message: string; bin?: { label: string } };

export default function BinView() {
  const { id } = useParams<{ id: string }>();
  const t = useSearchParams().get("t");
  const [ok, setOk] = useState<Ok | null>(null);
  const [fail, setFail] = useState<Fail | null>(null);

  useEffect(() => {
    let alive = true;
    api<Ok & Fail>(`/api/bins/${encodeURIComponent(id)}/verify`, { method: "POST", body: JSON.stringify({ t }) })
      .then((r) => {
        if (!alive) return;
        if (r.ok) setOk(r.data);
        else setFail({ code: r.data.code || String(r.status), message: r.data.message || "인증하지 못했어요", bin: r.data.bin });
      })
      .catch((e) => alive && setFail({ code: "client", message: String(e?.message || e) }));
    return () => {
      alive = false;
    };
  }, [id, t]);

  return (
    <main className="relative flex min-h-dvh flex-col justify-center overflow-hidden bg-ink px-5" data-testid="bin-page" data-state={ok ? "ok" : fail ? fail.code : "busy"}>
      <div aria-hidden className={`pointer-events-none absolute top-1/4 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full blur-3xl ${ok ? "bg-lime/30" : "bg-white/5"}`} />
      {!ok && !fail && <p className="relative text-center text-[16px] text-on-dark2">수거함 인증 중…</p>}

      {ok && (
        <section className="relative text-center" data-testid="bin-success">
          <p className="chip chip-od mx-auto">수거함 {ok.bin.id} · {ok.bin.label}</p>
          <h1 className="font-head mt-4 text-[46px] leading-none text-lime drop-shadow-[0_4px_0_#0F1522]">수집 완료!</h1>
          {ok.alleys && <Alleys ok={ok} />}
          <p className="mt-4 text-[17px] font-bold text-white" data-testid="bin-road">
            {ok.road} 칸이 반딧불처럼 켜졌어요
          </p>
          <div className="glass mx-auto mt-5 flex w-full max-w-sm items-center gap-3 rounded-[18px] p-4 text-left">
            <span className="grid h-12 w-12 place-items-center rounded-[12px] bg-lime/15">
              <ItemIcon name={ok.item.icon} className="h-7 w-7 text-lime" />
            </span>
            <div>
              <p className="text-[13px] text-on-dark2">도감 등록</p>
              <p className="font-head text-[20px] text-white">{ok.item.name}</p>
            </div>
            <span className="font-num ml-auto text-[28px] text-lime" data-testid="bin-points">
              +{ok.points}
              <small className="text-[14px]">P</small>
            </span>
          </div>
          <Link
            href={`/map?lit=${encodeURIComponent(ok.cellId)}`}
            className="mx-auto mt-5 flex h-[52px] w-full max-w-sm items-center justify-center gap-2 rounded-[12px] bg-lime text-[17px] font-extrabold text-ink"
            data-testid="bin-to-map"
          >
            <MapPinned className="h-5 w-5" /> 반딧불 맵에서 보기 →
          </Link>
          <Link href="/capture" className="mx-auto mt-3 flex h-12 w-full max-w-sm items-center justify-center rounded-[12px] border border-white/25 text-[15px] font-bold text-on-dark">
            또 줍기
          </Link>
        </section>
      )}

      {fail && (
        <section className="relative" data-testid={fail.code === "no_pending" ? "bin-no-pending" : "bin-error"}>
          <div className="rounded-[18px] border-[1.5px] border-coral bg-coral/15 p-5">
            <p className="font-head text-[22px] text-white">{fail.code === "no_pending" ? "인증할 줍기가 없어요" : "인증하지 못했어요"}</p>
            <p className="mt-2 text-[15px] leading-relaxed text-on-dark">{fail.message}</p>
            {fail.bin && <p className="mt-2 text-[13px] text-on-dark2">수거함: {fail.bin.label}</p>}
          </div>
          <Link
            href="/capture"
            className="mt-5 flex h-[52px] items-center justify-center gap-2 rounded-[12px] bg-lime text-[17px] font-extrabold text-ink"
          >
            <Camera className="h-5 w-5" /> 줍기 촬영 →
          </Link>
        </section>
      )}
    </main>
  );
}

/** 건대맛의거리 골목 사진 한 장 — 골목을 처음 치웠으면 한 단계 밝아지고 쓰레기가 준다 + 골목 4곳 정화 현황 */
function Alleys({ ok }: { ok: Ok }) {
  const { scope, list } = ok.alleys!;
  const all = list.filter((a) => hasAlley(a.bin));
  const mine = all.find((a) => a.bin === ok.bin.id);
  if (!mine) return null;
  const fresh = mine.count === 1; // 이 골목을 방금 처음 정화했다
  const cleanN = all.filter((a) => a.count > 0).length;
  const level = alleyLevel(cleanN, all.length);
  const prev = fresh ? alleyLevel(cleanN - 1, all.length) : level;
  const when = scope === "raid" ? "이번 레이드" : "오늘 밤";
  return (
    <div className="mx-auto mt-4 w-full max-w-sm" data-testid="bin-alley" data-fresh={fresh ? "1" : "0"} data-clean={cleanN} data-level={level}>
      <div className="relative">
        <AlleyPhoto
          level={level}
          from={prev !== level ? prev : undefined}
          delay={600}
          className="aspect-video w-full rounded-[18px] border border-white/15"
          testId="bin-alley-photo"
        />
        <span className="feed-in chip chip-lime absolute top-2.5 left-2.5 h-7 text-[13px]" style={{ animationDelay: fresh ? "2s" : "0s" }}>
          {fresh ? (level >= LEVELS ? "골목 정화 완료!" : "골목이 한결 깨끗해졌어요!") : `이미 치운 골목 · ${when} ${mine.count}번째 줍기`}
        </span>
      </div>
      {/* 골목 4곳: 치운 곳은 연두 */}
      <div className="mt-2.5 flex gap-1.5">
        {all.map((a) => (
          <div key={a.bin} className="min-w-0 flex-1" data-testid="bin-alley-road" data-bin={a.bin} data-clean={a.count > 0 ? "1" : "0"}>
            <div className={`h-1.5 rounded-full ${a.count > 0 ? "bg-lime" : "bg-white/15"} ${a.bin === mine.bin ? "ring-2 ring-lime/40" : ""}`} />
            <p className={`mt-1 truncate text-[11px] font-bold ${a.count > 0 ? "text-lime" : "text-on-dark3"}`}>{a.road}</p>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-left text-[13px] text-on-dark2">
        {when} 건대맛의거리 골목 <b className="font-num text-[15px] text-lime">{cleanN}</b>/{all.length} 정화 · 다 치우면 원래 색을 되찾아요
      </p>
    </div>
  );
}
