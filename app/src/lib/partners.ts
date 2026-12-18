// 클린 파트너 — 브랜드 리포트를 받는 기업. 브랜드는 제조·수입·유통사로 묶는다(생산자책임재활용 의무가 붙는 주체와 같은 기준 — 서울형 생산자 참여제 P1 분담 단위).
// 화면에 보이는 기업·상표·로고는 모두 시연용 가상이다(실제 기업과 무관). 대회 규칙상 제3자 상표를 허락 없이 쓰지 않으려고 2026.12.19. 바꿨다.
// 안쪽은 그대로: AI 는 쓰레기에 찍힌 실제 상표 글자를 읽고(gemini.ts), DB 에는 실제 대표 이름이 남는다(brands.ts canonBrand).
// 기업 id(DB partner_id, 본가 방·금 미션 연결)도 예전 것 그대로 두고, 주소에는 가상 slug 를 쓴다(예전 id 주소도 열림).
// 실제 → 가상 대응은 아래 brands(실제, 안쪽 묶기용) ↔ shown(가상, 화면용)이 같은 순서. 화면은 displayBrand · houseOf 로만 이름을 꺼낸다.
import { brandKey, canonBrand } from "./brands";

export type PartnerTag = "poc" | "venue" | "wish"; // 실증 후보 · (안 씀) · 추가 제안(운영자 띠에만 보임)
export type Logo = { src: string; w: number; h: number; dark?: boolean }; // dark = 흰 글자 로고라 어두운 바탕에
export type Fact = { kind: "활동" | "제도" | "본선"; t: string; when: string; src: string; url: string };
export type Partner = {
  id: string; // 안쪽 id(DB) — 화면에 내지 않음
  slug: string; // 주소용 가상 id(?demo=)
  name: string; // 가상 기업 이름
  house?: string; // 본가 방에 쓰는 짧은 이름(없으면 name)
  sub?: string;
  sector: string;
  tags?: PartnerTag[];
  logo?: Logo;
  brands: string[]; // 실제 브랜드(brands.ts 대표 이름) — 안쪽 묶기용, 화면에 내지 않음
  shown: string[]; // brands 와 같은 순서의 가상 브랜드 — 화면용
  facts?: Fact[]; // 가상 기업이라 비움(실제 기업 공개 활동은 내지 않음)
  link?: string;
  quest?: string; // 함께 해 볼 실증(가상)
};

/** 화면 바닥글 · ⓘ 공용 안내 */
export const FICTION_NOTE = "기업과 상표는 시연용 가상이에요(실제 기업과 무관)";
/** 묶을 기업이 없는 상표(실제 이름을 내지 않음) */
export const OTHER_BRAND = "기타 상표";

const FAKE_SUB = "시연용 가상 기업";
const logo = (slug: string, w: number): Logo => ({ src: `/partners/fictional/${slug}.svg`, w, h: 64 });

export const PARTNERS: Partner[] = [
  {
    id: "ktng", // 실제: KT&G
    slug: "gureum",
    name: "구름상사",
    sub: FAKE_SUB,
    sector: "담배",
    tags: ["poc"],
    logo: logo("gureum", 198),
    brands: ["에쎄", "레종", "디스", "보헴", "더원", "릴"],
    shown: ["구름결", "구름빛", "구름한점", "구름향", "구름하나", "구름스틱"],
    quest: "성수·건대 꽁초 퀘스트, 흡연 핫스팟 데이터 제공",
  },
  {
    id: "coca-cola", // 실제: 한국코카콜라
    slug: "banjjak",
    name: "반짝음료",
    sub: FAKE_SUB,
    sector: "음료",
    tags: ["poc"],
    logo: logo("banjjak", 198),
    brands: ["코카콜라", "스프라이트", "환타", "파워에이드", "토레타", "조지아", "미닛메이드", "닥터페퍼", "씨그램", "몬스터"],
    shown: ["반짝콜라", "반짝사이다", "반짝오렌지", "반짝이온", "반짝수분", "반짝커피", "반짝과즙", "반짝체리", "반짝탄산수", "반짝에너지"],
    quest: "캔·페트 도감 퀘스트, 건국대·세종대 캠퍼스 챌린지를 밤 시즌으로",
  },
  {
    id: "ob", // 실제: 오비맥주
    slug: "boreum",
    name: "보름맥주",
    sub: FAKE_SUB,
    sector: "주류",
    tags: ["poc"],
    logo: logo("boreum", 198),
    brands: ["카스", "한맥", "OB라거", "필굿", "스텔라 아르투아", "호가든", "코로나", "버드와이저", "미켈롭 울트라", "구스아일랜드", "레페", "하얼빈", "카프리", "산토리"],
    shown: ["보름라거", "보름생맥", "보름클래식", "보름라이트", "보름필스너", "보름밀맥주", "보름라임", "보름골드", "보름제로", "보름IPA", "보름에일", "보름드라이", "보름병맥", "보름몰트"],
    quest: "건대맛의거리 리턴 퀘스트 — 보름라거 캔 2배, 보상은 그 골목 가게 쿠폰",
  },
  {
    id: "hitejinro", // 실제: 하이트진로
    slug: "saebyeok",
    name: "새벽주조",
    sub: FAKE_SUB,
    sector: "주류",
    tags: ["poc"],
    logo: logo("saebyeok", 198),
    brands: ["참이슬", "진로", "일품진로", "에이슬", "이슬톡톡", "테라", "켈리", "하이트", "필라이트", "진로토닉워터"],
    shown: ["새벽소주", "새벽옛소주", "새벽명주", "새벽과일소주", "새벽스파클", "새벽라거", "새벽골드", "새벽맥주", "새벽라이트", "새벽토닉"],
    quest: "건대맛의거리 리턴 퀘스트(소주·맥주병), 보상은 그 골목 가게 쿠폰",
  },
  {
    id: "lotte-chilsung", // 실제: 롯데칠성음료
    slug: "deulkkot",
    name: "들꽃음료",
    sub: FAKE_SUB,
    sector: "음료·주류",
    tags: ["poc"],
    logo: logo("deulkkot", 198),
    brands: [
      "칠성사이다", "펩시", "마운틴듀", "게토레이", "핫식스", "레쓰비", "칸타타", "트레비", "아이시스", "밀키스", "델몬트", "2%",
      "처음처럼", "새로", "청하", "순하리", "클라우드", "크러시",
    ],
    shown: [
      "들꽃사이다", "들꽃콜라", "들꽃레몬", "들꽃이온", "들꽃에너지", "들꽃캔커피", "들꽃라떼", "들꽃탄산수", "들꽃샘물", "들꽃밀크소다", "들꽃주스", "들꽃워터",
      "들꽃소주", "들꽃순소주", "들꽃청주", "들꽃과일주", "들꽃생맥", "들꽃라거",
    ],
    quest: "건대맛의거리 리턴 퀘스트 — 들꽃소주 병, 들꽃사이다 페트 2배",
  },
  {
    id: "pmk", // 실제: 한국필립모리스
    slug: "angae",
    name: "안개상회",
    sub: FAKE_SUB,
    sector: "담배",
    tags: ["poc"],
    logo: logo("angae", 198),
    brands: ["말보로", "팔리아멘트", "아이코스", "테리아"],
    shown: ["안개레드", "안개블루", "안개기기", "안개스틱"],
    quest: "성수·건대 꽁초 퀘스트, 흡연 핫스팟 데이터",
  },
  {
    id: "baemin", // 실제: 배달의민족
    slug: "beongae",
    name: "번개배달",
    sub: FAKE_SUB,
    sector: "배달",
    tags: ["poc"],
    logo: logo("beongae", 198),
    brands: ["배달의민족"],
    shown: ["번개배달"],
    quest: "뚝섬 배달존 용기 반납 퀘스트",
  },
  {
    id: "coupang-eats", // 실제: 쿠팡이츠
    slug: "nyamnyam",
    name: "냠냠배달",
    sub: FAKE_SUB,
    sector: "배달",
    tags: ["poc"],
    logo: logo("nyamnyam", 198),
    brands: ["쿠팡이츠"],
    shown: ["냠냠배달"],
    quest: "뚝섬 배달존 용기 반납 퀘스트",
  },
  {
    id: "gs25", // 실제: GS리테일(GS25)
    slug: "golmok24",
    name: "골목24",
    sub: FAKE_SUB,
    sector: "편의점",
    tags: ["poc"],
    logo: logo("golmok24", 183),
    brands: ["GS25", "유어스", "카페25"],
    shown: ["골목24", "골목초이스", "골목카페"],
    quest: "편의점 앞 클린 퀘스트, 포인트를 골목24 쿠폰으로",
  },
  {
    id: "cu", // 실제: BGF리테일(CU)
    slug: "motungi",
    name: "모퉁이마트",
    sub: FAKE_SUB,
    sector: "편의점",
    tags: ["poc"],
    logo: logo("motungi", 228),
    brands: ["CU", "헤이루"],
    shown: ["모퉁이마트", "모퉁이담음"],
    quest: "편의점 앞 클린 퀘스트, 포인트를 모퉁이마트 쿠폰으로",
  },
  {
    id: "bat", // 실제: BAT로스만스
    slug: "baram",
    name: "바람상회",
    sub: FAKE_SUB,
    sector: "담배",
    tags: ["wish"],
    logo: logo("baram", 198),
    brands: ["던힐", "켄트", "보그", "글로", "럭키스트라이크"],
    shown: ["바람블랙", "바람실버", "바람슬림", "바람히트", "바람클래식"],
    quest: "꽁초 골목 퀘스트, 정화된 골목에 화단",
  },
  {
    id: "donga-otsuka", // 실제: 동아오츠카
    slug: "santteut",
    name: "산뜻음료",
    sub: FAKE_SUB,
    sector: "음료",
    tags: ["wish"],
    logo: logo("santteut", 198),
    brands: ["포카리스웨트", "데미소다", "오로나민C", "나랑드사이다", "오란씨"],
    shown: ["산뜻이온", "산뜻소다", "산뜻비타", "산뜻제로", "산뜻오렌지"],
    quest: "잠실·뚝섬 경기·행사가 끝난 뒤 30분 클린 레이드",
  },
  // 브랜드 묶음만(가상, 로고 없음). 주석은 실제 → 가상 대응
  { id: "jti", slug: "noeul", name: "노을상사", sector: "담배", brands: ["메비우스", "카멜", "플룸"], shown: ["노을블루", "노을골드", "노을스틱"] }, // JTI코리아
  { id: "haitai-htb", slug: "osol", name: "오솔음료", sector: "음료", brands: ["썬키스트"], shown: ["오솔주스"] }, // 해태htb
  { id: "dongsuh", slug: "ttakkeun", name: "따끈식품", sector: "음료", brands: ["TOP", "맥심"], shown: ["따끈캔커피", "따끈믹스"] }, // 동서식품
  { id: "redbull", slug: "himchan", name: "힘찬음료", sector: "음료", brands: ["레드불"], shown: ["힘찬부스트"] }, // 레드불코리아
  { id: "jpdc", slug: "bawisaem", name: "바위샘", sector: "음료", brands: ["삼다수"], shown: ["바위샘물"] }, // 제주개발공사
  { id: "hk-inno-n", slug: "gaeun", name: "개운제약", sector: "숙취해소", brands: ["컨디션"], shown: ["개운한밤"] }, // HK이노엔
  { id: "grami", slug: "deundeun", name: "든든연구소", sector: "숙취해소", brands: ["여명808"], shown: ["든든샷"] }, // 그래미
  { id: "seoul-jangsu", slug: "maeul", name: "마을양조", sector: "주류", brands: ["서울장수"], shown: ["마을막걸리"] }, // 서울장수
  { id: "jipyeong", slug: "deulpan", name: "들판주조", sector: "주류", brands: ["지평막걸리"], shown: ["들판막걸리"] }, // 지평주조
  { id: "heineken", slug: "yeoul", name: "여울맥주", sector: "주류", brands: ["하이네켄"], shown: ["여울라거"] }, // 하이네켄코리아
  { id: "lotte-asahi", slug: "doldam", name: "돌담주류", sector: "주류", brands: ["아사히"], shown: ["돌담생맥"] }, // 롯데아사히주류
  { id: "beerk", slug: "bada", name: "바다주류", sector: "주류", brands: ["칭따오"], shown: ["바다라거"] }, // 비어케이
  { id: "starbucks", slug: "namu", name: "나무그늘커피", sector: "카페", brands: ["스타벅스"], shown: ["나무그늘"] }, // SCK컴퍼니
  { id: "mega", slug: "sobok", name: "소복커피", sector: "카페", brands: ["메가커피"], shown: ["소복커피"] }, // 메가MGC커피
  { id: "compose", slug: "doran", name: "도란커피", sector: "카페", brands: ["컴포즈커피"], shown: ["도란커피"] }, // 컴포즈커피
  { id: "theborn", slug: "maru", name: "마루커피", sector: "카페", brands: ["빽다방"], shown: ["마루커피"] }, // 더본코리아
  { id: "ediya", slug: "pogeun", name: "포근커피", sector: "카페", brands: ["이디야"], shown: ["포근커피"] }, // 이디야
  { id: "seven", slug: "bandal", name: "반달편의점", sector: "편의점", brands: ["세븐일레븐"], shown: ["반달편의점"] }, // 코리아세븐
  { id: "emart24", slug: "sageori", name: "사거리편의점", sector: "편의점", brands: ["이마트24"], shown: ["사거리편의점"] }, // 이마트24
];

export const PARTNER_BY_ID: Record<string, Partner> = Object.fromEntries(PARTNERS.map((p) => [p.id, p]));
const BY_SLUG: Record<string, Partner> = Object.fromEntries(PARTNERS.map((p) => [p.slug, p]));
const BY_BRAND: Record<string, Partner> = {};
const SHOWN: Record<string, string> = {}; // 실제 브랜드 열쇠 → 가상 브랜드
const FAKE = new Set<string>([OTHER_BRAND]);
for (const p of PARTNERS) {
  p.brands.forEach((b, i) => {
    const k = brandKey(canonBrand(b) ?? b);
    BY_BRAND[k] = p;
    SHOWN[k] = p.shown[i] ?? p.name;
  });
  p.shown.forEach((s) => FAKE.add(s));
}

/** 브랜드(읽은 그대로여도 됨)의 기업. 모르는 브랜드면 null */
export function partnerOfBrand(raw: string | null | undefined): Partner | null {
  const name = canonBrand(raw);
  return name ? (BY_BRAND[brandKey(name)] ?? null) : null;
}

/** 리포트 묶음 열쇠 — 기업 id, 기업을 모르는 상표는 모두 'etc'(기타 상표) 한 묶음 */
export const ETC_GROUP = "etc";
export function groupIdOf(brand: string) {
  return partnerOfBrand(brand)?.id ?? ETC_GROUP;
}

/** 화면에 쓸 상표 이름: 실제 상표 → 가상 상표, 기업에 묶이지 않는 상표는 '기타 상표'. 비었으면 null. 이미 가상 이름이면 그대로 */
export function displayBrand(raw: string | null | undefined): string | null {
  const s = raw?.trim();
  if (!s) return null;
  if (FAKE.has(s)) return s;
  const name = canonBrand(s);
  if (!name) return null;
  return SHOWN[brandKey(name)] ?? OTHER_BRAND;
}

/** 본가(기업) 화면 이름 — DB 의 hopae 글자 대신 늘 이것을 쓴다 */
export const houseOf = (partnerId: string) => {
  const p = PARTNER_BY_ID[partnerId];
  return p ? (p.house ?? p.name) : "참여 기업";
};

/** 주소의 ?demo= 값(가상 slug 또는 예전 id) → 안쪽 id */
export const partnerIdOf = (slugOrId: string) => BY_SLUG[slugOrId]?.id ?? slugOrId;
/** 안쪽 id → 주소용 가상 slug(모르면 그대로) */
export const slugOf = (id: string) => PARTNER_BY_ID[id]?.slug ?? id;
