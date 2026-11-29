// 8비트 효과음(Web Audio 로 그때그때 합성 — 소리 파일 없음) · 진동(안드로이드). 끄고 켜기는 이 기기에 저장.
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

export function unlock() {
  try {
    ac ??= new AudioContext();
    if (ac.state === "suspended") void ac.resume();
  } catch {
    ac = null;
  }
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
  /** 휘익(던지기) */
  whoosh: () => tone(220, 880, 0.28, "triangle", 0.08),
  /** 쿵(호리병 착지) */
  thud: () => {
    tone(180, 55, 0.14, "square", 0.08);
    tone(120, 60, 0.08, "triangle", 0.06, 0.2);
  },
  /** 뽁(코르크 열림·빨아들임) */
  pop: () => tone(900, 260, 0.1, "square", 0.06),
  /** 덜컹(들썩) */
  wobble: () => {
    tone(330, 300, 0.07, "square", 0.05);
    tone(250, 230, 0.07, "square", 0.05, 0.12);
  },
  /** 철썩(부적) + 팡파르 */
  caught: () => {
    tone(150, 70, 0.12, "square", 0.09);
    [523, 659, 784, 1047].forEach((f, i) => tone(f, f, i === 3 ? 0.34 : 0.11, "square", 0.06, 0.16 + i * 0.11));
  },
  /** 펑(탈출) */
  escape: () => tone(760, 150, 0.36, "sawtooth", 0.05),
  /** 실패 */
  fail: () => [392, 311].forEach((f, i) => tone(f, f * 0.95, 0.16, "square", 0.05, i * 0.18)),
};

export function vib(p: number | number[]) {
  if (sfxOff()) return;
  try {
    navigator.vibrate?.(p);
  } catch {
    /* 진동을 못 쓰는 기기 */
  }
}
