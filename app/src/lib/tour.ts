// 심사위원 둘러보기 모드 — /tour 를 한 번 연 브라우저에 그 시각을 적어 두고(localStorage, 새로 연 탭도 같음), 24시간 동안 각 화면에 '둘러보기' 단추를 띄운다(components/TourBack).
// /tour 를 연 적 없는 참가자는 값이 없어 아무것도 바뀌지 않는다. 서버 렌더는 늘 꺼짐으로 그리고, 화면이 붙은 뒤에 읽는다(어긋남 없음).
import { useSyncExternalStore } from "react";

const KEY = "jp_tour";
const TTL = 24 * 3600_000;

export function markTour() {
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* 저장이 막힌 브라우저 */
  }
}

export function tourOn() {
  try {
    const t = Number(localStorage.getItem(KEY));
    return t > 0 && Date.now() - t < TTL;
  } catch {
    return false;
  }
}

function subscribe(cb: () => void) {
  window.addEventListener("storage", cb);
  return () => window.removeEventListener("storage", cb);
}

export function useTourMode() {
  return useSyncExternalStore(subscribe, tourOn, () => false);
}
