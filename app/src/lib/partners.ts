// 클린 파트너 — 브랜드 리포트를 받는 기업. 브랜드는 국내 제조·수입·유통사로 묶는다(생산자책임재활용 의무가 붙는 주체와 같은 기준 — 서울형 생산자 참여제 P1 분담 단위).
// 실증 후보(기획안 8-2 · 덱 22장) + 해커톤 본선 장소(KT&G 상상플래닛) + 추가 제안. 기업 활동은 공개 보도·보도자료로 확인한 것만, 날짜·출처와 함께.
// 협업 의사는 확인 전 — 리포트 바닥글에 '시연용 · 제휴 관계 아님'. 리서치 정리·로고 출처: docs/10_클린파트너_리서치.md
import { brandKey, canonBrand } from "./brands";

export type PartnerTag = "poc" | "venue" | "wish"; // 기획안 실증 후보 · 본선 장소 · 추가 제안(운영자 띠에만 보임)
export type Logo = { src: string; w: number; h: number; dark?: boolean }; // dark = 흰 글자 로고라 어두운 바탕에
export type Fact = { kind: "활동" | "제도" | "본선"; t: string; when: string; src: string; url: string };
export type Partner = {
  id: string;
  name: string;
  sub?: string; // 묶음 설명(운영사·제조사)
  sector: string;
  tags?: PartnerTag[];
  logo?: Logo;
  brands: string[]; // brands.ts 대표 이름
  facts?: Fact[];
  link?: string; // 줍파민 데이터가 그 활동에 더하는 것
  quest?: string; // 함께 해 볼 실증(기획안 8-2)
};

// 2026.1 시행 — 음료 기업 공통 '왜 지금'
const PET_RULE: Fact = {
  kind: "제도",
  t: "연 5,000톤 넘게 페트병을 쓰는 먹는샘물·음료 제조사는 재생원료 10% 사용 의무, 2030년까지 30%로",
  when: "2026.1",
  src: "전자신문",
  url: "https://m.etnews.com/20260803000291",
};
const HANGANG_REUSE: Fact = {
  kind: "활동",
  t: "한강공원 다회용기 배달 — 여의도·뚝섬에서 앱의 '다회용기'를 고르고 공원 반납함에 반납, 주문마다 탄소중립포인트 500원",
  when: "2026.6",
  src: "서울시 기후환경본부",
  url: "https://news.seoul.go.kr/env/archives/569486",
};
const WONDERPL = "https://www.coca-cola.com/kr/ko/sustainability/ONETHEPL/onethepl-campaign6";

export const PARTNERS: Partner[] = [
  {
    id: "ktng",
    name: "KT&G",
    sector: "담배",
    tags: ["venue", "poc"],
    logo: { src: "/partners/ktng.svg", w: 553, h: 217 },
    brands: ["에쎄", "레종", "디스", "보헴", "더원", "릴"],
    facts: [
      { kind: "본선", t: "2026 서울 야간경제 해커톤 본선이 열리는 곳, KT&G 상상플래닛(성수)", when: "2026.12", src: "서울시 미디어허브", url: "https://mediahub.seoul.go.kr/archives/2020094" },
      { kind: "활동", t: "성동구와 '제로웨이스트 거리' 협약 — 성수동 연무장길 빗물받이에 쓰레기 유입을 막는 격자 필터 시범 설치", when: "2025.10", src: "KT&G 보도자료", url: "https://www.ktng.com/media/news/press-release/detail/301472" },
      { kind: "활동", t: "해양환경공단·굿웨이브와 해양 보호 협약 — 해변을 맡아 돌보는 '반려해변' 9곳 지정 계획", when: "2026.7", src: "KT&G 보도자료", url: "https://en.ktng.com/media/news/press-release/detail/309405" },
    ],
    link: "전국에서 하루 1,200만 개 넘게 버려지는 꽁초 — 꽁초가 회수되는 골목과 시간을 매일 밤 쌓아, 다음 수거함·필터 자리를 데이터로 골라요",
    quest: "성수·건대 꽁초 퀘스트, 흡연 핫스팟 데이터 제공",
  },
  {
    id: "coca-cola",
    name: "한국코카콜라",
    sub: "코카콜라음료 제조·유통 브랜드 포함",
    sector: "음료",
    tags: ["poc"],
    logo: { src: "/partners/coca-cola.svg", w: 615, h: 193 },
    brands: ["코카콜라", "스프라이트", "환타", "파워에이드", "토레타", "조지아", "미닛메이드", "닥터페퍼", "씨그램", "몬스터"],
    facts: [
      { kind: "활동", t: "원더플 캠페인 — 2020년부터 누적 15만 5천 명 참여, 플라스틱 91톤 수거", when: "2025.7", src: "한국코카콜라", url: WONDERPL },
      { kind: "활동", t: "시즌6 캠퍼스 챌린지 — 전국 30개 대학, WWF·GS리테일 등 8개 기업·기관과 함께", when: "2025.7", src: "한국코카콜라", url: WONDERPL },
      PET_RULE,
    ],
    link: "원더플이 집과 캠퍼스에서 모은다면, 줍파민은 밤거리에 버려진 캔·페트를 40m 구역 단위로 찾아 수거함까지 — 회수량이 그대로 재생원료를 모을 거점의 근거",
    quest: "캔·페트 도감 퀘스트를 원더플 시즌과 함께, 건국대·세종대 캠퍼스 챌린지를 밤 시즌으로",
  },
  {
    id: "ob",
    name: "오비맥주",
    sector: "주류",
    tags: ["poc"],
    logo: { src: "/partners/ob.svg", w: 160, h: 38 },
    brands: ["카스", "한맥", "OB라거", "필굿", "스텔라 아르투아", "호가든", "코로나", "버드와이저", "미켈롭 울트라", "구스아일랜드", "레페", "하얼빈", "카프리", "산토리"],
    facts: [
      { kind: "활동", t: "캔크러시 챌린지 — 노벨리스·한국포장재재활용사업공제조합과 '다 마신 캔은 밟아서 분리배출'", when: "2025.4", src: "더나은미래", url: "https://futurechosun.com/archives/120946" },
      { kind: "활동", t: "국내 알루미늄 캔 재활용률은 80%지만 다시 캔이 되는 비율은 30% 미만(노벨리스)", when: "2025.4", src: "더나은미래", url: "https://futurechosun.com/archives/120946" },
    ],
    link: "줍파민은 수거함까지 들어간 캔만 회수로 세요 — 거리에 버려진 카스 캔이 어느 골목, 몇 시에, 얼마나 다시 모이는지",
    quest: "건대맛의거리 리턴 퀘스트 — 카스·한맥 캔 2배, 보상은 그 골목 가게 쿠폰",
  },
  {
    id: "hitejinro",
    name: "하이트진로",
    sector: "주류",
    tags: ["poc"],
    logo: { src: "/partners/hitejinro.png", w: 93, h: 25 },
    brands: ["참이슬", "진로", "일품진로", "에이슬", "이슬톡톡", "테라", "켈리", "하이트", "필라이트", "진로토닉워터"],
    facts: [
      { kind: "활동", t: "2020년 제주 표선해변을 시작으로 2023년부터 닭머르해안에서 분기마다 해안 정화", when: "2026.9", src: "토요경제", url: "https://sateconomy.co.kr/news/view/1065593473481729" },
      { kind: "활동", t: "2026 지속가능경영보고서 — 온실가스 2020년 이후 5년 연속 감소, 25.9% 감축", when: "2026.7", src: "한국세정신문", url: "https://www.taxtimes.co.kr/news/article.html?no=275944" },
    ],
    link: "바다에 닿기 전, 밤 술집 골목에서 먼저 — 참이슬·테라 병과 캔이 어느 골목, 몇 시에 버려지는지. 회수 실적은 다음 보고서의 자원순환 지표로",
    quest: "건대맛의거리 리턴 퀘스트(소주·맥주병), 보상은 그 골목 가게 쿠폰",
  },
  {
    id: "lotte-chilsung",
    name: "롯데칠성음료",
    sub: "음료·주류",
    sector: "음료·주류",
    tags: ["poc"],
    logo: { src: "/partners/lotte-chilsung.svg", w: 3072, h: 505 },
    brands: [
      "칠성사이다", "펩시", "마운틴듀", "게토레이", "핫식스", "레쓰비", "칸타타", "트레비", "아이시스", "밀키스", "델몬트", "2%",
      "처음처럼", "새로", "청하", "순하리", "클라우드", "크러시",
    ],
    facts: [
      { kind: "활동", t: "칠성사이다 500ml에 재생 PET 100% — 한 해 플라스틱 약 2,200톤 감축 예상", when: "2026.2", src: "이투데이", url: "https://www.etoday.co.kr/news/view/2556068" },
      { kind: "활동", t: "2025년 플라스틱 약 3,000톤 감축, 2026년 재생원료 6,000톤 이상 · 도입률 15% 목표", when: "2026.7", src: "뉴시스", url: "https://mobile.newsis.com/view/NISX20260723_0003720146" },
      PET_RULE,
    ],
    link: "재생원료를 더 쓰려면 깨끗한 페트·캔이 더 모여야 해요 — 칠성사이다·펩시 페트가 버려지는 골목과 시간이 회수 거점 후보",
    quest: "건대맛의거리 리턴 퀘스트 — 처음처럼·새로 병, 칠성사이다 페트 2배",
  },
  {
    id: "pmk",
    name: "한국필립모리스",
    sector: "담배",
    tags: ["poc"],
    logo: { src: "/partners/pmk.svg", w: 667, h: 187 },
    brands: ["말보로", "팔리아멘트", "아이코스", "테리아"],
    facts: [
      { kind: "활동", t: "환경재단과 '쓰담서울 시즌6' — 성수동 일대 563명(임직원 95명) 참여, 이틀간 340kg 넘게 수거", when: "2026.10", src: "인사이트", url: "https://www.insight.co.kr/news/580174" },
      { kind: "활동", t: "2021년부터 해마다 서울 도심 정화 '쓰담서울'", when: "2021~", src: "인사이트", url: "https://www.insight.co.kr/news/580174" },
    ],
    link: "이틀 행사를 매일 밤 기록으로 — 꽁초가 버려지는 골목·시간이 쌓이면 다음 쓰담서울 지역을 데이터로 고를 수 있어요",
    quest: "성수·건대 꽁초 퀘스트(쓰담서울과 같은 성수), 흡연 핫스팟 데이터",
  },
  {
    id: "baemin",
    name: "배달의민족",
    sub: "우아한형제들",
    sector: "배달",
    tags: ["poc"],
    logo: { src: "/partners/baemin.png", w: 949, h: 216 },
    brands: ["배달의민족"],
    facts: [HANGANG_REUSE],
    link: "배달 용기가 버려지는 골목과 시간을 알면 다회용기 반납함 자리가 보여요 — 뚝섬 한강공원 배달존부터",
    quest: "뚝섬 배달존 용기 반납 퀘스트",
  },
  {
    id: "coupang-eats",
    name: "쿠팡이츠",
    sector: "배달",
    tags: ["poc"],
    logo: { src: "/partners/coupang-eats.svg", w: 943, h: 163 },
    brands: ["쿠팡이츠"],
    facts: [HANGANG_REUSE],
    link: "배달 용기가 버려지는 골목과 시간을 알면 다회용기 반납함 자리가 보여요 — 뚝섬 한강공원 배달존부터",
    quest: "뚝섬 배달존 용기 반납 퀘스트",
  },
  {
    id: "gs25",
    name: "GS리테일",
    sub: "GS25",
    sector: "편의점",
    tags: ["poc"],
    logo: { src: "/partners/gs25.svg", w: 600, h: 207 },
    brands: ["GS25", "유어스", "카페25"],
    facts: [
      { kind: "활동", t: "한국코카콜라 원더플 캠페인(시즌6)에 함께하는 기업", when: "2025.7", src: "한국코카콜라", url: WONDERPL },
      { kind: "활동", t: "자원순환의 날 해양 보전 '바다숨 프로젝트' — 점포 18,000여 곳(GS25·GS더프레시)", when: "2026.8", src: "헤럴드경제", url: "https://mbiz.heraldcorp.com/article/10854905" },
    ],
    link: "건대맛의거리 골목 편의점 15곳 — 편의점 앞에서 컵·봉투·캔이 언제 쌓이는지",
    quest: "편의점 앞 클린 퀘스트, 포인트를 GS25 쿠폰으로",
  },
  {
    id: "cu",
    name: "BGF리테일",
    sub: "CU",
    sector: "편의점",
    tags: ["poc"],
    logo: { src: "/partners/cu.svg", w: 368, h: 249 },
    brands: ["CU", "헤이루"],
    facts: [
      { kind: "활동", t: "산림청·블랙야크 알파인 클럽과 '라면 국물 제로' — 전국 10개 등산로 근처 점포에 응고제 4,000여 개", when: "2026.5", src: "디지털데일리", url: "https://m.ddaily.co.kr/page/view/2026052109522083532" },
    ],
    link: "산 다음은 밤거리 — 편의점 앞의 컵얼음·봉투·캔이 언제 쌓이는지",
    quest: "편의점 앞 클린 퀘스트, 포인트를 CU 쿠폰으로",
  },
  {
    id: "bat",
    name: "BAT로스만스",
    sector: "담배",
    tags: ["wish"],
    logo: { src: "/partners/bat.png", w: 2387, h: 1017 },
    brands: ["던힐", "켄트", "보그", "글로", "럭키스트라이크"],
    facts: [
      { kind: "활동", t: "'꽃BAT' — 꽁초가 쌓이던 골목을 화단으로. 2023년 중구에서 시작해 서울 8개 자치구 50여 곳, 700여 명 참여", when: "2026.6", src: "MTN", url: "https://news.mtn.co.kr/news-detail/2026063013361917065" },
    ],
    link: "꽁초 회수가 몰린 골목이 곧 다음 꽃BAT 화단 후보",
    quest: "꽁초 골목 퀘스트 → 정화된 골목에 꽃BAT 화단",
  },
  {
    id: "donga-otsuka",
    name: "동아오츠카",
    sector: "음료",
    tags: ["wish"],
    logo: { src: "/partners/donga-otsuka.png", w: 149, h: 29, dark: true },
    brands: ["포카리스웨트", "데미소다", "오로나민C", "나랑드사이다", "오란씨"],
    facts: [
      { kind: "활동", t: "'2050 화석유래 플라스틱 제로' 선언 — 포카리스웨트 340ml 무라벨로 포장재 약 15톤 감축", when: "2025.12", src: "한국경제", url: "https://www.hankyung.com/article/202512303509i" },
      { kind: "활동", t: "KBL 올스타전(잠실) 경기장 페트·캔 수거 — 재생원료로", when: "2026.1", src: "스마트투데이", url: "https://www.smarttoday.co.kr/ko-kr/articles/101487" },
      PET_RULE,
    ],
    link: "경기장 밖, 경기가 끝난 밤거리의 포카리 페트·캔까지",
    quest: "잠실·뚝섬 경기·행사가 끝난 뒤 30분 클린 레이드",
  },
  // 브랜드 묶음만(공개 활동 조사 전)
  { id: "jti", name: "JTI코리아", sector: "담배", brands: ["메비우스", "카멜", "플룸"] },
  { id: "haitai-htb", name: "해태htb", sector: "음료", brands: ["썬키스트"] },
  { id: "dongsuh", name: "동서식품", sector: "음료", brands: ["TOP", "맥심"] },
  { id: "redbull", name: "레드불코리아", sector: "음료", brands: ["레드불"] },
  { id: "jpdc", name: "제주개발공사", sector: "음료", brands: ["삼다수"] },
  { id: "hk-inno-n", name: "HK이노엔", sector: "숙취해소", brands: ["컨디션"] },
  { id: "grami", name: "그래미", sector: "숙취해소", brands: ["여명808"] },
  { id: "seoul-jangsu", name: "서울장수", sector: "주류", brands: ["서울장수"] },
  { id: "jipyeong", name: "지평주조", sector: "주류", brands: ["지평막걸리"] },
  { id: "heineken", name: "하이네켄코리아", sector: "주류", brands: ["하이네켄"] },
  { id: "lotte-asahi", name: "롯데아사히주류", sector: "주류", brands: ["아사히"] },
  { id: "beerk", name: "비어케이", sector: "주류", brands: ["칭따오"] },
  { id: "starbucks", name: "SCK컴퍼니", sub: "스타벅스", sector: "카페", brands: ["스타벅스"] },
  { id: "mega", name: "메가MGC커피", sector: "카페", brands: ["메가커피"] },
  { id: "compose", name: "컴포즈커피", sector: "카페", brands: ["컴포즈커피"] },
  { id: "theborn", name: "더본코리아", sub: "빽다방", sector: "카페", brands: ["빽다방"] },
  { id: "ediya", name: "이디야", sector: "카페", brands: ["이디야"] },
  { id: "seven", name: "코리아세븐", sub: "세븐일레븐", sector: "편의점", brands: ["세븐일레븐"] },
  { id: "emart24", name: "이마트24", sector: "편의점", brands: ["이마트24"] },
];

export const PARTNER_BY_ID: Record<string, Partner> = Object.fromEntries(PARTNERS.map((p) => [p.id, p]));
const BY_BRAND: Record<string, Partner> = {};
for (const p of PARTNERS) for (const b of p.brands) BY_BRAND[brandKey(canonBrand(b) ?? b)] = p;

/** 브랜드(읽은 그대로여도 됨)의 기업. 모르는 브랜드면 null */
export function partnerOfBrand(raw: string | null | undefined): Partner | null {
  const name = canonBrand(raw);
  return name ? (BY_BRAND[brandKey(name)] ?? null) : null;
}

/** 리포트 묶음 열쇠 — 기업 id, 기업을 모르는 브랜드는 'b:브랜드열쇠' */
export function groupIdOf(brand: string) {
  const p = partnerOfBrand(brand);
  return p ? p.id : `b:${brandKey(brand)}`;
}
