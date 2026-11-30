"use client";
// 바탕 틀(layout)까지 오류가 났을 때 — 전역 CSS 가 없으므로 모양을 여기서 정한다
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  const btn = { height: 52, width: "100%", borderRadius: 12, border: 0, background: "#d2f54a", color: "#0f1522", fontSize: 17, fontWeight: 800, cursor: "pointer" } as const;
  return (
    <html lang="ko">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", background: "#0f1522", color: "#eef2f6", fontFamily: "system-ui, sans-serif" }}>
        <title>잠깐 멈췄어요 | 줍파민</title>
        <div style={{ width: "min(400px, calc(100vw - 48px))", textAlign: "center" }} role="alert">
          <h1 style={{ fontSize: 28, margin: 0 }}>앗, 화면이 멈췄어요</h1>
          <p style={{ color: "#b4bccb", fontSize: 15, margin: "10px 0 22px" }}>모은 포인트와 쿠폰은 그대로 있어요.</p>
          <button style={btn} onClick={() => retry()}>
            다시 시도
          </button>
        </div>
      </body>
    </html>
  );
}
