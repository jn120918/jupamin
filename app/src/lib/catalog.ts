// 줍파민 도감 — 품목 30종(인식 목록 = 도감 칸). 희귀도 ★1~3 = 포인트 10·20·30(supabase collect_pickup 과 같은 규칙)
// 아이콘 이름은 lucide-react

export type Rarity = 1 | 2 | 3;
export type Material = "알루미늄" | "플라스틱" | "유리" | "종이" | "비닐" | "금속" | "기타";

export type CatalogItem = {
  id: string;
  name: string;
  hint: string; // 인식 모델에게 주는 설명
  material: Material;
  rarity: Rarity;
  icon: string;
  group: string; // 같은 계열(사진만으로 갈리기 어려운 것)
};

export const CATALOG: CatalogItem[] = [
  { id: "can_beer", name: "맥주 캔", hint: "beer can (Cass, Terra, Hite, Heineken…)", material: "알루미늄", rarity: 2, icon: "Beer", group: "can" },
  { id: "can_soda", name: "탄산음료 캔", hint: "soda/soft-drink can (Coca-Cola, Pepsi, Chilsung Cider…)", material: "알루미늄", rarity: 1, icon: "CupSoda", group: "can" },
  { id: "can_coffee", name: "커피 캔", hint: "canned coffee (Let's Be, TOP…)", material: "알루미늄", rarity: 2, icon: "Coffee", group: "can" },
  { id: "energy_drink", name: "에너지드링크 캔", hint: "energy drink can (Red Bull, Monster, Hot6…)", material: "알루미늄", rarity: 3, icon: "Zap", group: "can" },
  { id: "pet_water", name: "생수 페트", hint: "plastic water bottle", material: "플라스틱", rarity: 1, icon: "GlassWater", group: "pet" },
  { id: "pet_soda", name: "탄산 페트", hint: "plastic soda bottle", material: "플라스틱", rarity: 1, icon: "CupSoda", group: "pet" },
  { id: "pet_tea", name: "차·음료 페트", hint: "plastic tea/juice/sports-drink bottle", material: "플라스틱", rarity: 1, icon: "Droplet", group: "pet" },
  { id: "bottle_soju", name: "소주병", hint: "green soju glass bottle (Chamisul, Chum Churum, Jinro…)", material: "유리", rarity: 2, icon: "Wine", group: "glass" },
  { id: "bottle_beer", name: "맥주병", hint: "beer glass bottle (brown/green/clear)", material: "유리", rarity: 2, icon: "Beer", group: "glass" },
  { id: "makgeolli", name: "막걸리병", hint: "makgeolli (Korean rice wine) bottle, usually plastic", material: "플라스틱", rarity: 3, icon: "Milk", group: "makgeolli" },
  { id: "bottle_glass_other", name: "유리병(기타)", hint: "other glass bottle (soda glass bottle, wine, sauce)", material: "유리", rarity: 2, icon: "Martini", group: "glass" },
  { id: "cup_plastic", name: "플라스틱 컵", hint: "plastic takeaway/party cup", material: "플라스틱", rarity: 1, icon: "CupSoda", group: "cup" },
  { id: "cup_paper", name: "종이컵", hint: "paper cup / coffee cup", material: "종이", rarity: 1, icon: "Coffee", group: "cup" },
  { id: "lid_straw", name: "컵 뚜껑·빨대", hint: "cup lid or straw", material: "플라스틱", rarity: 1, icon: "Wind", group: "cup" },
  { id: "ice_cup", name: "얼음컵", hint: "convenience-store ice cup", material: "플라스틱", rarity: 1, icon: "IceCreamCone", group: "cup" },
  { id: "cigarette_butt", name: "담배꽁초", hint: "cigarette butt(s)", material: "기타", rarity: 2, icon: "Cigarette", group: "smoke" },
  { id: "cigarette_pack", name: "담뱃갑", hint: "cigarette pack or box", material: "종이", rarity: 2, icon: "Package", group: "smoke" },
  { id: "lighter", name: "라이터", hint: "disposable lighter", material: "플라스틱", rarity: 3, icon: "Flame", group: "smoke" },
  { id: "snack_wrapper", name: "과자 봉지", hint: "chip/snack wrapper", material: "비닐", rarity: 1, icon: "Popcorn", group: "wrap" },
  { id: "candy_wrapper", name: "사탕·초콜릿 포장", hint: "candy / chocolate / ice-cream wrapper", material: "비닐", rarity: 1, icon: "Candy", group: "wrap" },
  { id: "vinyl_bag", name: "비닐봉지", hint: "plastic shopping bag", material: "비닐", rarity: 1, icon: "ShoppingBag", group: "wrap" },
  { id: "delivery_container", name: "배달 용기", hint: "plastic food delivery/takeaway container", material: "플라스틱", rarity: 2, icon: "Container", group: "food" },
  { id: "food_box", name: "음식 상자", hint: "pizza/chicken paper box", material: "종이", rarity: 2, icon: "Pizza", group: "food" },
  { id: "skewer_chopsticks", name: "꼬치·나무젓가락", hint: "wooden skewer or disposable chopsticks", material: "기타", rarity: 2, icon: "Utensils", group: "food" },
  { id: "tissue", name: "휴지·물티슈", hint: "tissue or wet wipe", material: "종이", rarity: 1, icon: "StickyNote", group: "paper" },
  { id: "receipt_flyer", name: "영수증·전단지", hint: "receipt, flyer, ticket", material: "종이", rarity: 1, icon: "Receipt", group: "paper" },
  { id: "mask", name: "마스크", hint: "face mask", material: "기타", rarity: 1, icon: "Shirt", group: "etc" },
  { id: "pouch_drink", name: "파우치 음료", hint: "drink pouch / jelly pouch", material: "비닐", rarity: 2, icon: "Sticker", group: "etc" },
  { id: "milk_carton", name: "우유·주스 팩", hint: "milk or juice carton", material: "종이", rarity: 1, icon: "Milk", group: "paper" },
  { id: "other", name: "기타 쓰레기", hint: "any other litter not listed", material: "기타", rarity: 1, icon: "Trash2", group: "etc" },
];

export const CATALOG_BY_ID = Object.fromEntries(CATALOG.map((c) => [c.id, c])) as Record<string, CatalogItem>;
export const ITEM_IDS = CATALOG.map((c) => c.id);
export const MATERIALS: Material[] = ["알루미늄", "플라스틱", "유리", "종이", "비닐", "금속", "기타"];

export const pointsFor = (r: Rarity) => (r === 3 ? 30 : r === 2 ? 20 : 10);
export const stars = (r: Rarity) => "★".repeat(r);
