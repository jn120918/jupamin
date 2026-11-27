"use client";
// 줍기 촬영 → 사진 축소(긴 변 1024px) → 서버 인식(Gemini) → 결과 카드. 덱 12장 ② 줍기 인식 시안.
// 여러 개 주웠으면 다 찍고 수거함 QR 은 한 번만(2시간 안 대기 줍기를 한꺼번에 인증). 도감에 없던 칸이면 '새 도감 +20P'.
// 인식되면 쓰레기에서 줍깨비(흑백 = 아직 정화 전)가 튀어나오고 호리병이 날아와 잡는다. 수거함에 넣으면 정화(컬러) · 같은 품목 EVOLVE_AT 번째면 진화.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Camera, QrCode, RotateCcw, ScanLine } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import ItemIcon from "@/components/app/ItemIcon";
import Kkaebi, { Gourd } from "@/components/app/Kkaebi";
import { EVOLVE_AT, KKAEBI, josa } from "@/lib/kkaebi";
import { api, supabase } from "@/lib/supabase/browser";
import { stars, type Rarity } from "@/lib/catalog";
import { useMe } from "@/lib/me";

type Cand = { item: string; confidence: number; name: string; icon: string };
type Ok = {
  pickupId: string;
  result: { brand: string | null; material: string; confidence: number };
  item: { id: string; name: string; rarity: Rarity; points: number; icon: string; newItem?: boolean; newBonus?: number; had?: number; waiting?: number };
  lowConfidence: boolean;
  candidates: Cand[];
  ms: number;
};
type Fail = { code: string; message: string };

async function shrink(file: File, max = 1024): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("사진을 열지 못했어요"));
      i.src = url;
    });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function CaptureView() {
  const { me } = useMe();
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Ok | null>(null);
  const [fail, setFail] = useState<Fail | null>(null);
  const [fixed, setFixed] = useState(false);
  const [pending, setPending] = useState(0);

  // 버리기 인증을 기다리는 줍기 수(최근 2시간) — 수거함 QR 한 번에 모두 인증된다
  useEffect(() => {
    if (!me || !res) return;
    let alive = true;
    supabase()
      .from("pickups")
      .select("id", { count: "exact", head: true })
      .eq("user_id", me.userId)
      .eq("status", "pending")
      .gte("created_at", new Date(Date.now() - 2 * 3600_000).toISOString())
      .then(({ count }) => alive && setPending(count ?? 1));
    return () => {
      alive = false;
    };
  }, [me, res]);

  async function onFile(file?: File) {
    if (!file) return;
    setRes(null);
    setFail(null);
    setFixed(false);
    setBusy(true);
    try {
      const dataUrl = await shrink(file);
      setPhoto(dataUrl);
      const r = await api<Ok & Fail>("/api/recognize", { method: "POST", body: JSON.stringify({ image: dataUrl }) });
      if (r.ok && r.data.pickupId) setRes(r.data);
      else setFail({ code: r.data.code || String(r.status), message: r.data.message || "인식하지 못했어요" });
    } catch (e) {
      setFail({ code: "client", message: String((e as Error).message || e) });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function choose(c: Cand) {
    if (!res) return;
    const r = await api<{ item: Ok["item"] }>(`/api/pickups/${res.pickupId}`, { method: "PATCH", body: JSON.stringify({ item: c.item }) });
    if (r.ok) {
      setRes({ ...res, item: r.data.item, lowConfidence: false });
      setFixed(true);
    }
  }

  const pct = res ? Math.round(res.result.confidence * 100) : 0;
  const kb = res ? KKAEBI[res.item.id] : undefined;
  const had = res?.item.had ?? 0; // 이미 수거함에 넣은 같은 품목
  const after = had + (res?.item.waiting ?? 1); // 지금 기다리는 것까지 다 넣으면

  return (
    <AppShell me={me}>
      <div className="h-full overflow-y-auto px-4 pb-6" data-testid="capture-page" data-state={busy ? "busy" : res ? "result" : fail ? "fail" : "idle"}>
        <div className="flex items-center gap-2 pt-1">
          <ScanLine className="h-5 w-5 text-lime" />
          <h1 className="font-head text-[20px] text-white">줍기 촬영</h1>
          <span className="ml-auto text-[12.5px] text-on-dark3">AI 인식</span>
        </div>

        {/* 사진 + 스캔 테두리 */}
        <div className="relative mt-3 aspect-[4/3] w-full overflow-hidden rounded-[16px] bg-ink2" data-testid="capture-photo">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="찍은 사진" className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full place-items-center text-center text-[14px] text-on-dark3">
              주운 쓰레기를 가까이에서
              <br />한 장 찍어 주세요
            </div>
          )}
          <div aria-hidden className="pointer-events-none absolute inset-[18%] rounded-md border-[3px] border-lime/90 [mask:linear-gradient(#000_0_0)_top/100%_22%_no-repeat,linear-gradient(#000_0_0)_bottom/100%_22%_no-repeat]" />
          {busy && <div className="absolute inset-0 grid place-items-center bg-ink/60 text-[15px] font-bold text-lime">인식 중…</div>}
          {/* 줍깨비 잡기: 튀어나옴 → 호리병이 돌며 날아옴 → 빨려 들어감 → '잡았다!' */}
          {res && kb && (
            <div key={res.pickupId} className="pointer-events-none absolute inset-0" data-testid="capture-catch" aria-hidden>
              <div className="kb-dim absolute inset-0 bg-ink" />
              <span className="kb-pop absolute top-1/2 left-1/2 block aspect-square h-[66%] [filter:drop-shadow(0_0_10px_rgba(210,245,74,0.8))]">
                <Kkaebi id={res.item.id} evolved={had >= EVOLVE_AT} look="lost" className="h-full w-full" />
              </span>
              <Gourd className="gourd-throw absolute bottom-[5%] left-1/2 h-[36%] w-auto" />
              <span className="kb-stamp font-head absolute top-[40%] left-1/2 rounded-[12px] border-[3px] border-lime bg-ink/85 px-4 py-1 text-[28px] whitespace-nowrap text-lime">
                잡았다!
              </span>
            </div>
          )}
          {res && (
            <span className="chip chip-lime font-pix absolute right-3 bottom-3" data-testid="tag">
              {res.item.name} {pct}%
            </span>
          )}
        </div>

        <input
          ref={input}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          data-testid="capture-input"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        {!res && (
          <button
            onClick={() => input.current?.click()}
            disabled={busy}
            className="mt-3 flex h-[52px] w-full items-center justify-center gap-2 rounded-[12px] bg-lime text-[17px] font-extrabold text-ink disabled:opacity-50"
            data-testid="capture-button"
          >
            <Camera className="h-5 w-5" /> 쓰레기 찍기
          </button>
        )}

        {fail && (
          <p className="mt-3 rounded-[12px] border border-coral/70 bg-coral/10 px-4 py-3 text-[14px] text-white" role="alert" data-testid="capture-fail">
            {fail.message}
          </p>
        )}

        {/* 인식 결과 카드 */}
        {res && (
          <section className="mt-3 rounded-[16px] border border-white/12 bg-white/[0.07] p-4" data-testid="result-card" data-pickup={res.pickupId}>
            <div className="flex items-center gap-3">
              <span className="grid h-[72px] w-[72px] flex-none place-items-center rounded-[14px] bg-white/[0.06]">
                {kb ? (
                  <Kkaebi id={res.item.id} evolved={had >= EVOLVE_AT} look="lost" className="h-[68px] w-[68px]" testId="result-kkaebi" />
                ) : (
                  <ItemIcon name={res.item.icon} className="h-7 w-7 text-lime" />
                )}
              </span>
              <div className="min-w-0">
                {kb && (
                  <p className="text-[13px] font-bold text-lime" data-testid="kkaebi-name">
                    {josa(had >= EVOLVE_AT ? kb.evo : kb.name, "을")} 잡았다!
                  </p>
                )}
                <p className="font-head text-[24px] leading-tight text-white" data-testid="item-name">
                  {res.item.name}
                </p>
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="chip chip-od h-6 text-[12px]">{res.result.material}</span>
                  <span className="text-[14px] text-lime">{stars(res.item.rarity)}</span>
                  <span className="chip chip-lime h-6 text-[12.5px]">+{res.item.points}P</span>
                  {res.item.newItem && (
                    <span className="chip h-6 border-[1.5px] border-lime text-[12.5px] text-lime" data-testid="new-badge">
                      새 도감 +{res.item.newBonus}P
                    </span>
                  )}
                </div>
              </div>
            </div>
            {kb && (
              <p className="mt-2.5 text-[13px] leading-snug text-on-dark2" data-testid="kkaebi-hint">
                {had >= EVOLVE_AT ? (
                  "수거함에 넣으면 다시 깨끗해져요"
                ) : after >= EVOLVE_AT ? (
                  <b className="text-lime">수거함에 넣으면 {josa(kb.evo, "로")} 진화해요!</b>
                ) : (
                  <>
                    아직 흑백이에요. 수거함에 넣으면 정화돼요 · 진화까지 {EVOLVE_AT - after}번 더
                  </>
                )}
              </p>
            )}
            <p className="mt-3 text-[14px] text-on-dark" data-testid="brand">
              브랜드 인식: {res.result.brand ? <b className="text-lime">{res.result.brand}</b> : <span className="text-on-dark3">보이지 않음</span>}
              {fixed && <span className="ml-2 text-on-dark3">(직접 고름)</span>}
            </p>

            {res.lowConfidence && (
              <div className="mt-3" data-testid="candidates">
                <p className="text-[13.5px] font-bold text-on-dark2">확실하지 않아요. 이 중 어느 것인가요?</p>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {res.candidates.map((c) => (
                    <button
                      key={c.item}
                      onClick={() => choose(c)}
                      className="flex h-[76px] flex-col items-center justify-center gap-1 rounded-[12px] border border-white/20 text-[12.5px] font-bold text-white"
                      data-testid={`candidate-${c.item}`}
                    >
                      <ItemIcon name={c.icon} className="h-6 w-6 text-lime" />
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 flex items-center gap-2 rounded-[12px] border-[1.5px] border-coral bg-coral/15 px-3 py-3" data-testid="pending-bar">
              <QrCode className="h-5 w-5 flex-none text-coral" />
              <div className="text-[13.5px] leading-snug text-white">
                <b>버리기 인증 남음</b>
                <br />
                <span className="text-on-dark2">
                  {pending > 1 ? "다 버리고 수거함 QR은 한 번만 찍으면 모두 인증돼요" : "가까운 수거함에 버리고 QR을 휴대폰 카메라로 찍으세요"}
                </span>
              </div>
              <b className="font-num ml-auto text-[20px] text-coral" data-testid="pending-count">
                {Math.max(1, pending)}
              </b>
            </div>
          </section>
        )}

        {res && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              onClick={() => input.current?.click()}
              className="flex h-12 items-center justify-center gap-2 rounded-[12px] border border-white/25 text-[15px] font-bold text-on-dark"
            >
              <RotateCcw className="h-4 w-4" /> 또 찍기
            </button>
            <Link href="/dex" className="flex h-12 items-center justify-center rounded-[12px] border border-white/25 text-[15px] font-bold text-on-dark">
              도감 보기
            </Link>
          </div>
        )}
      </div>
    </AppShell>
  );
}
