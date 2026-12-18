"use client";
// AI 브리핑 칸 — 기업 리포트·구청 대시보드 공용. 추천 질문 단추 4개 + 직접 질문. 이 화면의 집계 숫자(facts)만 서버(/api/admin/ask)로 보낸다.
// AI 가 답하지 못하면(과부하·횟수 제한·망 끊김) 같은 숫자로 만든 기본 요약(fallback)을 보여 준다 — 무대 시연에서 빈 칸이 나오지 않게.
import { useState } from "react";
import { Check, Copy, Send, Sparkles } from "lucide-react";
import { adminCall as call } from "@/lib/admin-call";
import { ASK_PRESETS, ASK_Q_MAX, type AskAnswer, type AskKind, type AskReply } from "@/lib/ask";

type Shown = { q: string; a: AskAnswer; how: "ai" | "basic"; meta: string };

export default function AskPanel({
  kind,
  code,
  facts,
  fallback,
  hint,
}: {
  kind: AskKind;
  code: string;
  facts: object;
  fallback: (preset: string) => AskAnswer | null; // 기본 요약(추천 질문만)
  hint: string; // 직접 질문 칸 예시
}) {
  const presets = ASK_PRESETS[kind];
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null); // 묻는 중인 질문 id("free" = 직접)
  const [shown, setShown] = useState<Shown | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function ask(preset: string | null) {
    const text = preset ? presets.find((p) => p.id === preset)!.label : q.trim();
    if (!text || busy) return;
    setBusy(preset ?? "free");
    setError(null);
    setCopied(false);
    const r = await call<AskReply>(code, "/api/admin/ask", {
      method: "POST",
      body: JSON.stringify({ kind, preset: preset ?? undefined, q: preset ? undefined : text, facts }),
      signal: AbortSignal.timeout(30_000), // 초안은 15초 안팎 걸림
    });
    setBusy(null);
    if (r.ok) {
      const { model, ms, cached, ...a } = r.data;
      setShown({ q: text, a, how: "ai", meta: cached ? "조금 전 같은 질문의 답" : `${model} · ${(ms / 1000).toFixed(1)}초` });
      return;
    }
    const basic = preset && (r.status === 0 || r.status === 429 || r.status >= 500) ? fallback(preset) : null;
    if (basic) {
      setShown({ q: text, a: basic, how: "basic", meta: r.status === 429 ? "질문이 많아 잠깐 쉬는 중" : "AI 응답 없음" });
      return;
    }
    setError(r.data.message || "답을 받지 못했어요");
  }

  async function copy(a: AskAnswer) {
    const text = a.draft || [a.headline, ...a.bullets.map((b) => `- ${b}`)].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setError("복사하지 못했어요. 글을 길게 눌러 복사해 주세요");
    }
  }

  return (
    <section className={`mt-5 rounded-[20px] bg-ink p-5 text-white sm:p-6 ${shown ? "" : "no-print"}`} data-testid="ask-panel" data-kind={kind} data-state={busy ? "busy" : shown ? shown.how : "idle"}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="flex items-center gap-1.5 text-[18px] font-extrabold text-lime">
          <Sparkles className="h-5 w-5" /> AI 브리핑
        </p>
        <p className="text-[14px] text-on-dark2">
          {kind === "gu" ? "보고서 초안과 출동 계획을 이 대시보드 숫자로 써 드려요." : "ESG 문단과 임원 보고를 이 리포트 숫자로 써 드려요."} 사진·개인 위치는 보내지 않아요.
        </p>
      </div>

      <div className="no-print -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" data-testid="ask-presets">
        {presets.map((p) => (
          <button
            key={p.id}
            onClick={() => ask(p.id)}
            disabled={!!busy}
            className={`h-11 flex-none rounded-full border px-4 text-[15px] font-bold whitespace-nowrap transition disabled:opacity-60 ${
              busy === p.id ? "border-lime bg-lime text-ink" : "border-white/25 text-white hover:border-lime"
            }`}
            data-testid={`ask-preset-${p.id}`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <form
        className="no-print mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          ask(null);
        }}
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={ASK_Q_MAX}
          placeholder={hint}
          aria-label="AI에게 직접 묻기"
          className="h-12 min-w-0 flex-1 rounded-[12px] border border-white/20 bg-ink2 px-4 text-[15.5px] text-white outline-none placeholder:text-on-dark3 focus:border-lime"
          data-testid="ask-input"
        />
        <button
          disabled={!!busy || !q.trim()}
          className="flex h-12 flex-none items-center gap-1.5 rounded-[12px] bg-lime px-4 text-[15.5px] font-extrabold text-ink disabled:opacity-50 sm:px-5"
          aria-label="묻기"
          data-testid="ask-send"
        >
          <Send className="h-4 w-4" /> <span className="hidden sm:inline">묻기</span>
        </button>
      </form>

      {error && (
        <p className="mt-2 text-[13.5px] text-coral" role="alert" data-testid="ask-error">
          {error}
        </p>
      )}

      {busy ? (
        <div className="mt-4 rounded-[14px] bg-white/5 p-5" data-testid="ask-loading">
          <p className="animate-pulse text-[15px] text-on-dark2">숫자를 확인하고 답을 쓰는 중이에요. 10초쯤 걸려요</p>
          <div className="mt-2 h-3 w-2/3 animate-pulse rounded bg-white/10" />
          <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-white/10" />
        </div>
      ) : shown ? (
        <div className="mt-4 rounded-[14px] bg-white/5 p-5" data-testid="ask-answer" data-how={shown.how}>
          <p className="text-[13px] text-on-dark3">
            Q. {shown.q}
            {shown.how === "basic" && (
              <span className="chip chip-od ml-1.5 h-5 px-1.5 text-[11px]" data-testid="ask-basic">
                기본 요약
              </span>
            )}
          </p>
          <p className="font-head mt-1.5 text-[22px] leading-snug sm:text-[25px]" data-testid="ask-headline">
            {shown.a.headline}
          </p>
          {shown.a.bullets.length > 0 && (
            <ul className="mt-3 space-y-2 text-[15.5px] leading-snug text-on-dark" data-testid="ask-bullets">
              {shown.a.bullets.map((b, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-[8px] h-1.5 w-1.5 flex-none rounded-full bg-lime" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          )}
          {shown.a.draft && (
            <pre className="mt-3 max-h-[380px] overflow-auto rounded-[12px] bg-paper p-4 font-sans text-[14.5px] leading-relaxed whitespace-pre-wrap text-text" data-testid="ask-draft">
              {shown.a.draft}
            </pre>
          )}
          {shown.a.evidence.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[13.5px]" data-testid="ask-evidence">
              <span className="font-bold text-on-dark3">근거 숫자</span>
              {shown.a.evidence.map((e, i) => (
                <span key={i} className="rounded-full bg-white/10 px-2.5 py-1">
                  {e.label} <b className="text-lime">{e.value}</b>
                </span>
              ))}
            </div>
          )}
          {shown.a.caution && <p className="mt-2.5 text-[13.5px] text-on-dark3">※ {shown.a.caution}</p>}
          <div className="no-print mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-[12.5px] text-on-dark3">
            <span>{shown.how === "ai" ? "AI가 쓴 글이에요. 숫자는 화면과 맞춰 보고 쓰세요." : "AI가 응답하지 않아, 화면 숫자로 자동 작성한 기본 요약이에요."}</span>
            <span className="text-on-dark3/80">{shown.meta}</span>
            <button onClick={() => copy(shown.a)} className="ml-auto flex h-9 items-center gap-1.5 rounded-[10px] border border-white/20 px-3 text-[13.5px] font-bold text-white" data-testid="ask-copy">
              {copied ? <Check className="h-3.5 w-3.5 text-lime" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "복사했어요" : shown.a.draft ? "초안 복사" : "복사"}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
