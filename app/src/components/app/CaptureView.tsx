"use client";
// 줍기 촬영 = 호리병 던지기. 덱 12장 ② 줍기 인식 시안.
// 카메라 화면 위 정체 모를 '?' 줍깨비를 겨누고(둘레 원이 줄었다 커짐 — 작을 때 찍으면 '완벽해!') 아래 패드의 호리병을 손가락으로 위로 튕기면
// (누르기만 해도 됨) 사진이 찍히며 3D 호리병이 포물선을 그리며 날아간다(Gourd3D — 세게 튕길수록 높이·빨리, 옆으로 튕기면 휘어 날아감).
// 빨아들여 들썩이는 동안 서버 인식(Gemini, 2초 안팎) → 결과: 부적 '철썩' 봉인, 또는 탈출(★★ 15% · ★★★ 40%, 한 번만 · 두 번째는 반드시 성공 · '완벽해!'면 탈출 없음).
// 점수·기록은 사진을 올리는 순간 서버에 저장된다 — 포획은 재미 연출일 뿐 못 잡는 일은 없다. 카메라를 못 쓰면 휴대폰 기본 카메라(파일 입력)로 찍고 같은 연출.
// 잡은 줍깨비는 흑백(아직 정화 전) — 수거함에 넣으면 컬러, 같은 품목 EVOLVE_AT 번째면 진화. 여러 개 주웠으면 다 찍고 수거함 QR 은 한 번만.
// 소리(8비트, 직접 합성)·진동은 머리의 스피커 버튼으로 끄고 켠다. 동작 줄이기 설정이면 연출 없이 바로 결과.
// WebGL 을 못 쓰는 기기(또는 3D 를 불러오기 전)는 예전 2D 호리병 연출 그대로.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import Link from "next/link";
import { ChevronsUp, QrCode, RotateCcw, ScanLine, Volume2, VolumeX } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import Gourd3D, { type Flick, type GourdCtl } from "@/components/app/Gourd3D";
import ItemIcon from "@/components/app/ItemIcon";
import Kkaebi, { Gourd, Mystery, Talisman } from "@/components/app/Kkaebi";
import { EVOLVE_AT, KKAEBI, josa } from "@/lib/kkaebi";
import { api, supabase } from "@/lib/supabase/browser";
import { stars, type Rarity } from "@/lib/catalog";
import { useMe } from "@/lib/me";
import { hhOf } from "@/lib/rules";
import { useRewards } from "@/lib/use-rewards";
import { setSfxOff, sfx, unlock, useSfxOff, vib } from "@/lib/sfx";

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
type Stage = "aim" | "throw" | "suck" | "wobble" | "escaped" | "caught" | "fail";
type Tier = "nice" | "great" | "perfect";

const TIER_TEXT: Record<Tier, string> = { nice: "좋아!", great: "멋져!", perfect: "완벽해!" };
const ESCAPE: Record<Rarity, number> = { 1: 0, 2: 0.15, 3: 0.4 };
const NEAR = ["앗, 바로 빠져나왔다!", "아깝다!", "조금만 더였는데!"];
const RARE_COLOR: Record<Rarity, string> = { 1: "#D2F54A", 2: "#F7D84A", 3: "#FF6B45" };
const RING_MS = 1400;
const PAD_TEXT: Partial<Record<Stage, string>> = { throw: "휘익—!", suck: "빨아들이는 중…", wobble: "들썩들썩… 버텨라!", caught: "봉인 성공!" };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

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
  const rewards = useRewards(); // 지금 점수를 주는 때인가
  const input = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const camOk = useRef(false); // 이 기기에서 화면 속 카메라가 된 적 있나
  const ringT0 = useRef(0);
  const running = useRef(false);
  const taken = useRef(false); // 사진을 찍어 연출·결과를 보여 주는 중(돌아왔을 때 카메라를 켜지 않음)
  const alive = useRef(true);
  const retry = useRef<(() => void) | null>(null);
  const [live, setLive] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>("aim");
  const [wob, setWob] = useState(0);
  const [tier, setTier] = useState<Tier | null>(null);
  const [near, setNear] = useState("");
  const [rethrow, setRethrow] = useState(false); // 탈출 뒤 다시 던지는 중
  const [res, setRes] = useState<Ok | null>(null);
  const [shown, setShown] = useState(false); // 잡은 뒤 결과 카드
  const [fail, setFail] = useState<Fail | null>(null);
  const [pending, setPending] = useState(0);
  const muted = useSfxOff();
  // 3D 호리병 · 던지기 패드
  const [gl, setGl] = useState<"wait" | "on" | "off">("wait");
  const [nudge, setNudge] = useState(false);
  const ctl = useRef<GourdCtl | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const padRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x0: number; y0: number; pts: { x: number; y: number; t: number }[]; moved: boolean } | null>(null);
  const eatClick = useRef(false);

  // 화면 속 카메라(뒤 카메라) — 못 쓰면(권한 거부·PC·자동 테스트) 휴대폰 기본 카메라로
  async function startCam() {
    if (stream.current || taken.current || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      if (!alive.current || taken.current) return s.getTracks().forEach((t) => t.stop());
      stream.current = s;
      camOk.current = true;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
      }
      setLive(true);
    } catch {
      setLive(false);
    }
  }
  function stopCam() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setLive(false);
  }
  useEffect(() => {
    alive.current = true;
    const t = setTimeout(() => void startCam(), 0);
    return () => {
      clearTimeout(t);
      alive.current = false;
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, []);

  // 겨누기 원이 다시 처음부터 돌기 시작한 시각(타이밍 판정)
  useEffect(() => {
    if (stage === "aim") ringT0.current = performance.now();
  }, [stage, photo]);

  // 버리기 인증을 기다리는 줍기 수(최근 2시간) — 수거함 QR 한 번에 모두 인증된다
  useEffect(() => {
    if (!me || !res) return;
    let ok = true;
    supabase()
      .from("pickups")
      .select("id", { count: "exact", head: true })
      .eq("user_id", me.userId)
      .eq("status", "pending")
      .gte("created_at", new Date(Date.now() - 2 * 3600_000).toISOString())
      .then(({ count }) => ok && setPending(count ?? 1));
    return () => {
      ok = false;
    };
  }, [me, res]);

  function ringTier(): Tier {
    const t = ((performance.now() - ringT0.current) % RING_MS) / RING_MS;
    const scale = 1 - 0.65 * (1 - Math.abs(1 - 2 * t));
    return scale < 0.5 ? "perfect" : scale < 0.75 ? "great" : "nice";
  }

  function grab(): string {
    const v = video.current!;
    const k = Math.min(1, 1024 / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * k);
    c.height = Math.round(v.videoHeight * k);
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.82);
  }

  /** 호리병 던지기 = 셔터 */
  function onShutter() {
    if (running.current) return;
    unlock();
    if (live && video.current?.videoWidth) void shoot(Promise.resolve(grab()));
    else {
      ctl.current?.drop(); // 기본 카메라로 찍고 돌아오면 손에서 다시 날아감(튕긴 세기·방향은 기억)
      input.current?.click();
    }
  }

  // 던지기 패드: 위로 튕기면 던짐(빠를수록 세게 · 옆으로 튕긴 만큼 휨) · 그냥 누르면 기본 세기 · 약하게 밀면 손으로 돌아오고 '더 세게!'
  const padLive = (stage === "aim" && !photo) || stage === "escaped";
  function throwIt(f: Flick) {
    ctl.current?.aim(f);
    if (stage === "escaped") retry.current?.();
    else onShutter();
  }
  function padDown(e: PointerEvent<HTMLDivElement>) {
    if (!padLive || drag.current) return;
    unlock();
    eatClick.current = false;
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, pts: [{ x: e.clientX, y: e.clientY, t: performance.now() }], moved: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId); // 패드 밖으로 끌어도 계속 따라감
    } catch {
      /* 이미 끝난 포인터 */
    }
    ctl.current?.hold(e.clientX, e.clientY);
  }
  function padMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const t = performance.now();
    d.pts.push({ x: e.clientX, y: e.clientY, t });
    while (d.pts.length > 2 && t - d.pts[0].t > 110) d.pts.shift();
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 10) d.moved = true;
    ctl.current?.move(e.clientX, e.clientY);
  }
  function padUp(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.moved) return void ctl.current?.drop(); // 그냥 누름 → click 에서 던짐
    eatClick.current = true;
    const a = d.pts[0];
    const ms = Math.max(16, performance.now() - a.t);
    const vx = ((e.clientX - a.x) / ms) * 1000;
    const vy = ((e.clientY - a.y) / ms) * 1000;
    if (-vy > 450 && d.y0 - e.clientY > 30) throwIt({ power: clamp(-vy / 1500, 0.7, 1.3), side: clamp(vx / 1100, -1, 1) });
    else {
      ctl.current?.drop();
      setNudge(true);
      setTimeout(() => setNudge(false), 1400);
    }
  }
  function padCancel() {
    drag.current = null;
    ctl.current?.drop();
  }
  function padTap() {
    if (eatClick.current) return void (eatClick.current = false);
    if (!padLive) return;
    unlock();
    throwIt({ power: 1, side: 0 });
  }
  function padKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    padTap();
  }

  /** 또 찍기: 다시 겨누기(화면 속 카메라가 되면 카메라로, 아니면 기본 카메라 바로 열기) */
  function again() {
    if (running.current) return;
    unlock();
    taken.current = false;
    setPhoto(null);
    setRes(null);
    setShown(false);
    setFail(null);
    setStage("aim");
    if (camOk.current) void startCam();
    else input.current?.click();
  }

  async function shoot(photoP: Promise<string>) {
    if (running.current) return;
    running.current = true;
    const fast = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const flyMs = gl === "on" ? 1050 : 620; // 3D 는 포물선 + 통통 착지까지
    const t = ringTier();
    setTier(t);
    setNear("");
    setRethrow(false);
    setRes(null);
    setShown(false);
    setFail(null);
    setWob(0);
    try {
      let dataUrl: string;
      try {
        dataUrl = await photoP;
      } catch (e) {
        setFail({ code: "client", message: String((e as Error).message || e) });
        setStage("fail");
        return;
      }
      taken.current = true;
      setPhoto(dataUrl);
      stopCam();
      // 인식은 바로 시작 — 던지고 들썩이는 동안 답이 온다
      let done = false;
      const req = api<Ok & Fail>("/api/recognize", { method: "POST", body: JSON.stringify({ image: dataUrl }) })
        .catch((e) => ({ ok: false, status: 0, data: { code: "client", message: String((e as Error).message || e) } as Ok & Fail }))
        .finally(() => (done = true));
      let w = 0;
      const shake = async () => {
        w++;
        setWob(w);
        if (alive.current) {
          sfx.wobble();
          vib(25);
        }
        await wait(950);
      };
      if (!fast) {
        setStage("throw");
        sfx.whoosh();
        vib(15);
        await wait(flyMs);
        setStage("suck");
        sfx.pop();
        await wait(520);
        setStage("wobble");
        while (!done && w < 6) await shake();
      }
      const r = await req;
      if (!(r.ok && r.data.pickupId)) {
        setFail({ code: r.data.code || String(r.status), message: r.data.message || "인식하지 못했어요" });
        setStage("fail");
        if (!alive.current) return;
        sfx.fail();
        vib([60, 40, 60]);
        return;
      }
      // 그사이 다른 탭에 가 있으면 연출·소리 없이 결과만 남겨 둔다(돌아오면 바로 결과 카드)
      if (!alive.current) {
        setRes(r.data);
        setStage("caught");
        setShown(true);
        return;
      }
      const rarity = r.data.item.rarity;
      const escape = !fast && !!KKAEBI[r.data.item.id] && t !== "perfect" && Math.random() < ESCAPE[rarity];
      setRes(r.data);
      if (!fast) {
        // 희귀할수록 오래 들썩(★1번 · ★★ 2번 · ★★★ 3번), 탈출이면 그 전에 튀어나옴
        const need = escape ? Math.floor(Math.random() * rarity) : rarity;
        while (w < need) await shake();
      }
      if (escape) {
        setNear(NEAR[Math.min(w, 2)]);
        setStage("escaped");
        sfx.escape();
        vib(90);
        // '다시 던지기'를 누르거나 3.5초 뒤 저절로
        await new Promise<void>((ok) => {
          retry.current = ok;
          setTimeout(ok, 3500);
        });
        retry.current = null;
        if (!alive.current) {
          setStage("caught");
          setShown(true);
          return;
        }
        setRethrow(true);
        setWob(0);
        w = 0;
        setStage("throw");
        sfx.whoosh();
        await wait(flyMs);
        setStage("suck");
        sfx.pop();
        await wait(520);
        setStage("wobble");
        await shake();
      }
      setStage("caught");
      if (alive.current) {
        sfx.caught();
        vib([30, 40, 30, 40, 90]);
      }
      await wait(fast ? 0 : 1600);
      setShown(true);
    } finally {
      running.current = false;
    }
  }

  async function choose(c: Cand) {
    if (!res) return;
    const r = await api<{ item: Ok["item"] }>(`/api/pickups/${res.pickupId}`, { method: "PATCH", body: JSON.stringify({ item: c.item }) });
    if (r.ok) {
      setRes({ ...res, item: r.data.item, lowConfidence: false });
    }
  }

  const pct = res ? Math.round(res.result.confidence * 100) : 0;
  const kb = res ? KKAEBI[res.item.id] : undefined;
  const had = res?.item.had ?? 0; // 이미 수거함에 넣은 같은 품목
  const after = had + (res?.item.waiting ?? 1); // 지금 기다리는 것까지 다 넣으면
  const throwing = !!photo && stage !== "fail" && !(stage === "caught" && shown);
  const pageState = stage === "fail" ? "fail" : shown ? "result" : photo ? "busy" : "idle";

  return (
    <AppShell me={me}>
      <div className="h-full overflow-y-auto px-4 pb-6" data-testid="capture-page" data-state={pageState} data-stage={stage}>
        <div className="flex items-center gap-2 pt-1">
          <ScanLine className="h-5 w-5 text-lime" />
          <h1 className="font-head text-[20px] text-white">줍기 촬영</h1>
          <button
            onClick={() => setSfxOff(!muted)}
            aria-label={muted ? "소리·진동 켜기" : "소리·진동 끄기"}
            className="ml-auto grid h-9 w-9 place-items-center rounded-full border border-white/20 text-on-dark2"
            data-testid="sfx-toggle"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>

        {/* 카메라 · 사진 + 포획 연출, 그 아래 던지기 패드(손) — 3D 호리병 캔버스가 둘 다 덮는다(부적·글자 같은 연출은 그 위 z-20) */}
        <div ref={wrapRef} className="relative isolate mt-3">
          <div ref={boxRef} className="relative aspect-[4/3] w-full overflow-hidden rounded-[16px] bg-ink2" data-testid="capture-photo">
            <video ref={video} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${live && !photo ? "" : "invisible"}`} />
            {photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="찍은 사진" className="absolute inset-0 h-full w-full object-cover" />
            )}
            {!photo && !live && (
              <p className="absolute inset-x-0 bottom-3 text-center text-[13px] text-on-dark3">쓰레기를 가까이 비추고, 호리병을 위로 휙!</p>
            )}
            <div aria-hidden className="pointer-events-none absolute inset-[18%] rounded-md border-[3px] border-lime/90 [mask:linear-gradient(#000_0_0)_top/100%_22%_no-repeat,linear-gradient(#000_0_0)_bottom/100%_22%_no-repeat]" />

            {/* 겨누기: '?' 줍깨비 + 줄었다 커지는 원 */}
            {!photo && stage === "aim" && (
              <div className="pointer-events-none absolute inset-0" data-testid="capture-aim" aria-hidden>
                <span className="ring-pulse absolute top-[44%] left-1/2 block aspect-square h-[70%] rounded-full border-[3px] border-lime/90 shadow-[0_0_14px_rgba(210,245,74,0.6)]" />
                <span className="absolute top-[44%] left-1/2 block aspect-square h-[70%] -translate-x-1/2 -translate-y-1/2 scale-[0.5] rounded-full border border-dashed border-white/40" />
                <Mystery className="kb-bob absolute top-[44%] left-1/2 h-[34%]" />
              </div>
            )}

            {/* 포획 연출 */}
            {photo && (
              <div
                className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${throwing || stage === "fail" ? "opacity-100" : "opacity-0"}`}
                data-testid="capture-catch"
                data-stage={stage}
                aria-hidden={!throwing}
              >
                <div className="absolute inset-0 bg-ink/55" />
                {/* 과녁: 처음엔 '?', 다시 던질 땐 튀어나온 줍깨비 */}
                {(stage === "throw" || stage === "suck") && (
                  <span
                    className={`absolute top-[40%] left-1/2 block h-[38%] ${stage === "suck" ? "kb-suck" : ""}`}
                    style={{ transform: "translate(-50%, -50%)" }}
                  >
                    {rethrow && res && kb ? (
                      <Kkaebi id={res.item.id} look="lost" className="h-full w-auto" />
                    ) : (
                      <Mystery className="h-full w-auto" />
                    )}
                  </span>
                )}
                {stage === "fail" && <Mystery className="kb-flee absolute top-[40%] left-1/2 h-[34%]" />}
                {/* 호리병(2D — 3D 를 못 쓸 때) */}
                {stage !== "fail" && gl !== "on" && (
                  <span
                    key={stage === "wobble" ? `w${wob}` : stage}
                    className={`absolute top-[50%] left-1/2 block h-[38%] ${stage === "throw" ? "gourd-fly" : stage === "wobble" && wob > 0 ? "gourd-wobble" : ""}`}
                    style={{ transform: "translate(-50%, 0)" }}
                  >
                    <Gourd
                      className="h-full w-auto drop-shadow-[0_6px_10px_rgba(4,7,14,0.6)]"
                      corkClass={stage === "suck" ? "cork-open" : stage === "escaped" ? "cork-pop" : ""}
                      glow={stage === "caught" ? 3 : Math.min(wob, 3)}
                    />
                    {stage === "caught" && <Talisman className="seal-slap absolute top-[62%] left-1/2 h-[46%]" />}
                  </span>
                )}
                {/* 3D 호리병 몸통(촬영 칸 79%)에 부적 철썩 */}
                {stage === "caught" && gl === "on" && <Talisman className="seal-slap absolute top-[79%] left-1/2 z-20 h-[14%]" />}
                {/* 들썩 게이지 3칸 */}
                {(stage === "wobble" || stage === "caught") && (
                  <div className="absolute top-[90%] left-1/2 z-20 flex -translate-x-1/2 gap-1.5" data-testid="catch-gauge" data-wob={wob}>
                    {[1, 2, 3].map((i) => (
                      <span key={i} className={`h-2 w-5 rounded-full ${stage === "caught" || wob >= i ? "bg-lime" : "bg-white/25"}`} />
                    ))}
                  </div>
                )}
                {/* 던진 한마디 */}
                {stage === "throw" && tier && !rethrow && (
                  <span className="tier-pop font-head absolute top-[8%] left-1/2 z-20 text-[30px] whitespace-nowrap text-lime drop-shadow-[0_3px_0_#0F1522]">
                    {TIER_TEXT[tier]}
                  </span>
                )}
                {/* 탈출 */}
                {stage === "escaped" && res && kb && (
                  <>
                    <span className="kb-taunt absolute top-[34%] left-1/2 z-20 block h-[40%]">
                      <Kkaebi id={res.item.id} look="lost" className="h-full w-auto" />
                    </span>
                    <span className="tier-pop font-head absolute top-[6%] left-1/2 z-20 text-[26px] whitespace-nowrap text-coral drop-shadow-[0_3px_0_#0F1522]">
                      {near}
                    </span>
                  </>
                )}
                {/* 봉인 */}
                {stage === "caught" && res && (
                  <>
                    {Array.from({ length: 12 }, (_, i) => (
                      <span
                        key={i}
                        className={`spark absolute ${gl === "on" ? "top-[79%]" : "top-[62%]"} left-1/2 z-20 block h-4 w-1.5 rounded-full bg-lime`}
                        style={{ ["--a" as string]: `${i * 30}deg`, transformOrigin: "50% 100%" }}
                      />
                    ))}
                    <span
                      className="stamp-in font-head absolute top-[22%] left-1/2 z-20 flex items-center gap-1.5 rounded-[12px] border-[3px] bg-ink/85 py-1 pr-4 pl-2 text-[24px] whitespace-nowrap"
                      style={{ borderColor: RARE_COLOR[res.item.rarity], color: RARE_COLOR[res.item.rarity] }}
                      data-testid="catch-stamp"
                    >
                      {kb && <Kkaebi id={res.item.id} evolved={had >= EVOLVE_AT} look="lost" className="-my-3 h-12 w-12" />}
                      {kb ? `${josa(had >= EVOLVE_AT ? kb.evo : kb.name, "을")} 봉인!` : "잡았다!"}
                    </span>
                    <span className="float-up font-num absolute top-[36%] left-1/2 z-20 text-[22px] whitespace-nowrap text-white" style={{ animationDelay: "0.35s" }}>
                      {rewards && !rewards.open ? (res.item.newItem ? "새 도감!" : "기록!") : `+${res.item.points}P${res.item.newItem ? ` · 새 도감 +${res.item.newBonus}P` : ""}`}
                    </span>
                  </>
                )}
              </div>
            )}
            {stage === "escaped" && (
              <button
                onClick={() => retry.current?.()}
                className="absolute bottom-3 left-1/2 z-20 h-11 -translate-x-1/2 rounded-full bg-lime px-5 text-[15px] font-extrabold text-ink"
                data-testid="rethrow"
              >
                다시 던지기!
              </button>
            )}
            {res && shown && (
              <span className="chip chip-lime font-pix absolute right-3 bottom-3" data-testid="tag">
                {res.item.name} {pct}%
              </span>
            )}
          </div>
          {/* 던지기 패드(손) — 위로 튕기거나 누르면 던짐. 3D 를 불러오기 전·못 쓸 땐 2D 호리병 그림 */}
          {!shown && stage !== "fail" && (
            <div
              ref={padRef}
              role="button"
              tabIndex={padLive ? 0 : -1}
              aria-disabled={!padLive}
              aria-label="호리병 던지기 — 위로 튕기거나 누르면 사진이 찍혀요"
              data-testid="capture-button"
              data-live={padLive ? "1" : "0"}
              onPointerDown={padDown}
              onPointerMove={padMove}
              onPointerUp={padUp}
              onPointerCancel={padCancel}
              onClick={padTap}
              onKeyDown={padKey}
              className={`relative mt-3 grid h-[160px] touch-none grid-cols-[1fr_92px_1fr] items-center rounded-[16px] border px-3.5 select-none ${
                padLive
                  ? "cursor-grab border-lime/35 bg-[radial-gradient(ellipse_at_50%_86%,rgba(210,245,74,0.24),transparent_62%)] active:cursor-grabbing"
                  : "border-white/10 bg-white/[0.03]"
              }`}
            >
              <span className="leading-tight">
                {padLive ? (
                  <>
                    <b className="block text-[18px] font-extrabold text-lime">{stage === "escaped" ? "다시 던지기!" : "호리병 던지기"}</b>
                    <span className={`text-[13px] font-bold ${nudge ? "text-coral" : "text-on-dark2"}`}>{nudge ? "더 세게 위로!" : "위로 휙 튕기기"}</span>
                    <span className="mt-0.5 block text-[12px] text-on-dark3">누르기만 해도 돼요</span>
                  </>
                ) : (
                  <b className="text-[15px] font-extrabold text-white">{PAD_TEXT[stage] ?? ""}</b>
                )}
              </span>
              <span />
              <span className="text-right text-[12.5px] leading-tight font-bold text-on-dark2">
                {stage === "aim" && padLive && (
                  <>
                    원이 작을 때
                    <br />
                    던지면 <b className="text-lime">완벽해!</b>
                  </>
                )}
              </span>
              {padLive && <ChevronsUp className="chev-up pointer-events-none absolute top-1 left-1/2 h-6 w-6 -translate-x-1/2 text-lime/80" aria-hidden />}
              {padLive && gl !== "on" && <Gourd className="pointer-events-none absolute bottom-[20%] left-1/2 h-[58%] w-auto -translate-x-1/2 -rotate-12" />}
            </div>
          )}
          {gl !== "off" && (
            <Gourd3D
              ctl={ctl}
              wrap={wrapRef}
              box={boxRef}
              pad={padRef}
              stage={stage}
              wob={wob}
              show={!shown}
              onLand={() => {
                sfx.thud();
                vib(20);
              }}
              onReady={() => setGl("on")}
              onNoGL={() => setGl("off")}
            />
          )}
        </div>

        <input
          ref={input}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          data-testid="capture-input"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void shoot(shrink(f));
            e.target.value = "";
          }}
        />

        {fail && (
          <div className="mt-3" role="alert">
            <p className="rounded-[12px] border border-coral/70 bg-coral/10 px-4 py-3 text-[14px] text-white" data-testid="capture-fail">
              {fail.message}
            </p>
            <button
              onClick={again}
              className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-[12px] border border-white/25 text-[15px] font-bold text-on-dark"
            >
              <RotateCcw className="h-4 w-4" /> 다시 찍기
            </button>
          </div>
        )}

        {/* 인식 결과 카드(잡은 뒤) */}
        {res && shown && (
          <section className="feed-in mt-3 rounded-[16px] border border-white/12 bg-white/[0.07] p-4" data-testid="result-card" data-pickup={res.pickupId}>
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
                  <span className="text-[14px]" style={{ color: RARE_COLOR[res.item.rarity] }}>
                    {stars(res.item.rarity)}
                  </span>
                  {rewards && !rewards.open ? (
                    <span className="chip chip-od h-6 text-[12.5px]">기록만</span>
                  ) : (
                    <span className="chip chip-lime h-6 text-[12.5px]">+{res.item.points}P</span>
                  )}
                  {res.item.newItem && (
                    <span className="chip h-6 border-[1.5px] border-lime text-[12.5px] text-lime" data-testid="new-badge">
                      새 도감{rewards && !rewards.open ? "!" : ` +${res.item.newBonus}P`}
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
                  <>수거함에 넣으면 색이 돌아와요! 진화까지 {EVOLVE_AT - after}번 더</>
                )}
              </p>
            )}
            {res.result.brand && (
              <p className="mt-2.5 text-[13.5px] text-on-dark2" data-testid="brand">
                <b className="text-lime">{res.result.brand}</b> 확인!
              </p>
            )}

            {res.lowConfidence && (
              <div className="mt-3" data-testid="candidates">
                <p className="text-[13.5px] font-bold text-on-dark2">음… 이 중에 뭐예요?</p>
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
                <b data-testid="pending-title">{rewards && !rewards.open ? "지금 넣으면 기록만 남아요" : "수거함에 넣어야 점수!"}</b>
                <br />
                <span className="text-on-dark2">
                  {rewards && !rewards.open
                    ? `점수는 ${hhOf(rewards.next!)}부터 찍은 것만 줘요`
                    : pending > 1
                      ? "다 모아서 수거함 QR 한 번만 찍으면 끝"
                      : "가까운 수거함 QR을 폰 카메라로 찍어요"}
                </span>
              </div>
              <b className="font-num ml-auto text-[20px] text-coral" data-testid="pending-count">
                {Math.max(1, pending)}
              </b>
            </div>
          </section>
        )}

        {res && shown && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onClick={again} className="flex h-12 items-center justify-center gap-2 rounded-[12px] border border-white/25 text-[15px] font-bold text-on-dark">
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
