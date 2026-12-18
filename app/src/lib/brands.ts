// 브랜드 이름 맞추기 — AI 가 읽은 상표 글자는 표기가 갈린다(Cass·CASS·카스, 장수막걸리·서울장수).
// 인식 결과를 저장할 때와 클린 파트너 리포트에서 같은 브랜드끼리 모을 때 쓴다.

/** 비교용 열쇠: 대소문자·띄어쓰기·문장부호를 지운 것 */
export function brandKey(raw: string) {
  return raw
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\-_.,·'’`"!?®™()]/g, "");
}

// 열쇠 → 대표 이름(한국 상표는 한글). 여기 없는 브랜드는 읽은 그대로 쓰고, 표기만 다른 것은 리포트에서 열쇠로 모은다.
const NAMES: [string, string[]][] = [
  ["카스", ["cass", "카스프레시", "cassfresh"]],
  ["테라", ["terra"]],
  ["하이트", ["hite", "하이트엑스트라콜드"]],
  ["켈리", ["kelly"]],
  ["클라우드", ["kloud"]],
  ["참이슬", ["chamisul", "참이슬후레쉬", "참이슬오리지널", "chamisulfresh"]],
  ["처음처럼", ["chumchurum", "churumchurum", "cheoeumcheoreom"]],
  ["진로", ["jinro", "진로이즈백", "jinroisback"]],
  ["새로", ["saero"]],
  ["서울장수", ["장수", "장수막걸리", "서울장수막걸리", "jangsu", "seouljangsu"]],
  ["지평막걸리", ["지평", "jipyeong"]],
  ["코카콜라", ["cocacola", "coca", "coke", "코크", "코카콜라제로", "cocacolazero", "반짝콜라"]], // 반짝콜라 = 시연용 가상 상표(시연 캔 사진)
  ["펩시", ["pepsi", "펩시콜라", "pepsicola", "펩시제로"]],
  ["칠성사이다", ["chilsungcider", "칠성", "chilsung", "롯데칠성사이다"]],
  ["스프라이트", ["sprite"]],
  ["환타", ["fanta"]],
  ["레쓰비", ["letsbe", "레츠비"]],
  ["TOP", ["top", "티오피"]],
  ["핫식스", ["hot6", "hotsix", "핫6"]],
  ["레드불", ["redbull"]],
  ["몬스터", ["monster", "몬스터에너지", "monsterenergy"]],
  ["포카리스웨트", ["포카리", "pocarisweat", "pocari"]],
  ["게토레이", ["gatorade"]],
  ["삼다수", ["제주삼다수", "samdasoo", "jejusamdasoo"]],
  ["아이시스", ["icis"]],
  ["썬키스트", ["sunkist"]],
  ["컨디션", ["condition", "컨디션환"]],
  ["여명808", ["여명", "dawn808"]],
  ["에쎄", ["esse"]],
  ["말보로", ["marlboro"]],
  ["던힐", ["dunhill"]],
  ["레종", ["raison"]],
  ["스타벅스", ["starbucks"]],
  ["메가커피", ["megacoffee", "메가mgc커피", "megamgccoffee"]],
  ["컴포즈커피", ["컴포즈", "composecoffee"]],
  ["빽다방", ["paikdabang", "paiksdabang"]],
  ["이디야", ["이디야커피", "ediya", "ediyacoffee"]],
  ["스무디킹", ["smoothieking"]],
  ["하이네켄", ["heineken"]],
  ["버드와이저", ["budweiser"]],
  ["칭따오", ["tsingtao"]],
  ["아사히", ["asahi"]],
  ["VB", ["vb", "victoriabitter"]],
  ["배달의민족", ["배민", "baemin"]],
  ["세븐일레븐", ["7eleven", "seveneleven"]],
  ["GS25", ["gs25", "지에스25"]],
  ["CU", ["cu", "씨유"]],
  // 클린 파트너 기업 브랜드(partners.ts 가 이 대표 이름으로 기업에 묶는다) — 오비맥주 누리집 브랜드 목록 등 공개 자료 기준
  ["한맥", ["hanmac"]],
  ["OB라거", ["oblager", "오비라거", "ob"]],
  ["필굿", ["filgood", "feelgood"]],
  ["스텔라 아르투아", ["스텔라", "stella", "stellaartois"]],
  ["호가든", ["hoegaarden"]],
  ["코로나", ["corona", "coronaextra", "코로나엑스트라"]],
  ["미켈롭 울트라", ["미켈롭", "michelob", "michelobultra"]],
  ["구스아일랜드", ["gooseisland"]],
  ["레페", ["leffe"]],
  ["하얼빈", ["harbin"]],
  ["카프리", ["cafri"]],
  ["산토리", ["suntory", "산토리프리미엄몰트", "산토리더프리미엄몰트", "thepremiummalts", "premiummalts"]],
  ["필라이트", ["filite"]],
  ["일품진로", ["ilpoomjinro"]],
  ["에이슬", ["자몽에이슬", "청포도에이슬", "자두에이슬", "딸기에이슬"]],
  ["이슬톡톡", ["isultoktok"]],
  ["진로토닉워터", ["진로토닉", "jinrotonic", "jinrotonicwater"]],
  ["크러시", ["krush"]],
  ["청하", ["chungha"]],
  ["순하리", ["sunhari"]],
  ["칸타타", ["cantata"]],
  ["마운틴듀", ["mountaindew"]],
  ["트레비", ["trevi"]],
  ["밀키스", ["milkis"]],
  ["델몬트", ["delmonte"]],
  ["2%", ["이프로", "2%부족할때", "이프로부족할때"]],
  ["파워에이드", ["powerade"]],
  ["토레타", ["toreta"]],
  ["조지아", ["georgia", "조지아고티카", "georgiagotica"]],
  ["미닛메이드", ["minutemaid"]],
  ["닥터페퍼", ["drpepper"]],
  ["씨그램", ["seagram", "seagrams"]],
  ["데미소다", ["demisoda"]],
  ["오로나민C", ["oronaminc", "오로나민"]],
  ["나랑드사이다", ["나랑드", "narangd", "narangdcider"]],
  ["오란씨", ["oranc"]],
  ["디스", ["디스플러스"]],
  ["보헴", ["bohem", "보헴시가"]],
  ["더원", ["theone"]],
  ["릴", ["lil", "릴하이브리드", "lilhybrid"]],
  ["팔리아멘트", ["parliament"]],
  ["아이코스", ["iqos"]],
  ["테리아", ["terea"]],
  ["켄트", ["kent"]],
  ["보그", ["vogue"]],
  ["글로", ["glo"]],
  ["럭키스트라이크", ["luckystrike"]],
  ["메비우스", ["mevius"]],
  ["카멜", ["camel"]],
  ["플룸", ["ploom"]],
  ["맥심", ["maxim", "맥심커피"]],
  ["쿠팡이츠", ["coupangeats"]],
  ["이마트24", ["emart24"]],
  ["유어스", ["youus"]],
  ["카페25", ["cafe25"]],
  ["헤이루", ["heyroo"]],
];
const ALIAS: Record<string, string> = {};
for (const [name, more] of NAMES) for (const a of [name, ...more]) ALIAS[brandKey(a)] = name;

/** 대표 이름. 비었거나 '없음' 같은 말이면 null */
export function canonBrand(raw: string | null | undefined): string | null {
  const s = raw?.trim();
  if (!s || /^(null|none|unknown|없음|모름|알수없음)$/i.test(s)) return null;
  const k = brandKey(s);
  if (!k) return null;
  return ALIAS[k] ?? s.slice(0, 30);
}
