// 줍깨비(도감 캐릭터) — 밤거리에 버려진 쓰레기가 도깨비가 된 '줍깨비'를 품목마다 한 마리씩 + 진화 모습을 그린다(Gemini 이미지).
//   pnpm kkaebi                없는 그림만(기본 → 진화 순)
//   pnpm kkaebi <id…>          골라서 새로(기본 id 는 bottle_soju, 진화는 bottle_soju_2)
//   pnpm kkaebi evo            진화 모습만 전부 새로 · pnpm kkaebi guide_kkaebi  도깨비 대장 새로
//   pnpm kkaebi webp           원본 PNG 로 webp 만 다시
// 도깨비 대장(2026-12-01): 뿔·징 박힌 방망이는 일본 오니에서 온 모습이라는 지적(뉴시스 2026.7.4., 국립민속박물관 전시)이 있어 패랭이 · 민 나무 방망이로. 옛 그림은 ../video/kkaebi_raw/old/
// 그림체: 1990년대 후반 포켓몬 TV 애니메이션 화풍(셀화). 화풍만 따르고 캐릭터는 모두 새로 만든다 — 실제 포켓몬·등장인물을 닮게 하지 않고, 공식 그림을 참고 그림으로 넣지 않는다.
// 기준 그림 = 사용자가 고른 시안(쏘깨비 · 꽁깨비 · 캔깨비, ../video/kkaebi_raw/anchor/). 기본 모습은 기준 그림 3장을 참고로, 진화 모습은 그 캐릭터의 기본 그림을 참고로 그린다.
// 출력: public/kkaebi/{id}.webp · {id}_2.webp · guide_kkaebi.webp (512px, 흰 배경을 지운 투명 webp — scripts/kkaebi-cutout.py) — 원본 PNG 는 ../video/kkaebi_raw/ (git 제외)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { loadEnvConfig } from "@next/env";
import { KKAEBI } from "../src/lib/kkaebi";

const APP = process.cwd();
const ROOT = path.resolve(APP, "..");
loadEnvConfig(ROOT, false, { info: () => {}, error: console.error });
const KEY = process.env.GEMINI_API_KEY;
const MODEL = process.env.KKAEBI_MODEL || "gemini-3-pro-image";
const RAW = path.join(ROOT, "video", "kkaebi_raw");
const ANCHOR = path.join(RAW, "anchor");
const OUT = path.join(APP, "public", "kkaebi");
const raw = (id: string) => path.join(RAW, `${id}.png`);
const ANCHORS = ["bottle_soju", "cigarette_butt", "can_beer"];
const GUIDE = "guide_kkaebi";
const CONCURRENCY = 2;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const STYLE_NAME =
  "Art style: the nostalgic art style of the late-1990s Pokémon TV anime, drawn as an official character model sheet; " +
  "the character itself is new and must not look like any existing Pokémon or Pokémon character. ";
const STYLE_SAFE = "Art style: late-1990s Japanese TV anime for kids (monster-collecting adventure series), drawn as an official character model sheet. ";
const STYLE =
  "Hand-drawn 2D cel animation look: clean black outlines of even, medium weight; flat cel colors with exactly one hard-edged darker shadow tone and one small white highlight; " +
  "bright, clean, slightly pastel colors from a limited palette. No watercolor, no paper texture, no gradients, no painterly brushwork, no 3D render. " +
  "Single character, full body, three-quarter view, centered with generous margin, on a plain pure white (#FFFFFF) background, at most a small flat shadow under the feet. " +
  "Absolutely no text, letters, numbers, logos, labels or brand marks anywhere. " +
  "Effects such as sparks, fire, water, fizz or smoke stay close to the character and never touch the image edges; the white background stays clean around it. ";
const FAMILY =
  "The character is a 'Jupkkaebi': a small Korean dokkaebi (folk goblin) spirit born at night from a piece of litter discarded on a city street. " +
  "Its body IS the discarded object, keeping the object's real shape and proportions so it is recognizable at a glance, with a cute expressive cartoon face on it, " +
  "short stubby arms and legs, and one or two small stubby horns (the family trait). Do not turn it into an animal; at most one small creature touch such as a tiny tail. " +
  "Simple design with few inner lines; simple anime eyes (black ovals with a white catchlight); no sharp teeth, no claws. Give it a strong, distinct personality: ";

/** 품목별 생김새·표정·자세(기본) · 진화 모습 — 이름·성격은 src/lib/kkaebi.ts */
const LOOK: Record<string, { base: string; evo: string }> = {
  can_beer: {
    base: "a slightly dented aluminum beer can, plain gold and silver; the pull-tab ring stands up on top beside one stubby horn; fluffy white beer foam bubbles out like a big beard. Proud cheeky grin with determined eyebrows, flexing both tiny arms like a strongman.",
    evo: "a tall 500 ml can with armor-like ridged bands, a huge lion-like mane of white foam, two bigger horns, a short cape of foam; a dignified but friendly general standing tall with fists on hips.",
  },
  can_soda: {
    base: "a bright turquoise-and-white plain soda can with a bent straw sticking out like an antenna, fizzy bubbles popping around it. Laughing so hard its eyes squeeze shut, mid-hiccup with a bubble popping from its mouth, bouncing in the air.",
    evo: "a bigger can wearing a crown of rising fizzy bubbles and a cape of foam droplets, sparkling eyes, shouting with joy, arms spread as fizz bursts all around.",
  },
  can_coffee: {
    base: "a short slim brown coffee can with a little curl of steam on top. Exhausted: heavy dark circles under big eyes it forces wide open, a tiny yawn, wobbling while propping its head up with one hand.",
    evo: "a taller, fully awake coffee can with a long beard of coffee steam, eyes half-closed in serene focus, floating cross-legged in meditation with a soft glow.",
  },
  energy_drink: {
    base: "a tall slim neon-green and black can with a zigzag lightning pattern, a hair of tiny crackling sparks. Hyper: wide crazy grin, star-shaped sparkling eyes, sprinting in place with blurred legs.",
    evo: "a bigger, sturdier can with a mane of lightning bolts, sharp determined eyes, mid-dash with electric trails behind it, one fist forward.",
  },
  pet_water: {
    base: "a clear, label-less plastic water bottle with a blue cap, water sloshing inside its belly. Gentle calm smile, clear sparkling eyes, standing politely with hands clasped, a single water drop on its head.",
    evo: "a larger crystal-clear bottle with a tiny fish swimming inside, a halo of floating water droplets, wise peaceful eyes, holding a staff made of flowing water.",
  },
  pet_soda: {
    base: "a round green plastic soda bottle with a plain band and a tight cap, puffed up with pressure. Angry pout with puffed cheeks, about to burst, fizz hissing from its cap, stomping its feet.",
    evo: "a big swollen bottle with a geyser of fizz shooting up from its cap like a crown, a furious but funny face, arms raised as if erupting.",
  },
  pet_tea: {
    base: "an amber-brown plastic tea bottle with a plain label band. Totally relaxed: content half-moon eyes, sitting cross-legged and sipping from a tiny cup.",
    evo: "a taller tea bottle wearing a small traditional Korean scholar's hat, long eyebrows made of tea leaves, calmly pouring tea from a tiny teapot with dignity.",
  },
  makgeolli: {
    base: "a white plastic makgeolli (rice wine) bottle with a green cap and milky cloudy liquid inside. Merry: eyes curved in laughter, flushed cheeks, doing a cheerful Korean shoulder dance with one arm up.",
    evo: "a big makgeolli bottle as a stately nobleman wearing a black traditional gat hat and a long white mustache, holding a wide drinking bowl, dancing a proud, joyful dance.",
  },
  bottle_soju: {
    base: "a small green glass soju bottle without a label, a silver screw cap on its head with stubby horns, a tiny tail. Tipsy and happy with pink cheeks, waddling with arms raised.",
    evo: "a taller green bottle with a red sash tied around its neck and the cap tilted like a hat, swaying in a playful drunken kung-fu stance, one eye winking, cheeks flushed.",
  },
  bottle_beer: {
    base: "a brown glass beer bottle without a label and with a crimped metal cap. A boastful show-off: chest puffed out, nose in the air, smug closed-eye grin, both thumbs pointing at itself.",
    evo: "a bigger bottle with a puffed-up chest, a cape of foam and a crown made of bottle caps, laughing loudly with mouth wide open, hands on hips.",
  },
  bottle_glass_other: {
    base: "a slender clear glass bottle (like a sauce or wine bottle) without a label, catching the light. Prim and elegant: eyes closed with a dainty smile, tiptoeing carefully as if afraid to break.",
    evo: "a taller crystal-clear bottle as a graceful fairy, refracting little rainbows, with flowing ribbon-like sleeves of light, floating gracefully.",
  },
  hangover_drink: {
    base: "a small brown glass health-drink bottle with a gold cap and no label. Dizzy: spiral swirling eyes, wobbly mouth, a sweat drop, staggering and about to tip over.",
    evo: "a sturdy brown bottle with its golden cap worn like a helmet, bright clear eyes, flexing proudly inside a glowing aura of vitality.",
  },
  cup_plastic: {
    base: "a clear plastic takeaway cup with a flat lid and a little melted ice inside. Chatty: mouth wide open mid-sentence, bright eyes, gesturing with both hands as if telling a story.",
    evo: "a giant extra-large clear cup with an ice-cube crown and a swirling drink inside, a big happy laugh, arms spread wide.",
  },
  cup_paper: {
    base: "a plain white paper cup with a coffee stain like a blush on its cheek, the rim slightly crumpled. Shy gentle smile, looking aside, hugging itself.",
    evo: "a dignified gentleman made of a paper cup wearing a tall hat of stacked paper cups and a neat little mustache, holding a saucer, bowing slightly with a warm polite smile.",
  },
  lid_straw: {
    base: "a dome-shaped plastic cup lid with a bendy straw sticking out as its mouth. Playful wink, cheekily sucking on the straw, crouching as if about to squirt a drop.",
    evo: "a larger dome lid with several straws sticking up like horns, blowing a big stream of bubbles through one straw, mischievous grin.",
  },
  ice_cup: {
    base: "a convenience-store clear plastic cup full of ice cubes. Shivering with chattering teeth and frosty breath puffs, hugging itself to keep warm.",
    evo: "an ice cup clad in ice armor with an icicle crown, breathing a swirl of snowflakes, cool confident eyes, arms crossed.",
  },
  snack_wrapper: {
    base: "a crinkly, puffed-up metallic snack bag in plain bright colors, crumbs around its mouth. Giggling mischievously while sneakily munching a chip.",
    evo: "a huge over-inflated snack bag floating like a balloon with only one tiny chip inside, laughing smugly with puffed cheeks.",
  },
  candy_wrapper: {
    base: "a colorful twisted candy wrapper whose twisted ends flutter like little wings or a bow. Cute and charming: one eye winking, tongue out, hopping with a heart pose.",
    evo: "a sweet fairy wearing a flowing dress made of colorful candy wrappers, holding a lollipop wand, sparkles around, sweet smile.",
  },
  vinyl_bag: {
    base: "a white plastic shopping bag floating in the air like a little ghost, its two handles like ears. Dreamy, spaced-out blank look, drifting on the wind.",
    evo: "a big billowing plastic bag summoning a small whirlwind around itself, handles spread like wings, playful but powerful grin.",
  },
  pouch_drink: {
    base: "a squishy jelly drink pouch with a spout cap on top. Cheeky squeezed face, squishing itself so jelly squirts out of the spout.",
    evo: "a bigger, wobbly, bouncy jelly pouch bouncing high in the air, laughing, with jelly drops flying around.",
  },
  cigarette_butt: {
    base: "a cigarette butt: orange cork-patterned filter at the back, white paper at the front, a fluffy grey ash mohawk with small horns, wisps of smoke from its nose. Bored half-lidded eyes, sighing smoke, lying lazily.",
    evo: "a longer cigarette-butt sage sitting on a cloud of grey smoke, a long ash beard, smoke curling around it like a robe, sly knowing smile.",
  },
  cigarette_pack: {
    base: "a crumpled rectangular cigarette pack in plain colors whose flip-top lid opens like a mouth. Grumpy and complaining, frowning, stomping with arms crossed.",
    evo: "a boxy general with square armor plates, the flip lid worn like a helmet visor, stern but heroic, holding a square shield.",
  },
  e_cigarette: {
    base: "a small sleek plain e-cigarette device with a glowing LED strip as its eyes, a used heat stick beside it like a tail. Glitchy and surprised, crackling with tiny static sparks.",
    evo: "a fully charged device sage with full battery bars glowing on its chest, a halo of vapor clouds, calm confident face, levitating.",
  },
  lighter: {
    base: "a cheap plastic disposable lighter in a plain color with a flame as its hair. Hot-tempered: yelling angrily with eyebrows of fire, stomping with tiny fists.",
    evo: "a fierce fire demon king: a bigger lighter body with a roaring flame mane, fiery horns and a cape of flame, dramatic pose, cool smirk.",
  },
  delivery_container: {
    base: "a black plastic food delivery container whose clear lid opens like a mouth, sauce smudges on its cheeks. Hungry and drooling with sparkling eyes, patting its belly.",
    evo: "a tower of stacked delivery containers forming a big round body, lid wide open in a huge happy laugh, holding chopsticks.",
  },
  food_box: {
    base: "a flat cardboard fried-chicken or pizza box with grease spots, its lid flapping like a mouth. Full and satisfied, contented grin, leaning back and rubbing its tummy.",
    evo: "a big sturdy box general with grease-spot camouflage and the lid folded like a captain's hat, saluting proudly.",
  },
  skewer_chopsticks: {
    base: "a pair of disposable wooden chopsticks as its two legs, joined at the top into a small wooden head, holding a wooden skewer like a sword. Brave and focused, in a fencing stance.",
    evo: "a taller wooden swordsman with a cloth headband, wielding two long skewers like twin swords, heroic stance.",
  },
  tissue: {
    base: "a crumpled white tissue. Teary and sniffling, about to cry, wiping one eye.",
    evo: "a fluffy cloud fairy: the tissue unfolded into soft cloud-like layers, floating gently with a peaceful happy smile.",
  },
  receipt_flyer: {
    base: "a long receipt curled up into a spiral body, with faint grey lines and no readable text. Timid and trembling with a nervous sweat drop, peeking out of its own roll.",
    evo: "a big paper creature with wings made of many flapping flyers (no readable text), shouting through a rolled-paper megaphone, confident.",
  },
  bottle_cap: {
    base: "a small round metal bottle cap with crimped edges like a gear rim. Excited and gleeful, rolling like a wheel.",
    evo: "a bigger shiny bottle cap with a shield-like metal rim, rolling fast like a wheel with speed lines, determined grin.",
  },
  mask: {
    base: "a white disposable face mask whose ear loops look like ears. Shy and blushing, hiding its face behind its tiny hands, peeking out.",
    evo: "a confident masked hero: the mask folded into a cool hero mask, ear loops flowing like a scarf, standing heroically with fists on hips.",
  },
  hot_pack: {
    base: "a soft, puffy rectangular disposable hand-warmer pouch in plain warm orange with a quilted texture, with wisps of warm steam; the pouch itself is the body (NOT a cat or any animal). Sleepy and cozy, smiling with eyes closed, tiny arms hugging a little pillow.",
    evo: "a big hand-warmer body like a heated blanket as a warm old nobleman with long white eyebrows, steam rising, relaxing on a warm floor with a satisfied face.",
  },
};

const GUIDE_PROMPT =
  "Draw the guide character as a human character of the same anime, with the bright, determined energy of a classic 90s kids' anime boy hero, but with his own original look: " +
  "the dokkaebi chief who has taken human form and looks after the Jupkkaebi. A cheerful young man with messy dark bangs under a traditional Korean paeraengi hat (bobusang peddler's hat: tall rounded crown and short brim of split bamboo, " +
  "a big white cotton ball on each side, cord under the chin), a lime-green volunteer vest over a traditional hanbok jacket, a short chunky knotted wooden club carved from a tree branch over his shoulder (plain wood, hemp-wrapped handle; not a baseball bat), " +
  "big confident grin, one fist pumped, heroic pose. No horns, no fangs, no tiger skin, no spikes or studs on the club (it must not look like a Japanese oni). ";
/** 대장 그림에서 선에 둘러싸인 바탕 자리(512px) — 다리 사이 · 오른팔과 몸 사이 */
const GUIDE_HOLES = "#263,430;338,175";

type Part = {
  text?: string;
  inlineData?: { mimeType: string; data: string };
  inline_data?: { mime_type: string; data: string };
};
const img = (file: string): Part => ({ inlineData: { mimeType: "image/png", data: readFileSync(file).toString("base64") } });

/** 앞 2번은 화풍 이름을 넣고, 막히면(PROHIBITED_CONTENT 등) 이름 없는 화풍 설명으로 2번 더. 요청 한도(429)는 기다렸다 다시(횟수에 안 셈) */
async function gen(refs: Part[], body: (style: string) => string): Promise<Buffer> {
  let limited = 0;
  for (let attempt = 1; ; attempt++) {
    const style = attempt <= 2 ? STYLE_NAME : STYLE_SAFE;
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": KEY! },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [...refs, { text: body(style) }] }],
          generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "1:1" } },
        }),
        signal: AbortSignal.timeout(180_000),
      });
      if (res.status === 429 && limited < 8) {
        limited++;
        attempt--;
        console.log(`    요청 한도 — ${20 * limited}초 기다림`);
        await sleep(20_000 * limited);
        continue;
      }
      if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const json = await res.json();
      const out: Part[] = json?.candidates?.[0]?.content?.parts ?? [];
      const hit = out.find((p) => p.inlineData?.data || p.inline_data?.data);
      const data = hit?.inlineData?.data ?? hit?.inline_data?.data;
      if (!data) throw new Error(`이미지 없음: ${JSON.stringify(json).slice(0, 160)}`);
      return Buffer.from(data, "base64");
    } catch (e) {
      if (attempt >= 4) throw e;
      console.log(`    다시 시도(${attempt}): ${(e as Error).message.slice(0, 110)}`);
    }
  }
}

function baseJob(id: string) {
  const refs = ANCHORS.map((a) => img(path.join(ANCHOR, `${a}.png`)));
  return gen(
    refs,
    (style) =>
      "The three attached images are characters from the same set: match their art style exactly (line weight, flat cel coloring with one shadow tone, palette brightness, " +
      "eye style, white background, framing and size) and the way they keep the object's real shape with a face and tiny limbs. Draw a new, different character from the same set. " +
      style + STYLE + FAMILY + "its body is " + LOOK[id].base,
  );
}

/** 도깨비 대장(안내 캐릭터) — 기준 그림을 참고로 같은 화풍의 사람 캐릭터 */
function guideJob() {
  return gen(
    ANCHORS.map((a) => img(path.join(ANCHOR, `${a}.png`))),
    (style) => "The attached images show the art style of this character set: match it exactly. " + style + STYLE + GUIDE_PROMPT,
  );
}

function evoJob(id: string) {
  return gen(
    [img(raw(id))],
    (style) =>
      "The attached image is a character from this set. Draw its evolved form: the same character grown up and clearly recognizable (same object, same colors, horns and face), " +
      "but bigger, more confident and cooler, with more developed features. Keep exactly the same art style, line weight, coloring, white background and framing. " +
      style + STYLE + "Evolved form: " + LOOK[id].evo,
  );
}

/** 원본 PNG → 흰 배경을 지운 512px webp(한 번에 여러 장) */
function webp(files: string[]) {
  mkdirSync(OUT, { recursive: true });
  const have = files.filter((f) => existsSync(raw(f)));
  if (!have.length) return;
  execFileSync("python", ["-I", path.join(APP, "scripts", "kkaebi-cutout.py"), ...have.flatMap((f) => [raw(f), path.join(OUT, `${f}.webp`) + (f === GUIDE ? GUIDE_HOLES : "")])], { stdio: "inherit" });
  if (have.length > 1) console.log(`webp ${have.length}장`);
}

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) await fn(items[i++]); }));
}

async function main() {
  mkdirSync(RAW, { recursive: true });
  const ids = Object.keys(KKAEBI);
  for (const id of ids) if (!LOOK[id]) throw new Error(`생김새 없음: ${id}`);
  const all = [...ids, ...ids.map((id) => `${id}_2`), GUIDE];
  const args = process.argv.slice(2);
  if (args[0] === "webp") return webp(all);
  if (!KEY) throw new Error("GEMINI_API_KEY 없음(Windows 사용자 환경변수)");
  for (const a of ANCHORS) if (!existsSync(path.join(ANCHOR, `${a}.png`))) throw new Error(`기준 그림 없음: anchor/${a}.png`);

  let todo: string[];
  if (args[0] === "evo") todo = ids.map((id) => `${id}_2`);
  else if (args.length) todo = args;
  else todo = all.filter((f) => f !== GUIDE && !existsSync(raw(f)));
  for (const f of todo) if (!all.includes(f)) throw new Error(`모르는 그림: ${f}`);
  if (todo.includes(GUIDE)) {
    writeFileSync(raw(GUIDE), await guideJob());
    webp([GUIDE]);
    console.log(`  안내 ${GUIDE} 완료`);
  }
  const bases = todo.filter((f) => !f.endsWith("_2") && f !== GUIDE);
  const evos = todo.filter((f) => f.endsWith("_2"));
  console.log(`줍깨비 기본 ${bases.length} · 진화 ${evos.length} · ${MODEL}`);
  const failed: string[] = [];
  const run = (label: string, job: (id: string) => Promise<Buffer>) => async (f: string) => {
    const id = f.replace(/_2$/, "");
    const t0 = Date.now();
    try {
      writeFileSync(raw(f), await job(id));
      webp([f]);
      console.log(`  ${label} ${f} ${KKAEBI[id]?.name}${f.endsWith("_2") ? "→" + KKAEBI[id].evo : ""} (${((Date.now() - t0) / 1000).toFixed(0)}초)`);
    } catch (e) {
      failed.push(f);
      console.log(`  실패 ${f}: ${(e as Error).message.slice(0, 160)}`);
    }
  };
  await pool(bases, CONCURRENCY, run("기본", baseJob));
  await pool(evos.filter((f) => existsSync(raw(f.replace(/_2$/, "")))), CONCURRENCY, run("진화", evoJob));
  if (failed.length) {
    console.log(`실패 ${failed.length}: ${failed.join(" ")}`);
    process.exit(1);
  }
  console.log("완료");
}

main().catch((e) => {
  console.error(e?.message ?? e);
  process.exit(1);
});
