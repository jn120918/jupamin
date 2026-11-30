// 촬영 화면에 쓸 3D 코드와 그림을 지도를 보는 동안 미리 받아 둔다(데이터 절약 모드면 안 함).
let done = false;

export function warmCapture() {
  if (done || typeof window === "undefined") return;
  if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
  done = true;
  const go = () => {
    void import("three").catch(() => {
      done = false;
    });
    for (const f of ["body", "inlay", "talisman"]) {
      const i = new Image();
      i.crossOrigin = "anonymous"; // three 가 부르는 방식과 같게(같은 캐시를 쓰도록)
      i.src = `/gourd/${f}.webp`;
    }
  };
  if ("requestIdleCallback" in window) window.requestIdleCallback(go, { timeout: 4000 });
  else setTimeout(go, 1500);
}
