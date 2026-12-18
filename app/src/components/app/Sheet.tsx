"use client";
// 아래에서 올라오는 창(반딧불 맵의 크루 리그 · 골목 수배서). 바깥을 누르거나, 위쪽 손잡이를 아래로 끌거나, Esc 로 닫는다.
// footer 를 주면 창 아래에 늘 붙어 있고(내용이 길어도 내리지 않고 누름), 그 위 내용만 스크롤된다.
// 올라오는 연출(sheet-up)은 바깥 상자에, 끄는 동안 따라 내려오는 움직임은 안쪽 상자에 준다(애니메이션이 끝난 뒤에도 transform 을 쥐고 있어서).
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";

const CLOSE_AT = 90; // 이만큼(px) 끌어내리면 닫음

type Props = {
  label: string; // 화면 읽기 프로그램용 이름
  onClose: () => void;
  children: ReactNode;
  test: string;
  className?: string; // 창 바탕(색 · 무늬)
  style?: CSSProperties;
  grip?: string; // 손잡이 색
  footer?: ReactNode; // 창 아래에 늘 붙는 칸(단추)
  footerClass?: string;
};

export default function Sheet({ label, onClose, children, test, className = "bg-ink2", style, grip = "bg-white/25", footer, footerClass = "" }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  const from = useRef<number | null>(null);
  const [dy, setDy] = useState(0);
  const [drag, setDrag] = useState(false);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) close.current(); // ⓘ 말풍선을 닫은 Esc 면 창은 그대로(InfoTip)
    };
    addEventListener("keydown", key);
    return () => {
      removeEventListener("keydown", key);
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  const down = (e: PointerEvent<HTMLDivElement>) => {
    from.current = e.clientY;
    setDrag(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (from.current !== null) setDy(Math.max(0, e.clientY - from.current));
  };
  const up = () => {
    if (from.current === null) return;
    from.current = null;
    setDrag(false);
    if (dy > CLOSE_AT) close.current();
    else setDy(0);
  };
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end" data-testid={test}>
      <button className="sheet-dim absolute inset-0 cursor-default bg-[#05080e]/60" onClick={onClose} tabIndex={-1} aria-label="닫기" />
      <div className="sheet-up relative mx-auto w-full max-w-[560px]">
        <div
          ref={box}
          role="dialog"
          aria-modal="true"
          aria-label={label}
          tabIndex={-1}
          className={`flex max-h-[88dvh] flex-col overflow-hidden rounded-t-[24px] outline-none ${className}`}
          style={{ ...style, transform: dy ? `translateY(${dy}px)` : undefined, transition: drag ? "none" : "transform 0.2s ease-out" }}
        >
          <div
            className="flex h-7 flex-none cursor-grab touch-none items-center justify-center"
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            data-testid={`${test}-grip`}
          >
            <span className={`h-1.5 w-11 rounded-full ${grip}`} />
          </div>
          <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${footer ? "pb-3" : "pb-[max(16px,env(safe-area-inset-bottom))]"}`}>{children}</div>
          {footer && (
            <div className={`relative flex-none px-3 pt-3 pb-[max(14px,env(safe-area-inset-bottom))] ${footerClass}`} data-testid={`${test}-foot`}>
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
