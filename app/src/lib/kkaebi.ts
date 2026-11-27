// 줍깨비 — 밤거리에 버려진 쓰레기가 도깨비가 된 캐릭터. 도감 품목(32칸)마다 한 마리, 같은 품목을 EVOLVE_AT 번 수거함에 넣으면 진화한다.
// 그림: public/kkaebi/{id}.webp (기본) · {id}_2.webp (진화) — scripts/make-kkaebi.ts 로 만든다(AI 그림).

/** 같은 품목을 이만큼 수거함에 넣으면 진화(시연용 3 — 원래 계획은 10) */
export const EVOLVE_AT = 3;
/** 진화하는 순간 보너스 점수(서버 collect_pickups 가 계산) */
export const EVO_BONUS = 30;

export type Kkaebi = { name: string; mood: string; evo: string; evoMood: string };

export const KKAEBI: Record<string, Kkaebi> = {
  // 캔
  can_beer: { name: "캔깨비", mood: "거품 수염을 달고 으쌰 힘자랑", evo: "거품장군", evoMood: "사자 갈기 같은 거품, 근엄한 장군" },
  can_soda: { name: "톡깨비", mood: "탄산이 톡톡, 깔깔 웃다 딸꾹질", evo: "톡톡대왕", evoMood: "탄산 방울 왕관, 신나서 함성" },
  can_coffee: { name: "졸깨비", mood: "다크서클 가득, 억지로 눈 번쩍", evo: "밤샘도사", evoMood: "커피 김 수염, 명상하며 완전 각성" },
  energy_drink: { name: "번쩍깨비", mood: "번개 머리, 쉴 새 없는 하이텐션", evo: "번개장군", evoMood: "번개 갈기, 질주하는 장군" },
  // 페트·막걸리
  pet_water: { name: "물깨비", mood: "몸속 물이 찰랑, 맑고 순한 눈", evo: "맑음도사", evoMood: "물방울 후광, 물로 된 지팡이" },
  pet_soda: { name: "뽀글깨비", mood: "볼 빵빵, 터지기 직전 부글부글", evo: "부글대왕", evoMood: "뚜껑에서 탄산 분수가 솟구침" },
  pet_tea: { name: "보리깨비", mood: "반달눈으로 느긋하게 차 한 잔", evo: "차도사", evoMood: "갓 쓴 선비, 찻잎 눈썹" },
  makgeolli: { name: "막깨비", mood: "볼 발그레, 흥겨운 어깨춤", evo: "탁주대감", evoMood: "갓 쓰고 사발 들고 덩실덩실" },
  // 유리병
  bottle_soju: { name: "쏘깨비", mood: "볼이 빨갛게 알딸딸, 헤헤 웃음", evo: "취권도사", evoMood: "붉은 띠 두르고 비틀비틀 취권" },
  bottle_beer: { name: "뻥깨비", mood: "가슴 쭉 펴고 허세 가득", evo: "허풍대왕", evoMood: "병뚜껑 왕관, 거품 망토" },
  bottle_glass_other: { name: "유리깨비", mood: "깨질까 봐 사뿐사뿐, 새침", evo: "반짝선녀", evoMood: "무지개빛 반사, 빛 소매" },
  hangover_drink: { name: "숙취깨비", mood: "눈이 빙글빙글, 비틀비틀", evo: "해장장군", evoMood: "정신 번쩍, 기운 넘치는 장군" },
  // 컵
  cup_plastic: { name: "컵깨비", mood: "입 크게 벌리고 쉴 새 없는 수다", evo: "찰랑대왕", evoMood: "얼음 왕관, 커다란 컵" },
  cup_paper: { name: "종이깨비", mood: "커피 얼룩 볼, 수줍은 미소", evo: "다방대감", evoMood: "종이컵 탑 모자, 점잖은 콧수염" },
  lid_straw: { name: "빨대깨비", mood: "빨대 쪽쪽, 장난스러운 윙크", evo: "쪽쪽대왕", evoMood: "빨대 뿔 여러 개, 거품 발사" },
  ice_cup: { name: "얼음깨비", mood: "덜덜 떨며 입김 호호", evo: "눈보라장군", evoMood: "얼음 갑옷, 눈보라 입김" },
  // 포장·비닐
  snack_wrapper: { name: "바삭깨비", mood: "부스러기 묻은 입, 킥킥 몰래 먹기", evo: "질소대왕", evoMood: "빵빵한 봉지, 과자는 쪼끔" },
  candy_wrapper: { name: "사탕깨비", mood: "리본 날개, 애교 윙크", evo: "달콤선녀", evoMood: "포장지 드레스, 막대사탕 지팡이" },
  vinyl_bag: { name: "비닐깨비", mood: "바람 타고 둥실, 멍한 얼굴", evo: "회오리대왕", evoMood: "작은 회오리를 부름" },
  pouch_drink: { name: "쭉깨비", mood: "쭉 짜이는 몸, 쫀득한 장난", evo: "말랑대왕", evoMood: "탱탱 젤리 몸, 통통 튀어 오름" },
  // 담배
  cigarette_butt: { name: "꽁깨비", mood: "귀찮은 듯 반쯤 감은 눈, 연기 한숨", evo: "매캐도사", evoMood: "연기 구름 위, 재 수염" },
  cigarette_pack: { name: "갑깨비", mood: "뚜껑 입으로 투덜투덜", evo: "네모장군", evoMood: "네모 갑옷, 뚜껑 투구" },
  e_cigarette: { name: "찌릿깨비", mood: "LED 눈 깜빡, 찌릿찌릿", evo: "충전도사", evoMood: "배터리 가득, 증기 후광" },
  lighter: { name: "불깨비", mood: "불꽃 머리, 버럭 성질", evo: "화염마왕", evoMood: "불꽃 갈기, 불꽃 망토" },
  // 음식
  delivery_container: { name: "배달깨비", mood: "양념 묻은 볼, 배고파 침 꼴깍", evo: "먹보대왕", evoMood: "용기 탑 몸, 젓가락 들고 와하하" },
  food_box: { name: "상자깨비", mood: "기름 얼룩, 배 두드리며 만족", evo: "야식장군", evoMood: "뚜껑 모자, 늠름한 경례" },
  skewer_chopsticks: { name: "젓가락깨비", mood: "꼬치 칼 들고 비장한 자세", evo: "꼬치검객", evoMood: "머리띠, 꼬치 쌍검" },
  // 종이
  tissue: { name: "휴지깨비", mood: "훌쩍훌쩍 울먹울먹", evo: "구름선녀", evoMood: "구름처럼 둥실, 평온한 미소" },
  receipt_flyer: { name: "돌돌깨비", mood: "돌돌 말려 덜덜, 소심", evo: "펄럭대왕", evoMood: "전단지 날개, 종이 확성기" },
  // 그 밖의 것
  bottle_cap: { name: "뚜껑깨비", mood: "작고 동글, 데굴데굴 신남", evo: "데굴장군", evoMood: "바퀴처럼 쌩쌩 굴러감" },
  mask: { name: "숨깨비", mood: "부끄러워 얼굴 가리기", evo: "복면장군", evoMood: "당당한 복면 영웅" },
  hot_pack: { name: "뜨끈깨비", mood: "김 모락모락, 졸린 듯 포근", evo: "온돌대감", evoMood: "뜨끈한 바닥에서 '어흐~'" },
};

export const kkaebiSrc = (id: string, evolved = false) => `/kkaebi/${id}${evolved ? "_2" : ""}.webp`;

/** 받침 있나(마지막 한글 글자 기준) — 조사 고르기 */
function last(word: string) {
  const ch = [...word].reverse().find((c) => c >= "가" && c <= "힣");
  return ch ? (ch.charCodeAt(0) - 0xac00) % 28 : 0;
}
/** 을/를 · 이/가 · 은/는 · (으)로 */
export const josa = (word: string, kind: "을" | "이" | "은" | "로") => {
  const f = last(word);
  if (kind === "로") return word + (f && f !== 8 ? "으로" : "로");
  const pair = { 을: ["를", "을"], 이: ["가", "이"], 은: ["는", "은"] }[kind];
  return word + pair[f ? 1 : 0];
};
export const hasKkaebi = (id: string) => id in KKAEBI;
