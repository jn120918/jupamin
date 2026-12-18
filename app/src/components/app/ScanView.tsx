"use client";
// 수거함 QR 찍기(앱 안) — 줍기를 찍은 그 브라우저 안에서 수거함 QR 을 읽어 /bin/[id]?t= 로 넘긴다(인증·'뚝딱!' 정화는 BinView).
// 휴대폰 기본 카메라로 찍으면 다른 브라우저(카카오톡 → 크롬 등)로 열려 줍기 기록이 안 보이는 일이 있어서 앱 안에서 읽는다. 기본 카메라도 그대로 된다.
// 읽기: 기기에 QR 읽기 기능이 있으면(BarcodeDetector — 안드로이드 크롬 등) 그것으로, 없으면 jsQR(아이폰 사파리 등 · 이 화면에서만 불러옴).
// 연출: 육각 조준창 + 훑는 빛 → 찾으면 육각이 QR 에 달라붙고 번쩍 '찾았다!' → 정화 화면. 아래엔 수거함을 기다리는 흑백 줍깨비가 통통.
// 입장 QR·다른 QR 은 알려만 주고 계속 찾는다. 어두운 골목은 손전등(되는 기기만). 화면 속 카메라를 못 쓰면 '사진으로 읽기'.
// 행사 중(운영자가 보상 시간을 열었거나 레이드 중)에 기다리는 줍기가 있으면 '체험 수거함에 넣기'(/bin/try) — QR 카드 없이 시연 주소로만 들어온 사람용.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Camera, ChevronRight, Flashlight, FlashlightOff, ImagePlus } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import ItemIcon from "@/components/app/ItemIcon";
import InfoTip from "@/components/InfoTip";
import Kkaebi from "@/components/app/Kkaebi";
import { binPath, readBinQr } from "@/lib/bin-qr";
import { CATALOG_BY_ID } from "@/lib/catalog";
import { KKAEBI } from "@/lib/kkaebi";
import { useMe } from "@/lib/me";
import { usePending } from "@/lib/pending";
import { sfx, unlock, vib } from "@/lib/sfx";

type Pt = { x: number; y: number };
type Found = { text: string; pts: Pt[] };
type Src = HTMLVideoElement | HTMLImageElement;
type Reader = (src: Src, w: number, h: number, still?: boolean) => Promise<Found | null>;
type Detector = { detect(src: Src): Promise<{ rawValue: string; cornerPoints?: Pt[] }[]> };
type DetectorClass = { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> };

const HEX = "polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)";
const SCAN_MS = 140; // 1초에 7번쯤 읽어 봄
const GO_MS = 900; // '찾았다!'를 보여 주고 정화 화면으로
const FRAME_W = "min(68vw, 290px)";

/** QR 읽개 — 기기 기능이 있으면 그것, 없으면 jsQR(이때만 불러옴). 주소에 ?jsqr 를 붙이면 jsQR 로(시험용) */
async function makeReader(): Promise<Reader> {
  const Native = (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
  if (Native && !new URLSearchParams(location.search).has("jsqr")) {
    try {
      const formats = (await Native.getSupportedFormats?.()) ?? ["qr_code"];
      if (formats.includes("qr_code")) {
        const det = new Native({ formats: ["qr_code"] });
        return async (src) => {
          const c = (await det.detect(src))[0];
          return c ? { text: c.rawValue, pts: c.cornerPoints ?? [] } : null;
        };
      }
    } catch {
      /* 기기 기능이 안 되면 jsQR */
    }
  }
  const { default: jsQR } = await import("jsqr");
  const cv = document.createElement("canvas");
  const g = cv.getContext("2d", { willReadFrequently: true })!;
  return async (src, w, h, still) => {
    const k = Math.min(1, (still ? 1400 : 720) / Math.max(w, h));
    cv.width = Math.max(1, Math.round(w * k));
    cv.height = Math.max(1, Math.round(h * k));
    g.drawImage(src, 0, 0, cv.width, cv.height);
    const img = g.getImageData(0, 0, cv.width, cv.height);
    // 옵션은 매번 넘긴다(jsQR 는 넘긴 옵션을 기본값에 덮어써 둔다). 사진은 반전 QR 까지 찾아봄
    const q = jsQR(img.data, cv.width, cv.height, { inversionAttempts: still ? "attemptBoth" : "dontInvert" });
    if (!q) return null;
    const L = q.location;
    return { text: q.data, pts: [L.topLeftCorner, L.topRightCorner, L.bottomRightCorner, L.bottomLeftCorner].map((p) => ({ x: p.x / k, y: p.y / k })) };
  };
}

/** 영상 속 QR 귀퉁이 → 화면 좌표(영상은 object-cover 로 화면을 채움). 육각 안에 QR 이 다 들어가게 크기는 QR 의 1.6배(화면 밖으로는 안 나가게).
 *  tx·ty = '찾았다!' 글자 자리(QR 가운데, 화면 안쪽으로 당김) */
function toScreen(pts: Pt[], v: HTMLVideoElement) {
  const r = v.getBoundingClientRect();
  const fit = (x: number, y: number, s: number) => ({
    x, y, s,
    tx: Math.min(Math.max(x, 150), r.width - 150),
    ty: Math.min(Math.max(y, 120), r.height - 200),
  });
  if (!pts.length || !v.videoWidth) return fit(r.width / 2, r.height * 0.42, 170);
  const k = Math.max(r.width / v.videoWidth, r.height / v.videoHeight);
  const ox = (r.width - v.videoWidth * k) / 2;
  const oy = (r.height - v.videoHeight * k) / 2;
  const xs = pts.map((p) => p.x * k + ox);
  const ys = pts.map((p) => p.y * k + oy);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const s = Math.min(Math.max(120, Math.max(x1 - x0, y1 - y0) * 1.6), r.width * 0.9, r.height * 0.62);
  return fit((x0 + x1) / 2, (y0 + y1) / 2, s);
}

export default function ScanView() {
  const { me } = useMe();
  const { pending } = usePending(me?.userId);
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const reader = useRef<Promise<Reader> | null>(null);
  const alive = useRef(true);
  const done = useRef(false); // 수거함 QR 을 찾음 — 더 읽지 않음
  const warned = useRef({ key: "", at: 0 });
  const onFound = useRef<(f: Found, live: boolean) => void>(() => {});
  const [cam, setCam] = useState<"wait" | "on" | "off">("wait");
  const [torch, setTorch] = useState<boolean | null>(null); // null = 손전등을 못 켜는 기기
  const [lock, setLock] = useState<ReturnType<typeof toScreen> | null>(null);
  const [found, setFound] = useState<string | null>(null); // 찾은 수거함 번호
  const [warn, setWarn] = useState("");
  const [reading, setReading] = useState(false); // 사진에서 읽는 중

  const getReader = () => (reader.current ??= makeReader());

  function say(text: string, key = text) {
    const now = performance.now();
    if (warned.current.key === key && now - warned.current.at < 2600) return; // 같은 QR 을 계속 비추면 2.6초에 한 번만
    warned.current = { key, at: now };
    setWarn(text);
    vib(60);
    setTimeout(() => {
      if (alive.current && warned.current.at === now) setWarn("");
    }, 2400);
  }

  function handle(f: Found, live: boolean) {
    if (done.current) return;
    const q = readBinQr(f.text);
    if (q.kind !== "bin") {
      if (q.kind === "join") say("입장 QR이에요! 수거함에 붙은 QR을 비춰 주세요", "join");
      else say("줍파민 수거함 QR이 아니에요", f.text);
      return;
    }
    done.current = true;
    const v = video.current;
    if (live && v) {
      v.pause(); // 찾은 장면에서 멈춤
      setLock(toScreen(f.pts, v));
    }
    setFound(q.id);
    setWarn("");
    sfx.lock();
    vib([14, 30, 20]);
    // &n=시각: 같은 수거함을 또 찍어도 수거함 화면이 새로 인증하게(BinView 가 주소마다 화면을 새로 만듦)
    const go = () => alive.current && router.replace(`${binPath(q)}&n=${Date.now()}`);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) go();
    else setTimeout(go, GO_MS);
  }
  useEffect(() => {
    onFound.current = handle;
  });

  // 화면 속 카메라(뒤 카메라)를 켜고 QR 을 찾을 때까지 계속 읽는다
  useEffect(() => {
    alive.current = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    void getReader(); // 미리 불러 둠
    const tick = async () => {
      if (!alive.current || done.current) return;
      const v = video.current;
      if (document.visibilityState === "visible" && v && v.readyState >= 2 && v.videoWidth) {
        try {
          const f = await (await getReader())(v, v.videoWidth, v.videoHeight);
          if (f && alive.current) onFound.current(f, true);
        } catch {
          /* 한 장 못 읽으면 다음 장 */
        }
      }
      if (alive.current && !done.current) timer = setTimeout(tick, SCAN_MS);
    };
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setCam("off");
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (!alive.current) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        if (video.current) {
          video.current.srcObject = s;
          await video.current.play().catch(() => {});
        }
        const caps = (s.getVideoTracks()[0]?.getCapabilities?.() ?? {}) as { torch?: boolean };
        if (caps.torch) setTorch(false);
        setCam("on");
        void tick();
      } catch {
        if (alive.current) setCam("off");
      }
    })();
    return () => {
      alive.current = false;
      if (timer) clearTimeout(timer);
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      // Next 가 이 화면을 지우지 않고 숨겨 두었다가(cacheComponents) 다시 보여 준다 — 그때 '찾았음'에 멈춰 있지 않고 처음부터 읽게
      done.current = false;
      setFound(null);
      setLock(null);
    };
  }, []); // 화면이 보일 때마다 켜고, 가려지면 끈다(읽은 뒤 처리는 onFound 로 늘 최신)

  async function toggleTorch() {
    const tr = stream.current?.getVideoTracks()[0];
    if (!tr || torch === null) return;
    try {
      await tr.applyConstraints({ advanced: [{ torch: !torch } as unknown as MediaTrackConstraintSet] });
      setTorch(!torch);
    } catch {
      setTorch(null);
    }
  }

  async function readPhoto(file: File) {
    setReading(true);
    setWarn("");
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((ok, no) => {
        img.onload = () => ok();
        img.onerror = () => no(new Error("사진을 열지 못했어요"));
        img.src = url;
      });
      const f = await (await getReader())(img, img.naturalWidth, img.naturalHeight, true);
      if (f) handle(f, false);
      else say("사진에서 QR을 못 찾았어요. QR이 크게 나오게 다시 찍어 주세요");
    } catch {
      say("사진을 열지 못했어요. 다시 찍어 주세요");
    } finally {
      URL.revokeObjectURL(url);
      if (alive.current) setReading(false);
    }
  }
  function pickPhoto() {
    unlock();
    input.current?.click();
  }

  const n = pending?.count ?? 0;
  const faces = (pending?.items ?? []).slice(0, 5);
  // 체험 수거함(시연용)이 열려 있나 — 기다리는 줍기가 있는 동안 묻고, 화면에 돌아올 때와 1분마다 다시 묻는다(운영자가 행사 시간을 열고 닫으면 따라감)
  const [trial, setTrial] = useState(false);
  const has = n > 0;
  useEffect(() => {
    if (!has) return;
    let on = true;
    const ask = () =>
      fetch("/api/bins/try/verify", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<{ open?: boolean }>) : null))
        .then((d) => {
          if (on && d) setTrial(!!d.open);
        })
        .catch(() => {}); // 못 물으면 마지막 값 그대로
    ask();
    const back = () => {
      if (document.visibilityState === "visible") ask();
    };
    document.addEventListener("visibilitychange", back);
    const t = setInterval(ask, 60_000);
    return () => {
      on = false;
      document.removeEventListener("visibilitychange", back);
      clearInterval(t);
    };
  }, [has]);
  const frame = lock
    ? { left: lock.x, top: lock.y, width: lock.s, height: lock.s * 0.9 }
    : { left: "50%", top: "42%", width: FRAME_W, height: `calc(${FRAME_W} * 0.9)` };

  return (
    <AppShell me={me} overlay>
      <div className="relative h-full overflow-hidden bg-ink" data-testid="scan-page" data-cam={cam} data-found={found ?? ""}>
        <h1 className="sr-only">수거함 QR 찍기</h1>
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_36%,#1c2740_0%,#0f1522_70%)]">
          <video ref={video} playsInline muted className={`absolute inset-0 h-full w-full object-cover ${cam === "on" ? "" : "invisible"}`} />
          {/* 육각 밖은 어둡게 · 위아래 글자가 잘 보이게 */}
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,transparent_30%,rgba(15,21,34,0.74)_68%)]" />
          <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-ink/85 to-transparent" />
          <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[34%] bg-gradient-to-t from-ink via-ink/60 to-transparent" />
        </div>

        {/* 육각 조준창 — 찾으면 QR 에 달라붙음 */}
        {cam !== "off" && (
          <div
            aria-hidden
            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 transition-[left,top,width,height] duration-300 ease-[cubic-bezier(0.2,0.9,0.25,1.15)]"
            style={frame}
            data-testid="scan-frame"
            data-lock={lock ? "1" : "0"}
          >
            {!found && cam === "on" && (
              <div className="absolute inset-0 overflow-hidden" style={{ clipPath: HEX }}>
                <span className="scan-beam absolute inset-x-0 block h-[30%] border-b-2 border-lime bg-gradient-to-b from-lime/0 via-lime/10 to-lime/35" />
              </div>
            )}
            {found && <span className="cap-cell absolute inset-0 bg-lime/25" style={{ clipPath: HEX }} />}
            <svg viewBox="0 0 100 90" preserveAspectRatio="none" className={`absolute inset-0 h-full w-full overflow-visible ${found ? "cap-cell" : cam === "on" ? "scan-breathe" : ""}`}>
              <polygon
                points="25,1.5 75,1.5 98.5,45 75,88.5 25,88.5 1.5,45"
                fill="none"
                stroke={found ? "#D2F54A" : "rgba(210,245,74,0.95)"}
                strokeWidth={found ? 5 : 3}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                style={{ filter: "drop-shadow(0 0 8px rgba(210,245,74,0.75))" }}
              />
            </svg>
            {cam === "wait" && <p className="absolute inset-0 grid place-items-center text-[14px] font-bold text-on-dark2">카메라 켜는 중…</p>}
          </div>
        )}

        {/* 위 안내 · 손전등 */}
        {cam !== "off" && !found && (
          <p className="absolute top-[58px] left-1/2 z-20 -translate-x-1/2 rounded-full bg-ink/75 px-3.5 py-1.5 text-[13px] font-bold whitespace-nowrap text-on-dark max-[359px]:left-4 max-[359px]:translate-x-0">
            수거함에 붙은 <b className="text-lime">QR</b>을 육각 안에 비춰요
          </p>
        )}
        {torch !== null && !found && (
          <button
            onClick={toggleTorch}
            aria-label={torch ? "손전등 끄기" : "손전등 켜기"}
            aria-pressed={torch}
            className={`absolute top-[54px] right-4 z-20 grid h-10 w-10 place-items-center rounded-full border ${torch ? "border-lime bg-lime text-ink" : "border-white/20 bg-ink/55 text-on-dark"}`}
            data-testid="scan-torch"
          >
            {torch ? <Flashlight className="h-4 w-4" /> : <FlashlightOff className="h-4 w-4" />}
          </button>
        )}

        {/* 찾았다! */}
        {found && (
          <div className="pointer-events-none absolute inset-0 z-20" role="status" data-testid="scan-found">
            <span className="cap-flash absolute inset-0" style={{ background: "color-mix(in srgb, #D2F54A 35%, white)" }} />
            {/* QR 한가운데에 어두운 받침 + 글자 */}
            <div
              className="absolute h-[136px] w-[300px] -translate-x-1/2 -translate-y-1/2 bg-[radial-gradient(ellipse_at_center,rgba(9,13,22,0.9)_38%,transparent_72%)]"
              style={{ left: lock ? lock.tx : "50%", top: lock ? lock.ty : "42%" }}
            >
              <span className="cap-word cap-lime font-head absolute top-[10px] left-1/2 text-[50px] leading-none whitespace-nowrap">찾았다!</span>
              <span className="feed-in absolute bottom-[18px] left-1/2 -translate-x-1/2 rounded-full bg-lime px-3.5 py-1.5 text-[14px] font-extrabold whitespace-nowrap text-ink">
                수거함 {found} · 정화하러 가요
              </span>
            </div>
          </div>
        )}

        {/* 잘못된 QR · 못 읽음 */}
        {warn && !found && (
          <p
            key={warn}
            className="feed-in absolute top-[66%] left-1/2 z-20 w-max max-w-[calc(100%_-_32px)] -translate-x-1/2 rounded-full border border-coral bg-ink/90 px-4 py-2 text-center text-[14px] font-extrabold text-white"
            role="alert"
            data-testid="scan-warn"
          >
            {warn}
          </p>
        )}

        {/* 화면 속 카메라를 못 쓸 때: 사진으로 읽기 */}
        {cam === "off" && !found && (
          <div className="absolute inset-x-5 top-[20%] z-20 mx-auto max-w-[360px] rounded-[22px] border border-white/15 bg-ink2/90 p-5 text-center" data-testid="scan-nocam">
            <Camera className="mx-auto h-8 w-8 text-lime" />
            <p className="font-head mt-2 text-[22px] text-white">카메라를 켤 수 없어요</p>
            <p className="mt-1 text-[14px] leading-snug text-on-dark2">수거함 QR을 사진으로 찍으면 읽어 드릴게요</p>
            <button
              onClick={pickPhoto}
              disabled={reading}
              className="mt-4 flex h-[52px] w-full items-center justify-center gap-2 rounded-[13px] bg-lime text-[16px] font-extrabold text-ink disabled:opacity-60"
              data-testid="scan-photo"
            >
              <ImagePlus className="h-5 w-5" /> {reading ? "읽는 중…" : "사진으로 QR 읽기"}
            </button>
            <p className="mt-3 text-[12.5px] text-on-dark3">휴대폰 기본 카메라로 QR을 찍어도 돼요</p>
          </div>
        )}

        {/* 수거함을 기다리는 줍깨비 */}
        <div
          className="absolute inset-x-3 bottom-3 z-20 mx-auto max-w-[520px] rounded-[18px] border border-white/12 bg-ink2/85 px-3.5 py-3 backdrop-blur"
          data-testid="scan-pending"
          data-count={pending ? n : ""}
        >
          <div className="flex items-center gap-3">
            {n > 0 && (
              <div className="flex flex-none items-end -space-x-2.5">
                {faces.map((it, i) =>
                  KKAEBI[it] ? (
                    <span key={i} className="scan-hop block" style={{ animationDelay: `${i * 0.14}s` }}>
                      <Kkaebi id={it} look="lost" className="h-11 w-11 drop-shadow-[0_4px_6px_rgba(4,7,14,0.6)]" />
                    </span>
                  ) : (
                    <span key={i} className="scan-hop grid h-10 w-10 place-items-center bg-ink3" style={{ clipPath: HEX, animationDelay: `${i * 0.14}s` }}>
                      <ItemIcon name={(CATALOG_BY_ID[it] ?? CATALOG_BY_ID.other).icon} className="h-5 w-5 text-on-dark2" />
                    </span>
                  ),
                )}
                {n > faces.length && <span className="font-num ml-3.5 self-center text-[15px] font-extrabold text-on-dark2">+{n - faces.length}</span>}
              </div>
            )}
            <div className="min-w-0 leading-tight">
              <b className="block text-[15px] font-extrabold text-white">
                {!pending ? "기다리는 줍깨비 확인 중…" : n > 0 ? `줍깨비 ${n}마리가 수거함을 기다려요` : "아직 찍은 줍기가 없어요"}
              </b>
              <span className="mt-0.5 block text-[12.5px] text-on-dark2">
                {pending && n === 0 ? (
                  <Link href="/capture" className="-my-3 inline-flex h-11 items-center font-bold text-lime underline underline-offset-2">
                    줍기 촬영부터 <ChevronRight className="h-4 w-4" aria-hidden />
                  </Link>
                ) : (
                  "수거함에 넣고 QR 한 번이면 모두 정화돼요"
                )}
              </span>
            </div>
          </div>
          {cam === "on" && !found && (
            <button onClick={pickPhoto} disabled={reading} className="mt-2.5 flex w-full items-center justify-center gap-1.5 border-t border-white/10 pt-2.5 text-[13px] font-bold text-on-dark2" data-testid="scan-photo-small">
              <ImagePlus className="h-4 w-4" /> {reading ? "읽는 중…" : "안 읽히면 사진으로 찍어 읽기"}
            </button>
          )}
          {trial && n > 0 && !found && (
            <div className="mt-2.5 flex items-center gap-1.5">
              <button
                onClick={() => {
                  done.current = true; // 더 읽지 않음
                  router.push(`/bin/try?t=${Date.now()}`);
                }}
                className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-[11px] border-[1.5px] border-lime text-[14px] font-extrabold text-lime"
                data-testid="scan-trial"
              >
                QR 카드가 없나요? 체험 수거함에 넣기
              </button>
              <InfoTip label="체험 수거함 안내" title="시연용 체험 수거함이에요" className="mx-1.5 text-lime/80" size={18} test="scan-trial-info">
                심사위원처럼 시연 주소로만 들어와 골목 수거함의 QR 카드를 찍을 수 없는 분도 줍기부터 수거함에 넣어 골목 칸이 켜지는 것까지 해 볼 수 있게 둔
                시연용 단추예요. 운영자가 행사 시간을 열어 둔 동안만 보여요.
                <span className="mt-1.5 block">
                  넣은 줍깨비는 건대 골목 수거함 4곳 중 덜 치운 곳으로 들어가요. 실제 골목에서는 수거함에 붙은 QR을 찍어야 인증돼요.
                </span>
              </InfoTip>
            </div>
          )}
        </div>

        <input
          ref={input}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          data-testid="scan-input"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void readPhoto(f);
            e.target.value = "";
          }}
        />
      </div>
    </AppShell>
  );
}
