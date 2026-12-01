// 효과음(public/sfx 의 짧은 소리 — 아직 못 불러왔으면 그때그때 합성음) · 진동(안드로이드). 끄고 켜기는 이 기기에 저장.
// 브라우저 정책상 첫 소리는 사용자가 누른 순간 unlock() 해야 난다.
import { useSyncExternalStore } from "react";

const KEY = "jupamin-sfx-off";
let ac: AudioContext | null = null;
const subs = new Set<() => void>();

export const sfxOff = () => typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "1";
export function setSfxOff(off: boolean) {
  localStorage.setItem(KEY, off ? "1" : "0");
  subs.forEach((f) => f());
}
/** 소리 꺼짐 여부(화면 표시용) */
export function useSfxOff() {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    sfxOff,
    () => false,
  );
}

/** 화면마다 쓰는 소리만 받는다: 촬영 · 수거함 인증 · 전광판 · 쿠폰(손님·가게) */
const SETS = {
  capture: ["grab", "lock", "throw", "land", "suck", "wobble", "seal", "reveal", "escape", "fail"],
  bin: ["bonk", "purify", "evolve"],
  stage: ["feed", "clear", "evolve", "finale"],
  coin: ["coin"],
} as const;
type Name = (typeof SETS)[keyof typeof SETS][number];

// 오디오 장치를 여는 일은 화면을 0.05~0.4초(느리면 몇 초) 멈춘다 — 화면이 뜰 때 미리 열지 말고 누른 순간에만 부른다
export function unlock(set: keyof typeof SETS = "capture") {
  try {
    if (!ac) {
      ac = new AudioContext();
      ac.onstatechange = () => subs.forEach((f) => f());
    }
    if (ac.state !== "running") void ac.resume(); // 아이폰은 전화·음악에 끊기면 "interrupted"
    load(SETS[set]);
  } catch {
    ac = null;
  }
}
/** 지금 소리를 낼 수 있나 — 누르지 않았는데 저절로 나는 소리는 이때만(막힌 동안 예약한 소리가 나중에 한꺼번에 나지 않게) */
export const audioOn = () => ac?.state === "running" && !sfxOff();
export function useAudioOn() {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    audioOn,
    () => false,
  );
}

const bufs: Partial<Record<Name, AudioBuffer>> = {};
const asked = new Set<Name>();
function load(names: readonly Name[]) {
  if (!ac) return;
  for (const n of names) {
    if (asked.has(n)) continue;
    asked.add(n);
    fetch(`/sfx/${n}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
      .then((b) => ac!.decodeAudioData(b))
      .then((b) => (bufs[n] = b))
      .catch(() => {}); // 없으면 합성음
  }
}
/** 소리 파일 재생 — 아직 없으면 false(합성음으로) */
function play(n: Name, vol = 0.5, at = 0, rate = 1): boolean {
  if (!ac || sfxOff()) return true;
  const b = bufs[n];
  if (!b) return false;
  const s = ac.createBufferSource();
  const g = ac.createGain();
  s.buffer = b;
  s.playbackRate.value = rate;
  g.gain.value = vol;
  s.connect(g).connect(ac.destination);
  s.start(ac.currentTime + at);
  return true;
}

/** 막 누른 첫 소리 — 파일이 아직이면 잠깐(0.4초) 기다렸다가, 그래도 없으면 합성음 */
function playSoon(n: Name, vol: number, fallback: () => void) {
  const t0 = performance.now();
  const go = () => {
    if (play(n, vol)) return;
    if (performance.now() - t0 > 400) fallback();
    else setTimeout(go, 25);
  };
  go();
}
/** 파일만 미리 받아 둠(장치는 열지 않음) — 누르는 순간 바로 나게 */
export function prefetchSfx(set: keyof typeof SETS) {
  for (const n of SETS[set]) if (!asked.has(n)) void fetch(`/sfx/${n}.mp3`).catch(() => {});
}

function tone(f0: number, f1: number, dur: number, type: OscillatorType = "square", vol = 0.06, at = 0) {
  if (!ac || sfxOff()) return;
  const t = ac.currentTime + at;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  /** 톡(호리병을 듦) */
  grab: () => void play("grab", 0.35),
  /** 똑(육각이 '완벽' 자리) */
  tick: () => tone(1500, 1500, 0.035, "sine", 0.05),
  /** 찰칵(포착) */
  lock: () => play("lock", 0.5) || tone(1200, 1800, 0.08, "sine", 0.06),
  /** 휘익(던지기) */
  whoosh: () => play("throw", 0.4) || tone(220, 880, 0.28, "triangle", 0.08),
  /** 쿵(호리병 착지) */
  thud: () => {
    if (play("land", 0.65)) return;
    tone(180, 55, 0.14, "square", 0.08);
    tone(120, 60, 0.08, "triangle", 0.06, 0.2);
  },
  /** 쏴아—뽁(빨아들임) */
  suck: () => play("suck", 0.45) || tone(900, 260, 0.1, "square", 0.06),
  /** 덜컹(들썩) — 거듭될수록 살짝 높게 */
  wobble: (n = 1) => {
    if (play("wobble", 0.5, 0, 0.94 + Math.min(n, 4) * 0.06)) return;
    tone(330, 300, 0.07, "square", 0.05);
    tone(250, 230, 0.07, "square", 0.05, 0.12);
  },
  /** 철썩(부적) + 종 · 가야금 */
  caught: () => {
    if (play("seal", 0.6, 0.1)) return void play("reveal", 0.5, 0.75);
    tone(150, 70, 0.12, "square", 0.09);
    [523, 659, 784, 1047].forEach((f, i) => tone(f, f, i === 3 ? 0.34 : 0.11, "square", 0.06, 0.16 + i * 0.11));
  },
  /** 펑(탈출) */
  escape: () => play("escape", 0.6) || tone(760, 150, 0.36, "sawtooth", 0.05),
  /** 뚝딱(도깨비 대장) */
  bonk: () => playSoon("bonk", 0.7, () => [0, 0.14].forEach((at) => tone(820, 560, 0.07, "triangle", 0.09, at))),
  /** 흑백 줍깨비가 제 색으로 — 여러 마리면 조금씩 높게 */
  purify: (i = 0) => play("purify", 0.4, 0, 1 + Math.min(i, 4) * 0.09) || [659, 988].forEach((f, k) => tone(f, f, 0.16, "sine", 0.06, k * 0.09)),
  /** 진화 */
  evolve: () => play("evolve", 0.55) || [523, 784, 1047, 1568].forEach((f, k) => tone(f, f, 0.14, "sine", 0.07, k * 0.1)),
  /** 전광판 새 소식 */
  feed: () => play("feed", 0.45) || tone(700, 620, 0.08, "sine", 0.06),
  /** 전광판 '정화 완료!' 북·징 */
  clear: () => play("clear", 0.8) || [110, 220, 440].forEach((f, k) => tone(f, f * 0.8, 0.5, "triangle", 0.1, k * 0.06)),
  /** 시상대 */
  finale: () => play("finale", 0.8) || [392, 523, 659, 784].forEach((f, k) => tone(f, f, 0.3, "triangle", 0.09, k * 0.18)),
  /** 쿠폰을 받음 · 썼음 */
  coin: () => playSoon("coin", 0.55, () => [988, 1319].forEach((f, k) => tone(f, f, 0.12, "sine", 0.07, k * 0.09))),
  /** 실패 */
  fail: () => play("fail", 0.5) || [392, 311].forEach((f, i) => tone(f, f * 0.95, 0.16, "square", 0.05, i * 0.18)),
};

export function vib(p: number | number[]) {
  if (sfxOff()) return;
  try {
    navigator.vibrate?.(p);
  } catch {
    /* 진동을 못 쓰는 기기 */
  }
}
