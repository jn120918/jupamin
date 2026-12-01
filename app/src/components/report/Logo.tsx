"use client";
// 기업 로고 — 리포트 · 기업·구청 들어가기 공용
import { useSyncExternalStore } from "react";
import type { Logo } from "@/lib/partners";

// 로고 보이기(기본 켬, 이 기기에 저장) — 글자만 보고 싶을 때 운영자 띠에서 끄면 글자 머리로 바뀐다
const LOGO_KEY = "jupamin-report-logos-off";
const logoSubs = new Set<() => void>();
export function useLogosOn() {
  return useSyncExternalStore(
    (cb) => {
      logoSubs.add(cb);
      return () => logoSubs.delete(cb);
    },
    () => localStorage.getItem(LOGO_KEY) !== "1",
    () => true,
  );
}
export function setLogosOn(on: boolean) {
  localStorage.setItem(LOGO_KEY, on ? "0" : "1");
  logoSubs.forEach((f) => f());
}

/** 기업 로고(흰 판 · 흰 글자 로고는 어두운 판) 또는 첫 글자 머리 */
export function LogoMark({ name, logo, size }: { name: string; logo: Logo | null; size: "lg" | "sm" }) {
  const lg = size === "lg";
  if (!logo) {
    return (
      <span
        className={`font-head grid flex-none place-items-center bg-ink text-white ${lg ? "h-12 w-12 rounded-[12px] text-[22px]" : "h-5 w-5 rounded-[5px] text-[11px]"}`}
        aria-hidden
      >
        {[...name][0]}
      </span>
    );
  }
  // 넓은 로고(가로가 세로의 4배 넘음)는 높이를 줄여 크기를 맞춘다
  const wide = logo.w / logo.h > 4;
  const h = lg ? (wide ? 22 : 30) : wide ? 13 : 17;
  return (
    <span
      className={`grid flex-none place-items-center ${logo.dark ? "bg-[#1b2a6b]" : "bg-white"} ${
        lg ? "h-12 min-w-12 rounded-[12px] border border-line px-3" : "h-[22px] rounded-[6px] px-1.5"
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- 작은 로고 파일 그대로(public/partners) */}
      <img src={logo.src} alt={`${name} 로고`} style={{ height: h, width: Math.round((h * logo.w) / logo.h) }} data-testid={lg ? "report-logo" : undefined} />
    </span>
  );
}
