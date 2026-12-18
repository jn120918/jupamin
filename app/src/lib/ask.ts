// AI 브리핑 — 기업 리포트·구청 대시보드에서 '이 화면 숫자'로만 답하는 질문 칸(화면 components/report/AskPanel.tsx, 서버 /api/admin/ask).
// 화면이 이미 보여 주는 집계 숫자(facts)만 AI(Gemini)에 보낸다. 사진·사용자·개인 위치·원본 기록은 보내지 않는다.
// 이 파일은 화면과 서버가 함께 쓴다(추천 질문, 답 모양).

export type AskKind = "gu" | "brand";

export type AskAnswer = {
  headline: string; // 한 줄 결론
  bullets: string[]; // 2~5줄
  draft: string; // 보고서·문단 초안(초안을 물었을 때만, 아니면 빈 글자)
  evidence: { label: string; value: string }[]; // 근거 숫자(화면 숫자 그대로)
  caution: string; // 데이터 한계(없으면 빈 글자)
};

export type AskReply = AskAnswer & { model: string; ms: number; cached?: boolean };

export type AskPreset = { id: string; label: string; q: string; draft?: boolean };

export const ASK_PRESETS: Record<AskKind, AskPreset[]> = {
  gu: [
    {
      id: "report",
      label: "주간 보고서 초안",
      q: "이 기간 결과로 구청 내부 보고서 초안을 써 주세요. 제목 한 줄, 그다음 □ 추진 결과 / □ 문제점 / □ 향후 조치 순서로, 각 항목은 ○와 - 개조식으로 쓰고 문장은 '-함', '-임'으로 끝내 주세요.",
      draft: true,
    },
    { id: "deploy", label: "오늘 밤 기동대 어디로?", q: "오늘 밤 청결기동대를 몇 시에, 어느 골목부터 어떤 순서로 보내면 되나요? 이유도 짧게 알려 주세요." },
    { id: "bins", label: "휴지통·화장실 표지 어디부터?", q: "임시 휴지통과 화장실 안내 표지를 어디부터 두면 좋을까요? 우선순위와 이유를 알려 주세요." },
    { id: "effect", label: "효과가 있었나?", q: "이 기간 줍파민 활동의 효과가 있었나요? 잘된 점과 아직 부족한 점, 효과를 더 확실히 재려면 무엇이 필요한지 알려 주세요." },
  ],
  brand: [
    {
      id: "esg",
      label: "ESG 보고서 문단",
      q: "지속가능경영보고서(ESG)에 넣을 문단 초안을 써 주세요. 3~5문장, '-했다', '-이다'로 끝나는 보고서 문체로, 회수량과 재활용과 청년 참여 숫자를 넣고, 데이터 한계도 한 문장 넣어 주세요.",
      draft: true,
    },
    { id: "where", label: "어디서·언제 버려지나?", q: "우리 제품 포장재가 어느 골목에서, 무슨 요일 몇 시에 가장 많이 회수됐나요?" },
    { id: "quest", label: "다음 달 퀘스트 제안", q: "다음 달에 어느 골목, 무슨 요일, 몇 시에, 어떤 품목으로 퀘스트를 걸면 좋을까요? 이유도 알려 주세요." },
    { id: "exec", label: "임원 보고 3줄", q: "임원에게 보고할 세 줄 요약을 써 주세요. 성과, 의미, 다음에 할 일 순서로요." },
  ],
};

export const ASK_Q_MAX = 150; // 직접 묻는 질문 글자 수
export const ASK_FACTS_MAX = 16_000; // 화면 숫자 JSON 크기(바이트 근사)
