// 줍파민 도감 — 도감 칸 32종 + '기타 쓰레기'(도감 칸 아님, 점수만). 인식 목록 = 이 목록.
// 별(★1~3) = 밤거리에서 '찾기 어려움' — 도감 표시용. ★★★ 은 주울 때까지 정체를 숨긴다.
// 점수 = 계열마다 같다(사진만으로 갈리기 어려운 같은 계열 안에서 점수가 달라지면 운처럼 느껴져서).
//   기본 10P · 유리병·담배·음식 쓰레기 20P(깨지거나 지저분해 줍는 수고가 크고, 담배는 거리 쓰레기 1위)
//   + 도감 새 칸 +20P · 계열 칸을 다 모으면 +50P — 실제 계산은 서버(supabase collect_pickups)가 이 규칙(scoreRules)으로 한다.
// 아이콘 이름은 lucide-react (ItemIcon)

import { byId } from "@/lib/by-id";
import { EVOLVE_AT, EVO_BONUS } from "@/lib/kkaebi";

export type Rarity = 1 | 2 | 3;
export type Material = "알루미늄" | "플라스틱" | "유리" | "종이" | "비닐" | "금속" | "기타";

export type Group = { id: string; name: string; points: number };
export const GROUPS: Group[] = [
  { id: "can", name: "캔", points: 10 },
  { id: "pet", name: "페트·막걸리", points: 10 },
  { id: "glass", name: "유리병", points: 20 },
  { id: "cup", name: "컵", points: 10 },
  { id: "wrap", name: "포장·비닐", points: 10 },
  { id: "smoke", name: "담배", points: 20 },
  { id: "food", name: "음식", points: 20 },
  { id: "paper", name: "종이", points: 10 },
  { id: "etc", name: "그 밖의 것", points: 10 },
];
const OTHER_GROUP: Group = { id: "other", name: "기타", points: 10 };
export const GROUP_BY_ID = byId(Object.fromEntries([...GROUPS, OTHER_GROUP].map((g) => [g.id, g]))) as Record<string, Group>;

export const NEW_BONUS = 20; // 도감 새 칸
export const SET_BONUS = 50; // 계열 칸을 다 모음

export type CatalogItem = {
  id: string;
  name: string;
  hint: string; // 인식 모델에게 주는 설명
  material: Material;
  rarity: Rarity;
  icon: string;
  group: string; // 같은 계열(사진만으로 갈리기 어려운 것) = 도감 세트 · 점수가 같다
  points: number;
  slot: boolean; // 도감 칸인가('기타'는 아님)
  note?: string; // 재질·버리는 법 한 줄(도감 상세)
  season?: string; // 계절 한정 칸
};

type Def = Omit<CatalogItem, "points" | "slot"> & { slot?: boolean };
const DEFS: Def[] = [
  // 캔
  { id: "can_beer", name: "맥주 캔", hint: "beer can (Cass, Terra, Hite, Heineken…)", material: "알루미늄", rarity: 1, icon: "Beer", group: "can" },
  { id: "can_soda", name: "탄산음료 캔", hint: "soda/soft-drink can (Coca-Cola, Pepsi, Chilsung Cider…)", material: "알루미늄", rarity: 1, icon: "CupSoda", group: "can" },
  { id: "can_coffee", name: "커피 캔", hint: "canned coffee (Let's Be, TOP…)", material: "알루미늄", rarity: 2, icon: "Coffee", group: "can" },
  { id: "energy_drink", name: "에너지드링크 캔", hint: "energy drink can (Red Bull, Monster, Hot6…)", material: "알루미늄", rarity: 2, icon: "Zap", group: "can" },
  // 페트·막걸리
  { id: "pet_water", name: "생수 페트", hint: "plastic water bottle (often label-less in Korea)", material: "플라스틱", rarity: 1, icon: "GlassWater", group: "pet" },
  { id: "pet_soda", name: "탄산 페트", hint: "plastic soda bottle", material: "플라스틱", rarity: 1, icon: "CupSoda", group: "pet" },
  { id: "pet_tea", name: "차·음료 페트", hint: "plastic tea/juice/sports-drink bottle", material: "플라스틱", rarity: 1, icon: "Droplet", group: "pet" },
  { id: "makgeolli", name: "막걸리병", hint: "makgeolli (Korean rice wine) bottle, usually white/green plastic", material: "플라스틱", rarity: 3, icon: "Milk", group: "pet" },
  // 유리병
  { id: "bottle_soju", name: "소주병", hint: "green soju glass bottle (Chamisul, Chum Churum, Jinro…)", material: "유리", rarity: 1, icon: "Wine", group: "glass" },
  { id: "bottle_beer", name: "맥주병", hint: "beer glass bottle (brown/green/clear)", material: "유리", rarity: 2, icon: "Beer", group: "glass" },
  { id: "bottle_glass_other", name: "유리병(기타)", hint: "other glass bottle (soda glass bottle, wine, sauce)", material: "유리", rarity: 2, icon: "Martini", group: "glass" },
  {
    id: "hangover_drink",
    name: "숙취해소 음료",
    hint: "small hangover-relief drink bottle, usually brown glass (Condition, Dawn 808…)",
    material: "유리",
    rarity: 2,
    icon: "FlaskRound",
    group: "glass",
  },
  // 컵
  { id: "cup_plastic", name: "플라스틱 컵", hint: "plastic takeaway/party cup", material: "플라스틱", rarity: 1, icon: "CupSoda", group: "cup" },
  {
    id: "cup_paper",
    name: "종이컵",
    hint: "paper cup / coffee cup",
    material: "종이",
    rarity: 1,
    icon: "Coffee",
    group: "cup",
    note: "안쪽이 비닐 코팅이라 일반 종이와 따로 모아요",
  },
  { id: "lid_straw", name: "컵 뚜껑·빨대", hint: "cup lid or straw", material: "플라스틱", rarity: 1, icon: "Wind", group: "cup" },
  { id: "ice_cup", name: "얼음컵", hint: "convenience-store ice cup", material: "플라스틱", rarity: 1, icon: "IceCreamCone", group: "cup" },
  // 포장·비닐
  { id: "snack_wrapper", name: "과자 봉지", hint: "chip/snack wrapper", material: "비닐", rarity: 1, icon: "Popcorn", group: "wrap" },
  { id: "candy_wrapper", name: "사탕·초콜릿 포장", hint: "candy / chocolate / ice-cream wrapper", material: "비닐", rarity: 1, icon: "Candy", group: "wrap" },
  { id: "vinyl_bag", name: "비닐봉지", hint: "plastic shopping bag", material: "비닐", rarity: 1, icon: "ShoppingBag", group: "wrap" },
  { id: "pouch_drink", name: "파우치 음료", hint: "drink pouch / jelly pouch", material: "비닐", rarity: 2, icon: "Sticker", group: "wrap" },
  // 담배
  {
    id: "cigarette_butt",
    name: "담배꽁초",
    hint: "cigarette butt(s)",
    material: "플라스틱",
    rarity: 1,
    icon: "Cigarette",
    group: "smoke",
    note: "필터는 플라스틱의 한 종류(셀룰로오스 아세테이트)예요 · 거리 쓰레기 1위",
  },
  { id: "cigarette_pack", name: "담뱃갑", hint: "cigarette pack or box", material: "종이", rarity: 2, icon: "Package", group: "smoke" },
  {
    id: "e_cigarette",
    name: "전자담배 스틱·기기",
    hint: "heated-tobacco stick (looks like a short white butt) or disposable e-cigarette / vape device",
    material: "기타",
    rarity: 2,
    icon: "BatteryMedium",
    group: "smoke",
    note: "기기형은 배터리가 들어 있어 일반 쓰레기와 섞지 않아요",
  },
  { id: "lighter", name: "라이터", hint: "disposable lighter", material: "플라스틱", rarity: 3, icon: "Flame", group: "smoke" },
  // 음식
  { id: "delivery_container", name: "배달 용기", hint: "plastic food delivery/takeaway container", material: "플라스틱", rarity: 2, icon: "Container", group: "food" },
  { id: "food_box", name: "음식 상자", hint: "pizza/chicken paper box", material: "종이", rarity: 2, icon: "Pizza", group: "food" },
  { id: "skewer_chopsticks", name: "꼬치·나무젓가락", hint: "wooden skewer or disposable chopsticks", material: "기타", rarity: 1, icon: "Utensils", group: "food" },
  // 종이
  {
    id: "tissue",
    name: "휴지·물티슈",
    hint: "tissue or wet wipe",
    material: "기타",
    rarity: 1,
    icon: "StickyNote",
    group: "paper",
    note: "휴지는 종이, 물티슈는 플라스틱 섬유 — 둘 다 일반쓰레기(종량제)",
  },
  {
    id: "receipt_flyer",
    name: "영수증·전단지",
    hint: "receipt, flyer, ticket",
    material: "종이",
    rarity: 1,
    icon: "Receipt",
    group: "paper",
    note: "영수증(감열지)은 재활용이 안 돼요 — 일반쓰레기(종량제)",
  },
  // 그 밖의 것
  { id: "bottle_cap", name: "병뚜껑", hint: "bottle cap (soju/beer metal cap or plastic cap)", material: "금속", rarity: 1, icon: "CircleDot", group: "etc" },
  {
    id: "mask",
    name: "마스크",
    hint: "face mask",
    material: "플라스틱",
    rarity: 2,
    icon: "Shirt",
    group: "etc",
    note: "부직포(플라스틱 섬유) — 일반쓰레기(종량제)",
  },
  {
    id: "hot_pack",
    name: "핫팩",
    hint: "disposable hand-warmer pouch (winter)",
    material: "기타",
    rarity: 3,
    icon: "ThermometerSun",
    group: "etc",
    note: "속은 철가루 — 일반쓰레기(종량제)",
    season: "겨울",
  },
  // 도감 칸 아님 — 알아보기 어려운 조각 등. 점수만
  { id: "other", name: "기타 쓰레기", hint: "any other litter not listed, or unrecognizable fragments", material: "기타", rarity: 1, icon: "Trash2", group: "other", slot: false },
];

export const CATALOG: CatalogItem[] = DEFS.map((d) => ({ ...d, points: GROUP_BY_ID[d.group].points, slot: d.slot ?? true }));
export const CATALOG_BY_ID = byId(Object.fromEntries(CATALOG.map((c) => [c.id, c]))) as Record<string, CatalogItem>;
export const DEX = CATALOG.filter((c) => c.slot); // 도감 칸
export const ITEM_IDS = CATALOG.map((c) => c.id);
export const MATERIALS: Material[] = ["알루미늄", "플라스틱", "유리", "종이", "비닐", "금속", "기타"];

export const stars = (r: Rarity) => "★".repeat(r);
export const groupItems = (group: string) => DEX.filter((c) => c.group === group);

/** 서버 점수 규칙(supabase collect_pickups 에 그대로 넘긴다) — 품목별 계열·점수·도감 칸 여부 + 보너스 */
export function scoreRules() {
  return {
    newBonus: NEW_BONUS,
    setBonus: SET_BONUS,
    evoAt: EVOLVE_AT,
    evoBonus: EVO_BONUS,
    items: Object.fromEntries(CATALOG.map((c) => [c.id, { g: c.group, p: c.points, slot: c.slot }])),
  };
}
