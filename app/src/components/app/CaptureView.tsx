"use client";
// 줍기 촬영 = 호리병 던지기. 카메라가 화면을 꽉 채우고 그 위에 3D 장면(Gourd3D)이 겹친다.
// 정체 모를 도깨비불을 겨누고(육각이 줄었다 커짐 — 작을 때 던지면 '완벽해!') 나전칠기 호리병을 손가락으로 위로 튕기면(누르기만 해도 됨)
// 사진이 찍히며 포착(찰칵 + 초점 줌) → 호리병이 포물선으로 날아가 쿵 → 사진이 소용돌이치며 빨려 들고 → 들썩이는 동안 서버 인식(Gemini, 2초 안팎)
// → 부적 '철썩' 봉인, 또는 탈출(★★ 15% · ★★★ 40%, 한 번만 · 두 번째는 반드시 성공 · '완벽해!'면 탈출 없음).
// 점수·기록은 사진을 올리는 순간 서버에 저장된다 — 포획은 재미 연출일 뿐 못 잡는 일은 없다. 카메라를 못 쓰면 휴대폰 기본 카메라(파일 입력)로 찍고 같은 연출.
// 잡은 줍깨비는 흑백(아직 정화 전) — 수거함에 넣으면 컬러, 같은 품목 EVOLVE_AT 번째면 진화. 여러 개 주웠으면 다 찍고 수거함 QR 은 한 번만(결과 창 'QR 찍기' → 앱 안에서 읽음, ScanView).
// 소리(public/sfx · 못 불러오면 합성음)·진동은 오른쪽 위 스피커 버튼으로 끄고 켠다. 동작 줄이기 설정이면 연출 없이 바로 결과.
// WebGL 을 못 쓰는 기기(또는 3D 를 불러오기 전)는 2D 호리병 연출.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import Link from "next/link";
import { ChevronsUp, QrCode, RotateCcw, Volume2, VolumeX } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import Gourd3D, { type Flick, type GourdCtl } from "@/components/app/Gourd3D";
import Hopae from "@/components/app/Hopae";
import ItemIcon from "@/components/app/ItemIcon";
import Kkaebi, { Gourd, Mystery, Talisman } from "@/components/app/Kkaebi";
import { EVOLVE_AT, KKAEBI, josa } from "@/lib/kkaebi";
import { api, supabase } from "@/lib/supabase/browser";
import type { Bounty } from "@/lib/bounty";
import { displayBrand } from "@/lib/partners";
import { stars, type Rarity } from "@/lib/catalog";
import { useMe } from "@/lib/me";
import { pendingChanged } from "@/lib/pending";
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
  bounty?: Bounty | null; // 본가 방: 이 깨비의 본가가 건 사례금(호패)
};
type Fail = { code: string; message: string };
type Stage = "aim" | "throw" | "suck" | "wobble" | "escaped" | "caught" | "fail";
type Tier = "nice" | "great" | "perfect";

const TIER_TEXT: Record<Tier, string> = { nice: "좋아!", great: "멋져!", perfect: "완벽해!" };
const ESCAPE: Record<Rarity, number> = { 1: 0, 2: 0.15, 3: 0.4 };
const NEAR = ["앗, 바로 빠져나왔다!", "아깝다!", "조금만 더였는데!"];
const RARE_COLOR: Record<Rarity, string> = { 1: "#D2F54A", 2: "#F7D84A", 3: "#FF6B45" };
const RING_MS = 1400;
const PAD_TEXT: Partial<Record<Stage, string>> = { throw: "포착!", suck: "빨아들이는 중…", wobble: "들썩들썩… 버텨라!", caught: "봉인 성공!" };
const HEX = "polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)";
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
  const camGen = useRef(0); // 카메라 켜기 번호 — 그사이 탭을 떠났으면 늦게 온 카메라를 바로 끈다
  const camWait = useRef(0); // 카메라를 켜기 시작한 시각(0 = 켜는 중 아님)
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
  const [slow, setSlow] = useState(false); // 들썩임이 끝났는데도 인식 답이 아직 안 옴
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
  const [lite, setLite] = useState(false); // 3D 효과를 가볍게(사진 효과는 DOM 으로)
  const [nudge, setNudge] = useState(""); // 패드 안내(약하게 던짐 · 카메라 켜는 중)
  const [holding, setHolding] = useState(false); // 호리병을 들고 있음(카메라가 살짝 당겨짐)
  const [pickErr, setPickErr] = useState("");
  const choosing = useRef(false);
  const [shake, setShake] = useState(0); // 흔들림 번호(홀짝으로 애니메이션을 다시 시작)
  const ctl = useRef<GourdCtl | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const padRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x0: number; y0: number; pts: { x: number; y: number; t: number }[]; moved: boolean } | null>(null);
  const eatClick = useRef(false);

  // 화면 속 카메라(뒤 카메라) — 못 쓰면(권한 거부·PC·자동 테스트) 휴대폰 기본 카메라로
  async function startCam() {
    if (stream.current || camWait.current || taken.current || !navigator.mediaDevices?.getUserMedia) return;
    const g = ++camGen.current;
    camWait.current = performance.now();
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      if (g !== camGen.current || !alive.current || taken.current) return s.getTracks().forEach((t) => t.stop());
      stream.current = s;
      camOk.current = true;
      if (video.current) {
        video.current.srcObject = s;
        await video.current.play().catch(() => {});
      }
      setLive(true);
    } catch {
      setLive(false);
    } finally {
      if (g === camGen.current) camWait.current = 0;
    }
  }
  function stopCam() {
    camGen.current++;
    camWait.current = 0;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setLive(false);
  }
  useEffect(() => {
    alive.current = true;
    const gen = camGen;
    const t = setTimeout(() => void startCam(), 0);
    return () => {
      clearTimeout(t);
      alive.current = false;
      gen.current++;
      camWait.current = 0;
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      setLive(false); // 돌아와서 새 카메라가 켜지기 전에 예전 장면이 찍히지 않게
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
      .then(({ count }) => {
        if (!ok) return;
        setPending(count ?? 1);
        pendingChanged(); // 아래 탭 '수거함 QR' 숫자도 바로
      });
    return () => {
      ok = false;
    };
  }, [me, res]);

  /** 겨누기 육각 크기 1 → 0.35 → 1 */
  function ringScale() {
    const t = ((performance.now() - ringT0.current) % RING_MS) / RING_MS;
    return 1 - 0.65 * (1 - Math.abs(1 - 2 * t));
  }
  function ringTier(): Tier {
    const scale = ringScale();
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

  function hint(text: string) {
    setNudge(text);
    setTimeout(() => setNudge((x) => (x === text ? "" : x)), 1400);
  }

  /** 호리병 던지기 = 셔터 */
  function onShutter() {
    if (running.current) return;
    unlock();
    const track = stream.current?.getVideoTracks()[0];
    if (live && track?.readyState === "live" && video.current?.videoWidth) void shoot(Promise.resolve(grab()));
    else if (camWait.current && performance.now() - camWait.current < 4000) {
      // 아직 켜지는 중 — 기본 카메라를 엉뚱하게 열지 않고 잠깐 기다리게(권한 창을 오래 두면 기본 카메라로)
      ctl.current?.drop();
      hint("카메라 켜는 중이에요!");
    } else {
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
    drag.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, pts: [{ x: e.clientX, y: e.clientY, t: e.timeStamp }], moved: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId); // 패드 밖으로 끌어도 계속 따라감
    } catch {
      /* 이미 끝난 포인터 */
    }
    if (ctl.current?.hold(e.clientX, e.clientY)) {
      sfx.grab();
      vib(8);
    }
    setHolding(true);
  }
  function padMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const t = e.timeStamp; // 처리한 시각이 아니라 손가락이 움직인 시각 — 느린 휴대폰이 잠깐 멈춰도 던진 속도가 그대로
    d.pts.push({ x: e.clientX, y: e.clientY, t });
    while (d.pts.length > 2 && t - d.pts[0].t > 110) d.pts.shift();
    if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 10) d.moved = true;
    ctl.current?.move(e.clientX, e.clientY);
  }
  function padUp(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    setHolding(false);
    if (!d.moved) return void ctl.current?.drop(); // 그냥 누름 → click 에서 던짐
    eatClick.current = true;
    const a = d.pts[0];
    const ms = Math.max(16, e.timeStamp - a.t);
    const vx = ((e.clientX - a.x) / ms) * 1000;
    const vy = ((e.clientY - a.y) / ms) * 1000;
    if (-vy > 450 && d.y0 - e.clientY > 30) throwIt({ power: clamp(-vy / 1500, 0.7, 1.3), side: clamp(vx / 1100, -1, 1) });
    else {
      ctl.current?.drop();
      hint("더 세게 위로!");
    }
  }
  function padCancel() {
    drag.current = null;
    setHolding(false);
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
    setPickErr("");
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
          sfx.wobble(w);
          vib([20 + w * 8, 60, 14]);
        }
        await wait(950);
      };
      if (!fast) {
        setStage("throw");
        sfx.lock();
        sfx.whoosh();
        vib([14, 30, 20]);
        await wait(flyMs);
        setStage("suck");
        sfx.suck();
        vib([8, 30, 8, 30, 12]);
        await wait(520);
        setStage("wobble");
        while (!done && w < 6) await shake();
        if (!done) setSlow(true);
      }
      const r = await req;
      setSlow(false);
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
        sfx.suck();
        await wait(520);
        setStage("wobble");
        await shake();
      }
      setStage("caught");
      if (alive.current) {
        sfx.caught();
        vib([0, 150, 60, 40, 30, 40, 120]);
        if (!fast) setTimeout(() => setShake((n) => n + 1), 160); // 부적이 붙는 순간
      }
      await wait(fast ? 0 : 1900);
      setShown(true);
    } finally {
      running.current = false;
    }
  }

  async function choose(c: Cand) {
    if (!res || choosing.current) return;
    choosing.current = true;
    setPickErr("");
    const id = res.pickupId;
    const r = await api<{ item: Ok["item"]; bounty?: Bounty | null; message?: string }>(`/api/pickups/${id}`, { method: "PATCH", body: JSON.stringify({ item: c.item }) });
    choosing.current = false;
    // 그사이 '또 찍기'를 눌렀으면 새 결과를 덮지 않음
    if (r.ok) setRes((x) => (x && x.pickupId === id ? { ...x, item: r.data.item, bounty: r.data.bounty ?? null, lowConfidence: false } : x));
    else setPickErr(r.data.message || "바꾸지 못했어요. 다시 눌러 주세요");
  }

  const pct = res ? Math.round(res.result.confidence * 100) : 0;
  const kb = res ? KKAEBI[res.item.id] : undefined;
  const had = res?.item.had ?? 0; // 이미 수거함에 넣은 같은 품목
  const after = had + (res?.item.waiting ?? 1); // 지금 기다리는 것까지 다 넣으면
  const throwing = !!photo && stage !== "fail" && !(stage === "caught" && shown);
  const pageState = stage === "fail" ? "fail" : shown ? "result" : photo ? "busy" : "idle";
  const tint = RARE_COLOR[res?.item.rarity ?? 1];
  const bounty = res?.bounty && !(rewards && !rewards.open) && !res.bounty.blurry && !res.bounty.copy ? res.bounty : null; // 받을 본가 사례금(보상 시간, 호패가 또렷하고 실제 물건일 때만)
  const flat = gl !== "on"; // 2D 연출(3D 를 못 쓰거나 불러오기 전)

  return (
    <AppShell me={me} overlay>
      <div className="relative h-full overflow-hidden bg-ink" data-testid="capture-page" data-state={pageState} data-stage={stage}>
        <h1 className="sr-only">줍기 촬영</h1>
        {/* 카메라 · 사진이 화면을 채우고, 3D 캔버스(z-10)와 글자 연출(z-20)이 그 위에 */}
        <div ref={wrapRef} className={`absolute inset-0 isolate ${shake ? (shake % 2 ? "cap-shake-a" : "cap-shake-b") : ""}`}
          onAnimationEnd={(e) => e.target === e.currentTarget && setShake(0)} // 탭을 갔다 와도 다시 흔들리지 않게
        >
          <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_50%_36%,#1c2740_0%,#0f1522_70%)]" data-testid="capture-photo">
            <video
              ref={video}
              playsInline
              muted
              className={`absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out ${holding ? "scale-[1.07]" : "scale-100"} ${live && !photo ? "" : "invisible"}`}
            />
            {photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="찍은 사진" className={`absolute inset-0 h-full w-full object-cover transition-transform duration-700 ${shown ? "scale-[1.04]" : ""}`} />
            )}
            <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-ink/85 to-transparent" />
            <span aria-hidden className={`pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink via-ink/60 to-transparent transition-[height] duration-500 ${shown ? "h-full" : "h-[46%]"}`} />
            {photo && (flat || lite) && <span aria-hidden className={`pointer-events-none absolute inset-0 bg-ink/50 transition-opacity duration-500 ${throwing || stage === "fail" ? "opacity-100" : "opacity-0"}`} />}

            {/* 겨누기 */}
            {!photo && stage === "aim" && (
              <div className="pointer-events-none absolute inset-0" data-testid="capture-aim">
                {flat && (
                  <span aria-hidden>
                    <span className="ring-pulse absolute top-[36%] left-1/2 block aspect-square h-[30%] rounded-full border-[3px] border-lime/90 shadow-[0_0_14px_rgba(210,245,74,0.6)]" />
                    <Mystery className="kb-bob absolute top-[36%] left-1/2 h-[20%]" />
                  </span>
                )}
              </div>
            )}

            {/* 포획 연출 */}
            {photo && (
              <div
                className={`pointer-events-none absolute inset-0 z-20 transition-opacity duration-500 ${throwing || stage === "fail" ? "opacity-100" : "opacity-0"}`}
                data-testid="capture-catch"
                data-stage={stage}
                aria-hidden={!throwing}
              >
                {/* 찰칵 번쩍 */}
                {stage === "throw" && <span className="cap-flash absolute inset-0 bg-white" />}
                {/* 과녁: 3D 면 도깨비불(캔버스), 다시 던질 땐 튀어나온 줍깨비 */}
                {(stage === "throw" || stage === "suck") && (flat || rethrow) && (
                  <span className={`absolute top-[36%] left-1/2 block h-[22%] ${stage === "suck" ? "kb-suck" : ""}`} style={{ transform: "translate(-50%, -50%)" }}>
                    {rethrow && res && kb ? <Kkaebi id={res.item.id} look="lost" className="h-full w-auto" /> : <Mystery className="h-full w-auto" />}
                  </span>
                )}
                {stage === "fail" && flat && <Mystery className="kb-flee absolute top-[36%] left-1/2 h-[20%]" />}
                {/* 호리병(2D — 3D 를 못 쓸 때) */}
                {stage !== "fail" && flat && (
                  <span
                    key={stage === "wobble" ? `w${wob}` : stage}
                    className={`absolute top-[46%] left-1/2 block h-[20%] ${stage === "throw" ? "gourd-fly" : stage === "wobble" && wob > 0 ? "gourd-wobble" : ""}`}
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
                {/* 들썩 게이지: 육각 3칸 */}
                {(stage === "wobble" || stage === "caught") && (
                  <div className="absolute top-[69%] left-1/2 flex -translate-x-1/2 gap-1.5" data-testid="catch-gauge" data-wob={wob}>
                    {[1, 2, 3].map((i) => {
                      const on = stage === "caught" || wob >= i;
                      return <span key={`${i}${on}`} className={`h-[15px] w-[17px] ${on ? "cap-cell bg-lime" : "bg-white/20"}`} style={{ clipPath: HEX }} />;
                    })}
                  </div>
                )}
                {/* 던진 한마디 */}
                {stage === "throw" && tier && !rethrow && (
                  <span className={`cap-word font-head absolute top-[13%] left-1/2 text-[46px] whitespace-nowrap ${tier === "perfect" ? "cap-gold" : tier === "great" ? "cap-lime" : "cap-white"}`}>{TIER_TEXT[tier]}</span>
                )}
                {/* 탈출 */}
                {stage === "escaped" && res && kb && (
                  <>
                    <span className="kb-taunt absolute top-[36%] left-1/2 block h-[24%] drop-shadow-[0_0_24px_rgba(210,245,74,0.5)]">
                      <Kkaebi id={res.item.id} look="lost" className="h-full w-auto" />
                    </span>
                    <span className="cap-word cap-coral font-head absolute top-[14%] left-1/2 text-[32px] whitespace-nowrap">{near}</span>
                  </>
                )}
                {/* 봉인 */}
                {stage === "caught" && res && (
                  <>
                    <span className="cap-flash absolute inset-0" style={{ background: `color-mix(in srgb, ${tint} 35%, white)`, animationDelay: "0.15s" }} />
                    {flat &&
                      Array.from({ length: 12 }, (_, i) => (
                        <span key={i} className="spark absolute top-[56%] left-1/2 block h-4 w-1.5 rounded-full bg-lime" style={{ ["--a" as string]: `${i * 30}deg`, transformOrigin: "50% 100%" }} />
                      ))}
                    <div className="absolute inset-x-0 top-[10%] flex flex-col items-center bg-[radial-gradient(ellipse_at_center,rgba(9,13,22,0.92)_38%,transparent_78%)] pt-[2%] pb-6" style={{ ["--tint" as string]: tint }}>
                      <span className="cap-sub text-[14px] font-extrabold" style={{ color: tint }}>
                        {stars(res.item.rarity)} {kb ? "봉인 성공" : "잡았다"}
                      </span>
                      <span className="cap-name font-head mt-1 text-[44px] leading-none whitespace-nowrap text-white" data-testid="catch-stamp">
                        {kb ? (had >= EVOLVE_AT ? kb.evo : kb.name) : res.item.name}
                      </span>
                      <span className="cap-line mt-3 block h-[3px] w-[180px]" style={{ background: `linear-gradient(90deg, transparent, ${tint}, transparent)` }} />
                      <span className="cap-pts font-num mt-3 text-[26px] font-extrabold whitespace-nowrap text-white">
                        {rewards && !rewards.open ? (res.item.newItem ? "새 도감!" : "기록!") : `+${res.item.points}P`}
                        {res.item.newItem && rewards?.open !== false && <span className="ml-2 text-[19px] text-lime">새 도감 +{res.item.newBonus}P</span>}
                      </span>
                      {bounty && (
                        <span className="cap-pts mt-1.5 text-[15px] font-extrabold whitespace-nowrap text-[#f2c14e]">
                          {bounty.house} 본가 사례금 +{bounty.points}P
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
            {stage === "escaped" && (
              <button
                onClick={() => retry.current?.()}
                className="absolute top-[50%] left-1/2 z-20 h-12 -translate-x-1/2 rounded-full bg-lime px-6 text-[16px] font-extrabold text-ink shadow-[0_0_30px_rgba(210,245,74,0.55)]"
                data-testid="rethrow"
              >
                다시 던지기!
              </button>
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
              className={`absolute inset-x-0 bottom-0 z-[5] h-[38%] min-h-[min(220px,42dvh)] touch-none outline-none select-none focus-visible:shadow-[inset_0_0_0_3px_#d2f54a] ${padLive ? "cursor-grab active:cursor-grabbing" : ""}`}
            >
              <span className="sr-only">호리병을 위로 휙!</span>
              {padLive && flat && <Gourd className="pointer-events-none absolute bottom-[78px] left-1/2 h-[56%] w-auto -translate-x-1/2" />}
            </div>
          )}
          {/* 안내 글 — 캔버스 위 */}
          {!shown && stage !== "fail" && (
            <div aria-hidden className="pointer-events-none absolute inset-0 z-20">
              {padLive && stage === "aim" && (
                <p className="absolute top-[58px] left-1/2 -translate-x-1/2 max-[359px]:left-4 max-[359px]:translate-x-0 rounded-full bg-ink/75 px-3.5 py-1.5 text-[13px] font-bold whitespace-nowrap text-on-dark">
                  쓰레기를 비추고, 육각이 작을 때 던지면 <b className="text-[#FFDB75]">완벽해!</b>
                </p>
              )}
              <div className="absolute inset-x-0 bottom-3 text-center leading-tight [text-shadow:0_1px_6px_#0f1522]">
                {padLive ? (
                  <>
                    <ChevronsUp className={`chev-up mx-auto mb-0.5 h-5 w-5 text-lime ${holding ? "invisible" : ""}`} />
                    <b className={`block text-[17px] font-extrabold ${nudge ? "text-coral" : "text-white"}`}>{nudge || (stage === "escaped" ? "호리병을 다시 던져요!" : "호리병을 위로 휙!")}</b>
                    <span className="text-[12.5px] font-bold text-on-dark2">{live || stage === "escaped" ? "누르기만 해도 돼요" : "던지면 카메라가 열려요. 주운 쓰레기를 찍어요"}</span>
                  </>
                ) : (
                  <b key={slow ? "slow" : stage} className={`feed-in block pb-3 text-[18px] font-extrabold text-white ${slow ? "motion-safe:animate-pulse" : ""}`} role="status">
                    {stage === "aim" ? "알아보는 중…" : slow && stage === "wobble" ? "조금 느려요, 거의 다 됐어요…" : (PAD_TEXT[stage] ?? "")}
                  </b>
                )}
              </div>
            </div>
          )}
          {gl !== "off" && (
            <Gourd3D
              ctl={ctl}
              wrap={wrapRef}
              pad={padRef}
              stage={stage}
              wob={wob}
              show={!shown}
              photo={photo}
              live={live}
              again={rethrow}
              tint={tint}
              ring={ringScale}
              onLand={() => {
                sfx.thud();
                vib(40);
                setShake((n) => n + 1);
              }}
              onHot={() => {
                sfx.tick();
                vib(7);
              }}
              onReady={(l) => {
                setLite(l);
                setGl("on");
              }}
              onNoGL={() => setGl("off")}
              onGone={() => setGl((g) => (g === "off" ? g : "wait"))}
            />
          )}
        </div>

        <button
          onClick={() => setSfxOff(!muted)}
          aria-label={muted ? "소리·진동 켜기" : "소리·진동 끄기"}
          className="absolute top-[54px] right-4 z-20 grid h-10 w-10 place-items-center rounded-full border border-white/20 bg-ink/55 text-on-dark"
          data-testid="sfx-toggle"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>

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
          <div className="sheet-up absolute inset-x-0 bottom-0 z-30 mx-auto max-w-[560px] rounded-t-[26px] bg-ink2 px-4 pt-5 pb-5" role="alert">
            <p className="rounded-[14px] border border-coral/70 bg-coral/10 px-4 py-3.5 text-[15px] font-bold text-white" data-testid="capture-fail">
              {fail.message}
            </p>
            <button onClick={again} className="mt-3 flex h-[52px] w-full items-center justify-center gap-2 rounded-[13px] bg-lime text-[16px] font-extrabold text-ink">
              <RotateCcw className="h-4 w-4" /> 다시 찍기
            </button>
          </div>
        )}

        {/* 인식 결과(잡은 뒤) — 줍깨비가 튀어나온 아래 창 */}
        {res && shown && (
          <div className="sheet-up absolute inset-x-0 bottom-0 z-30 mx-auto flex max-h-[86%] w-full max-w-[560px] flex-col rounded-t-[28px] border-t border-white/12 bg-[linear-gradient(180deg,#1d273b_0%,#131a29_60%)] shadow-[0_-18px_60px_rgba(4,7,14,0.7)]">
            <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-[92px] flex justify-center">
              <span className="cap-glow absolute top-[4px] h-[150px] w-[150px] rounded-full" style={{ background: `radial-gradient(circle, ${tint}99 0%, ${tint}00 68%)` }} />
              <span className="cap-hero relative grid h-[150px] w-[150px] place-items-center">
                {kb ? (
                  <>
                    <Kkaebi id={res.item.id} evolved={had >= EVOLVE_AT} look="lost" className="h-[148px] w-[148px] drop-shadow-[0_12px_18px_rgba(4,7,14,0.65)]" testId="result-kkaebi" />
                    {res.bounty && <Hopae label={res.bounty.hopae} size="lg" glow={!res.bounty.blurry && !res.bounty.copy} blur={res.bounty.blurry || res.bounty.copy} swing className="right-[4px] bottom-[2px]" />}
                  </>
                ) : (
                  <span className="grid h-[92px] w-[92px] place-items-center bg-ink3" style={{ clipPath: HEX }}>
                    <ItemIcon name={res.item.icon} className="h-10 w-10 text-lime" />
                  </span>
                )}
              </span>
            </div>
            <div className="overflow-y-auto px-4 pt-[66px] pb-4">
              <section data-testid="result-card" data-pickup={res.pickupId}>
                <div className="flex flex-col items-center text-center">
                  {kb && (
                    <p className="text-[14px] font-extrabold" style={{ color: tint }} data-testid="kkaebi-name">
                      {josa(had >= EVOLVE_AT ? kb.evo : kb.name, "을")} 잡았다!
                    </p>
                  )}
                  <p className="font-head mt-0.5 text-[30px] leading-tight text-white" data-testid="item-name">
                    {res.item.name}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                    <span className="text-[16px]" style={{ color: tint }}>
                      {stars(res.item.rarity)}
                    </span>
                    <span className="chip chip-od h-7 text-[12.5px]">{res.result.material}</span>
                    {rewards && !rewards.open ? <span className="chip chip-od h-7 text-[12.5px]">기록만</span> : <span className="chip chip-lime h-7 text-[13px]">+{res.item.points}P</span>}
                    {bounty && (
                      <span className="chip h-7 border-[1.5px] border-[#f2c14e] text-[12.5px] font-extrabold text-[#f2c14e]" data-testid="bounty-chip">
                        사례금 +{bounty.points}P
                      </span>
                    )}
                    {res.item.newItem && (
                      <span className="chip h-7 border-[1.5px] border-lime text-[12.5px] text-lime" data-testid="new-badge">
                        새 도감{rewards && !rewards.open ? "!" : ` +${res.item.newBonus}P`}
                      </span>
                    )}
                    <span className="chip chip-od font-pix h-7 text-[12px]" data-testid="tag">
                      AI {pct}%
                    </span>
                  </div>
                  {res.bounty ? (
                    <BountyNote b={res.bounty} closed={!!rewards && !rewards.open} />
                  ) : (
                    res.result.brand && (
                      <p className="mt-2 text-[14px] text-on-dark2" data-testid="brand">
                        <b className="text-lime">{displayBrand(res.result.brand)}</b> 확인!
                      </p>
                    )
                  )}
                  {kb && (
                    <p className="mt-2 text-[14px] leading-snug text-on-dark2" data-testid="kkaebi-hint">
                      {had >= EVOLVE_AT ? (
                        "수거함에 넣으면 다시 깨끗해져요"
                      ) : after >= EVOLVE_AT ? (
                        <b className="text-lime">수거함에 넣으면 {josa(kb.evo, "로")} 진화해요!</b>
                      ) : (
                        <>수거함에 넣으면 색이 돌아와요! 진화까지 {EVOLVE_AT - after}번 더</>
                      )}
                    </p>
                  )}
                </div>

                {res.lowConfidence && (
                  <div className="mt-3" data-testid="candidates">
                    <p className="text-[14px] font-bold text-on-dark">음… 이 중에 뭐예요?</p>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {res.candidates.map((c) => (
                        <button
                          key={c.item}
                          onClick={() => choose(c)}
                          className="flex h-[76px] flex-col items-center justify-center gap-1 rounded-[12px] border border-white/20 bg-white/[0.04] text-[12.5px] font-bold text-white"
                          data-testid={`candidate-${c.item}`}
                        >
                          <ItemIcon name={c.icon} className="h-6 w-6 text-lime" />
                          {c.name}
                        </button>
                      ))}
                    </div>
                    {pickErr && (
                      <p className="mt-2 text-[13.5px] font-bold text-coral" role="alert">
                        {pickErr}
                      </p>
                    )}
                  </div>
                )}

                {/* 수거함에 넣고 앱 안에서 QR 찍기(ScanView) — 기본 카메라로 찍으면 다른 브라우저로 열려 줍기 기록이 안 보일 수 있다 */}
                <Link
                  href="/scan"
                  className="mt-4 flex items-center gap-3 rounded-[14px] border-[1.5px] border-coral bg-coral/20 px-3.5 py-3 active:scale-[0.99]"
                  data-testid="pending-bar"
                >
                  <QrCode className="h-6 w-6 flex-none text-coral" />
                  <div className="min-w-0 text-[14px] leading-snug text-white">
                    <b className="text-[16px]" data-testid="pending-title">{rewards && !rewards.open ? "지금 넣으면 기록만 남아요" : "수거함에 넣어야 점수!"}</b>
                    <br />
                    <span className="text-[13px] text-on-dark2">
                      {rewards && !rewards.open
                        ? `점수는 ${hhOf(rewards.next!)}부터 찍은 것만 줘요`
                        : pending > 1
                          ? "다 모아서 넣고, QR은 한 번만"
                          : "수거함에 넣고 그 QR을 찍어요"}
                    </span>
                  </div>
                  <span className="ml-auto flex flex-none items-center gap-1.5 rounded-full bg-coral py-2 pr-2 pl-3.5 text-[14px] font-extrabold whitespace-nowrap text-white" data-testid="scan-cta">
                    QR 찍기
                    <b className="font-num grid h-6 min-w-6 place-items-center rounded-full bg-white px-1.5 text-[14px] text-coral" data-testid="pending-count">
                      {Math.max(1, pending)}
                    </b>
                  </span>
                </Link>
              </section>
              <div className="mt-3 grid grid-cols-[1.5fr_1fr] gap-2">
                <button onClick={again} className="flex h-[52px] items-center justify-center gap-2 rounded-[13px] bg-lime text-[16px] font-extrabold text-ink">
                  <RotateCcw className="h-4 w-4" /> 또 찍기
                </button>
                <Link href="/dex" className="flex h-[52px] items-center justify-center rounded-[13px] border border-white/25 text-[15px] font-bold text-on-dark">
                  도감 보기
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

/** 본가 방 안내: 이 깨비가 찬 호패 — 수거함에 넣어 본가로 돌려보내면 사례금. 호패가 흐리거나(브랜드 확신 낮음) 화면·인쇄물 사진이면 사례금 없음 */
function BountyNote({ b, closed }: { b: Bounty; closed: boolean }) {
  return (
    <div
      className="mt-3 w-full rounded-[14px] border-[1.5px] border-[#f2c14e]/60 bg-[linear-gradient(135deg,#3a2f17,#2a2416)] px-3.5 py-2.5 text-left"
      data-testid="bounty-note"
      data-partner={b.partnerId}
      data-blurry={b.blurry ? "1" : "0"}
      data-copy={b.copy ? "1" : "0"}
    >
      {b.copy ? (
        <>
          <p className="text-[14.5px] font-extrabold text-[#f2c14e]">그림 속 깨비는 본가로 못 가요</p>
          <p className="mt-0.5 text-[12.5px] leading-snug text-on-dark2">AI 눈에는 화면이나 인쇄물 속 그림으로 보였어요. 사례금은 실제로 주운 깨비만 받아요. 잘못 봤다면 미안해요!</p>
        </>
      ) : b.blurry ? (
        <>
          <p className="text-[14.5px] font-extrabold text-[#f2c14e]">호패 글씨가 흐려서 어느 집인지 못 읽었어요</p>
          <p className="mt-0.5 text-[12.5px] leading-snug text-on-dark2">기본 점수는 그대로예요. 다음 깨비는 상표가 보이게 찍어 주세요</p>
        </>
      ) : (
        <>
          <p className="text-[14.5px] font-extrabold text-[#f2c14e]">
            {b.hopae !== b.house ? `${b.hopae} 호패! ${b.house} 집 깨비예요` : `${b.house} 집 깨비예요!`}
          </p>
          <p className="mt-0.5 text-[12.5px] leading-snug text-on-dark2">
            {closed ? "지금은 보상 시간이 아니라 사례금이 없어요" : <>{b.house} 본가가 사례금을 걸었어요. 수거함에 넣으면 <b className="text-[#f2c14e]">+{b.points}P</b></>}
          </p>
        </>
      )}
    </div>
  );
}
