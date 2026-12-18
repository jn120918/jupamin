// 본선 시연 영상 v2(2분 안, 1920×1080, 소리) — 운영 주소에서 레이드 한 판을 실제로 돌리며 네 부분을 보여 준다.
//   pnpm tsx scripts/record-film.ts [주소]      녹화(기본 https://jupamin.vercel.app). 운영 DB 에 기록이 남는다(아래).
//   pnpm tsx scripts/record-film.ts --check    준비물·시각 점검 + 틀 그림·합치기 시험만(운영 주소에 접속하지 않음, DB 에 아무것도 안 남음)
// 왼쪽 큰 화면(운영 콘솔 · 전광판 · 상인 · 기업 · 구청)과 오른쪽 청년 휴대폰은 모두 운영 앱을 그대로 띄운 것. AI 인식 · 사례금 · 쿠폰 · AI 브리핑은 실제 서버가 처리한다.
// 카메라 자리에는 준비한 사진을 흔들어 보여 준다(getUserMedia 를 캔버스로 바꿈). 기업과 상표는 앱이 가상 이름으로 보여 준다(AI 는 사진 속 실제 상표를 읽고 화면에만 가상 이름). 캔 사진은 생성형 AI 로 만든 가상 캔(반짝콜라)이고, 앱이 반짝콜라를 반짝음료 상표로 읽어 사례금이 붙는다. 판마다 구도를 조금씩 바꾼다: 같은 캔 사진이 48시간 안에 또 오면 서버가 사례금을 빼서.
// 소리는 앱이 그 순간 실제로 낸 효과음을 같은 시각에 넣는다. 화면이 무거우면 화면 녹화가 프레임을 1~2초 늦게 넘겨서, 화면 아래 띠에 그린 시각표로 프레임 시각을 고친다(띠는 영상에서 덮음). AI 를 기다리는 긴 시간은 영상에서 줄이고(화면 아래 '기다린 N초는 줄였어요'), 그래도 2분을 넘으면 전체를 조금 빠르게.
// 출력: ../video/줍파민_시연_v2.mp4 (+ _poster.png, _sheet.png) — git 제외. 옛 영상은 그대로 둔다.
//
// 운영 DB 에 남는 것(한 번 돌릴 때):
//   레이드 1판('건대 금요일 밤 클린 레이드', 10분, 녹화가 끝나면 바로 종료 → 심사위원이 여는 /stage 의 최근 레이드가 됨)
//   익명 참여자 4명(청년 1 + 화면 밖 관람객 3, 앱이 안에서 1인 크루를 만듦) · 줍기 5건(청년 캔·컵, 관람객 소주병·맥주 캔·라이터)과 사진 5장(비공개 저장소)
//   진짜 수거함 QR 인증 4번(B02 · B03 · B04 · B01, 체험 수거함 아님) · 사례금 1건(반짝음료 본가 +15P, 후원 예산에서 300원) · 쿠폰 1장(S03 골목끝 호프 1,000원 할인, 받고 바로 사용 처리)
//   AI 인식 호출 기록(api_calls) 5줄 안팎. AI 브리핑 2번(기업 · 구청)은 DB 에 남지 않음.
// 막는 때: 한국 시각 06:50~13:00(이웃 기부 미션 07:00~13:00 에 기록이 섞이지 않게), 진행 중인 레이드가 있을 때.
//
// 장면(목표 초 · 머리 · 자막 / 아래 줄) — 합계 1분 50초 안팎
//  0:00  여는 카드 '서울의 밤을 줍는 도파민'
//  ① 0:03 운영 콘솔 이름 · 10분 · 레이드 시작  1/4 주최사 · 주최사가 레이드를 열어요 / 이름과 시간만 정하면 시작
//    0:08 전광판 켜짐(남은 시간이 흐름)       무대 전광판이 바로 켜져요 / 남은 시간, 치울 골목 네 곳, 실시간 순위
//       (운영 콘솔은 맨 위만: 추천 시각 카드와 최근 레이드 표, 시작 뒤 진행 카드는 앱 글에 '크루'·'테스트'가 있어 보이지 않게)
//  ② 0:17 QR 입장(내 별명)                  2/4 청년 · 청년이 줍고, 쿠폰을 받아요 / QR을 찍으면 설치도 가입도 없이 바로 시작
//    0:20 반딧불 맵                          어느 골목이 지저분한지 지도로 봐요 / 서울 열린데이터로 만든 쓰레기 위험 지도
//    0:23 칸 → [수배서 펼치기][참여 기업 (N)] 골목을 누르면 수배서와 참여 기업 / 기업이 자기 제품 쓰레기에 사례금을 걸어 둬요
//    0:29 호리병 던지기 → AI 인식            호리병을 던지면 사진이 찍혀요 → AI가 알아봤어요: 탄산음료 캔 / 반짝음료 제품이라 사례금 +15P
//    0:38 컵 하나 더                         컵도 하나 더 / 점수는 수거함에 넣어야 들어와요
//    0:44 진짜 수거함 QR → 뚝딱 · 본가로 귀가  수거함에 넣고 QR을 찍어요 / 넣은 것만 점수와 사례금이 돼요
//    0:49 맵 반딧불 + 전광판 정화 완료 · 순위  골목이 반딧불처럼 켜져요 / 전광판 순위에도 바로 올라가요
//    0:53 쿠폰 받기(같은 골목 가게)           포인트로 같은 골목 가게 쿠폰을 받아요 / 방금 치운 골목의 가게가 맨 위에
//    0:58 상인 화면 번호 넣기 → 사용 완료     2/4 상인 · 가게가 번호를 넣으면 사용 끝 / 쿠폰 값은 기업 후원 예산에서 가게로 정산돼요
//  ③ 1:02 /partner → 반짝음료(가상 기업)     3/4 기업 · 기업은 리포트와 AI로 확인해요 / 시연용 가상 기업 반짝음료 계정으로 들어가요
//    1:05 클린 파트너 리포트 · 지도          우리 포장재가 어디서 얼마나 나왔는지 / 회수한 자사 포장재 N개, 골목 구역마다 지도로
//    1:11 미션 1 사례금 내역                 미션 1. 자사 쓰레기 회수 후원 / 방금 넣은 캔이 사례금 내역 맨 위에
//    1:16 미션 2 이웃 기부                   미션 2. 이웃 기부 / 오늘 7시~13시, 정화한 만큼 기부가 늘어요(예시)
//    1:19 AI에게 직접 묻기 → 답              궁금한 건 AI에게 바로 물어요 / 이 화면 숫자만 보내요. 사진과 위치는 보내지 않아요
//  ④ 1:30 구청 화면 핵심 숫자                4/4 구청 · 구청은 어디를 먼저 치울지 봐요 / 수거한 쓰레기 N개, 골목 가게 쿠폰 N장
//    1:34 출동 계획(지도 · 출동 시각 · 동선)  HH:MM 출동, 동선 N곳 Nm / 위험 지도와 인파 예측으로 시각과 길을 정해요
//    1:39 AI 주간 보고서 초안                주간 보고서 초안도 AI가 써요 / 숫자는 화면과 맞춰 보고 고쳐 쓰면 돼요
//  1:46  닫는 카드 '버리던 청년이 줍고, 보상은 기업과 구청이 내요. 주운 만큼 골목 가게 쿠폰이 되고, 치운 골목은 반딧불처럼 켜져요.'
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { chromium, type Browser, type Frame, type Page } from "@playwright/test";

const APP = process.cwd();
const ROOT = path.resolve(APP, "..");
loadEnvConfig(ROOT, false, { info: () => {}, error: console.error });
const CHECK = process.argv.includes("--check");
const BASE = (process.argv.slice(2).find((a) => !a.startsWith("--")) || "https://jupamin.vercel.app").replace(/\/$/, "");
const PASS = process.env.ADMIN_PASSCODE || "";
const OUT = path.join(ROOT, "video", "줍파민_시연_v6.mp4");
const TMP = path.join(os.tmpdir(), "jupamin-film");
const FIX = (f: string) => path.join(APP, "tests", "fixtures", f);
type Bin = { id: string; path: string; label: string };
const bins: Bin[] = (() => {
  try {
    return JSON.parse(readFileSync(path.join(ROOT, "bins", "bins.local.json"), "utf8")).bins as Bin[];
  } catch {
    return []; // --check 가 '없음'으로 알린다
  }
})();
const bin = (id: string) => {
  const b = bins.find((x) => x.id === id);
  if (!b) throw new Error(`수거함 ${id} 없음(bins/bins.local.json)`);
  return b;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const b64 = (f: string) => readFileSync(f).toString("base64");
const font = (file: string, family: string, fmt: string) => `@font-face{font-family:${family};src:url(data:font/${fmt};base64,${b64(path.join(APP, "src", "fonts", file))}) format("${fmt}")}`;
const RAID_NAME = "건대 금요일 밤 클린 레이드";
const YOUTH_BIN = "B02"; // 아차산로33길 — 쿠폰 가게 S03 과 같은 골목
const SHOP = "S03";
const CAMS = { can: FIX("recognize/can_banjjak.jpg"), cup: FIX("abuse/demo_cup.jpg") }; // 캔: 생성한 가상 캔 반짝콜라(실제 상표 없음)
// 화면 밖 관람객: 레이드가 시작되면 각자 줍고, 청년보다 먼저 수거함에 넣는다(청년이 네 번째 골목을 켜서 전광판 골목 사진이 원래 색으로)
const CROWD = [
  { photo: "recognize/bottle_soju_1.jpg", bin: "B03" },
  { photo: "recognize/can_beer_1.jpg", bin: "B04" },
  { photo: "recognize/lighter_1.jpg", bin: "B01" },
];
const ASK_BRAND = "다음 캠페인은 어느 골목에서, 몇 시에 하면 좋을까요?";
const LIMIT = 119.5; // 영상 길이 상한(초) — 넘으면 FIT 초로 맞춰 조금 빠르게
const FIT = 118;
const BLOCK = [6 * 60 + 50, 13 * 60]; // 한국 시각(분) — 이웃 기부 미션 07:00~13:00 과 그 직전 10분
const kst = () => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
const blocked = () => {
  const [h, m] = kst().split(":").map(Number);
  return h * 60 + m >= BLOCK[0] && h * 60 + m < BLOCK[1];
};
const OPEN = `<div><h2>서울의 밤을<br><em>줍는 도파민</em></h2><p>쓰레기 줍고, 줍깨비 잡고,<br>깜깜한 골목에 불 켜기!</p></div><img src="/hero/gourd.webp">`;
const CLOSE = `<div><h3>버리던 청년이 줍고,<br>보상은 <em>기업과 구청</em>이 내요</h3><p>주운 만큼 골목 가게 쿠폰이 되고,<br>치운 골목은 반딧불처럼 켜져요.</p><p class="t">줍파민 · ${BASE.replace(/^https?:\/\//, "")} · 팀 으라차차</p><p class="s">실제 운영 앱을 녹화했습니다. 기다리는 시간 일부는 줄였고, 카메라 자리에는 준비한 사진을 썼습니다.<br>기록은 시험용이고, 기업·상표와 가게는 시연용 가상입니다(실제 기업과 무관).<br>캔·컵 사진과 음식 사진은 생성형 AI로 만들었습니다.</p></div><img src="/hero/gourd.webp">`;

const HOST = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
${font("Paperlogy-8ExtraBold.woff", "paperlogy", "woff")}
${font("PretendardVariable.woff2", "pretendard", "woff2")}
${font("WantedSans-ExtraBlack.sub.woff", "wanted", "woff")}
*{box-sizing:border-box;margin:0;padding:0}
body{width:1920px;height:1080px;overflow:hidden;background:#0F1522;color:#EEF2F6;font-family:pretendard,sans-serif;letter-spacing:-.015em;word-break:keep-all}
.glow{position:absolute;border-radius:50%;filter:blur(120px);pointer-events:none}
#top{position:absolute;left:48px;right:48px;top:24px;height:46px;display:flex;align-items:center;gap:14px}
#top .dot{width:14px;height:14px;border-radius:50%;background:#D2F54A;box-shadow:0 0 14px rgba(210,245,74,.9)}
#top h1{font-family:paperlogy;font-weight:400;font-size:30px;color:#fff;letter-spacing:-.02em}
.chip{display:inline-flex;align-items:center;height:34px;padding:0 15px;border-radius:99px;font-size:17px;font-weight:700;white-space:nowrap;border:1.5px solid rgba(255,255,255,.28);color:#B4BCCB}
.pan{position:absolute;border-radius:20px;overflow:hidden;border:1.5px solid rgba(255,255,255,.2);background:#0F1522;box-shadow:0 18px 46px rgba(4,7,14,.5);transition:left .7s cubic-bezier(.2,.8,.2,1),top .7s cubic-bezier(.2,.8,.2,1),width .7s cubic-bezier(.2,.8,.2,1),height .7s cubic-bezier(.2,.8,.2,1),opacity .5s}
.pan iframe{position:absolute;left:0;top:0;border:0;transform-origin:0 0;transition:transform .7s cubic-bezier(.2,.8,.2,1);background:#0F1522}
.pan .up{position:absolute;right:14px;bottom:12px;height:46px;padding:0 18px;border-radius:12px;background:#D2F54A;color:#0F1522;font-size:20px;font-weight:800;display:flex;align-items:center;gap:8px;opacity:0;transform:translateY(16px) scale(.8)}
.pan .up b{font-family:wanted;font-weight:400;font-size:26px}
.pan .up.on{animation:up .5s cubic-bezier(.2,1.4,.4,1) both}
@keyframes up{to{opacity:1;transform:none}}
.pan.hit{animation:hit 1.1s ease-out}
@keyframes hit{0%{box-shadow:0 0 0 0 rgba(210,245,74,.9)}100%{box-shadow:0 0 0 26px rgba(210,245,74,0)}}
#phone{position:absolute;left:1452px;top:78px;width:420px;height:810px;border-radius:54px;background:#05070C;border:2px solid #34405C;padding:13px;box-shadow:0 24px 60px rgba(0,0,0,.6)}
#phone div{width:390px;height:780px;border-radius:42px;overflow:hidden;background:#0F1522}
#ph{width:390px;height:780px;border:0}
#roles{position:absolute;left:50%;top:27px;transform:translateX(-50%);display:flex;gap:8px}
#roles span{height:40px;padding:0 20px;border-radius:99px;font-size:19px;font-weight:800;display:flex;align-items:center;color:#8791A4;background:rgba(255,255,255,.06);border:1.5px solid rgba(255,255,255,.12);transition:all .4s}
#roles span.on{background:#D2F54A;color:#0F1522;border-color:#D2F54A}
#phone{transition:transform .7s cubic-bezier(.2,.8,.2,1),opacity .5s}
#phone.off{transform:translateX(540px);opacity:0}
#skip{position:absolute;left:48px;top:870px;height:32px;padding:0 13px;border-radius:9px;background:rgba(255,255,255,.08);color:#B4BCCB;font-size:16px;font-weight:700;display:flex;align-items:center;opacity:0;transition:opacity .3s}
#skip.on{opacity:1}
#clk{position:absolute;left:0;top:1072px;z-index:99}
#finger{position:absolute;z-index:40;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:50%;border:4px solid #fff;background:rgba(255,255,255,.3);opacity:0;pointer-events:none;transition:opacity .2s}
#cap{position:absolute;left:48px;right:48px;top:910px;height:134px;display:flex;border-radius:14px;overflow:hidden}
#cap .head{width:196px;background:#D2F54A;color:#0F1522;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
#cap .head small{font-family:wanted;font-size:24px}
#cap .head b{font-family:paperlogy;font-weight:400;font-size:40px;letter-spacing:-.02em}
#cap .band{flex:1;background:#1A2333;display:flex;align-items:center;padding:0 38px;gap:26px}
#capT{font-family:paperlogy;font-size:42px;color:#fff;letter-spacing:-.02em;line-height:1.1}
#capS{margin-top:9px;font-size:23px;color:#B4BCCB}
#dots{margin-left:auto;display:flex;gap:9px}
#dots svg{width:40px;height:36px}
.fade>div{animation:fade .5s ease-out both}
@keyframes fade{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
#card{position:absolute;inset:0;z-index:60;background:#0F1522;display:grid;grid-template-columns:1fr 760px;align-items:center;padding:0 110px;transition:opacity .7s}
#card.hide{opacity:0;pointer-events:none}
#card h2{font-family:paperlogy;font-weight:400;font-size:128px;line-height:1.05;color:#fff;letter-spacing:-.02em}
#card h2 em,#card h3 em{font-style:normal;color:#D2F54A}
#card h3{font-family:paperlogy;font-weight:400;font-size:72px;line-height:1.18;color:#fff;letter-spacing:-.02em}
#card p{margin-top:30px;font-size:32px;line-height:1.5;color:#B4BCCB}
#card p.t{margin-top:40px;font-size:26px;font-weight:700;color:#EEF2F6}
#card p.s{font-size:20px;color:#8791A4;margin-top:36px;line-height:1.6}
#card img{height:860px;justify-self:center;filter:drop-shadow(0 30px 40px rgba(4,7,14,.7))}
</style></head><body>
<div class="glow" style="left:-200px;top:-240px;width:700px;height:700px;background:rgba(210,245,74,.12)"></div>
<div class="glow" style="right:-160px;bottom:-220px;width:620px;height:620px;background:rgba(255,107,69,.1)"></div>
<div id="top"><span class="dot"></span><h1>줍파민</h1><span class="chip">실제 운영 앱 ${BASE.replace(/^https?:\/\//, "")}</span><span class="chip" style="margin-left:auto">카메라 자리에는 준비한 사진</span><span class="chip">시험 기록, 가상 기업·가게</span></div>
${["stage", "gu", "brand", "shop", "admin"].map((k) => `<div class="pan" id="p_${k}"><iframe id="${k}" src="about:blank"></iframe><span class="up"></span></div>`).join("")}
<div id="phone"><div><iframe id="ph" src="about:blank" allow="camera *; microphone *"></iframe></div></div>
<div id="finger"></div>
<div id="roles"><span data-r="org">주최사</span><span data-r="young">청년</span><span data-r="shop">상인</span><span data-r="brand">기업</span><span data-r="gu">구청</span></div>
<div id="skip"></div>
<div id="cap"><div class="head"><small id="capN"></small><b id="capW"></b></div><div class="band"><div><p id="capT"></p><p id="capS"></p></div><div id="dots"></div></div></div>
<div id="card"></div>
<canvas id="clk" width="800" height="8"></canvas>
<script>
// 틀 크기 = 그 화면이 보이는 창 크기(축소 전). 그래야 앱 안에서 '보이게 스크롤'한 곳이 영상에서도 보인다
const SIZE={stage:[1920,1080],gu:[1440,610],brand:[1440,610],shop:[620,628],admin:[1073,454]};
for(const k in SIZE){const f=document.getElementById(k);f.style.width=SIZE[k][0]+'px';f.style.height=SIZE[k][1]+'px'}
// 배치: [왼쪽, 위, 너비, 높이, 축소, 옮김x, 옮김y]. wide 면 휴대폰을 치우고 큰 화면 하나
const X=48,Y=92;
const MODES={
 admin:{admin:[0,0,1824,772,1.7,0,0],wide:1},
 solo:{stage:[0,0,1370,772,.7135,0,0]},
 shop:{shop:[0,0,748,772,1.2065,0,0],stage:[764,0,606,772,.9,-1210,-100]},
 co:{brand:[0,0,1824,772,1.2667,0,0],wide:1},
 guw:{gu:[0,0,1824,772,1.2667,0,0],wide:1},
};
window.setMode=(m)=>{const M=MODES[m];document.getElementById('phone').classList.toggle('off',!!M.wide);for(const k in SIZE){const p=document.getElementById('p_'+k),c=M[k];if(!c){p.style.opacity=0;p.style.zIndex=0;continue}
 p.style.cssText='opacity:1;z-index:2;left:'+(X+c[0])+'px;top:'+(Y+c[1])+'px;width:'+c[2]+'px;height:'+c[3]+'px';
 document.getElementById(k).style.transform='scale('+c[4]+') translate('+c[5]+'px,'+c[6]+'px)'}};
window.cap=(n,w,t,s)=>{const b=document.querySelector('#cap .band');b.classList.remove('fade');void b.offsetWidth;b.classList.add('fade');
 const lit=Math.abs(n);capN.textContent=n>0?n+' / 4':'';capW.textContent=w;capT.textContent=t;capS.textContent=s;
 dots.innerHTML=[1,2,3,4].map(i=>'<svg viewBox="0 0 40 36"><polygon points="10,1 30,1 39,18 30,35 10,35 1,18" fill="'+(i<=lit?'#D2F54A':'none')+'" stroke="'+(i<=lit?'#D2F54A':'#4A5878')+'" stroke-width="2"/></svg>').join('')};
window.up=(k,html)=>{const p=document.getElementById('p_'+k),u=p.querySelector('.up');u.classList.remove('on');void u.offsetWidth;u.innerHTML=html;if(html){u.classList.add('on');p.classList.remove('hit');void p.offsetWidth;p.classList.add('hit')}};
window.role=(...r)=>document.querySelectorAll('#roles span').forEach(e=>e.classList.toggle('on',r.includes(e.dataset.r)));
window.skip=(t)=>{const e=document.getElementById('skip');e.textContent=t;e.classList.add('on');clearTimeout(window.__sk);window.__sk=setTimeout(()=>e.classList.remove('on'),2600)};
window.card=(h)=>{const c=document.getElementById('card');if(h){c.innerHTML=h;c.classList.remove('hide')}else c.classList.add('hide')};
window.finger=(x,y,o)=>{const f=document.getElementById('finger');f.style.left=x+'px';f.style.top=y+'px';f.style.opacity=o};
// 시각표: 화면을 그릴 때마다 아래 띠(800×8)에 Date.now() 를 25비트(칸 32px, 흰=1)로 — 영상에서 프레임 시각을 이것으로 읽고 띠는 바로 위 8줄로 덮는다
(()=>{const c=document.getElementById('clk').getContext('2d');(function f(){const v=Date.now()%33554432;for(let i=0;i<25;i++){c.fillStyle=(v>>i)&1?'#fff':'#000';c.fillRect(i*32,0,32,8)}requestAnimationFrame(f)})()})();
window.__cams={};window.__camKey='can';window.__camFrame={z:1.2,x:0,y:0,r:0};window.__sfx=[];
</script></body></html>`;

// 모든 프레임: 운영 암호(운영 콘솔 · 상인 화면) · 카메라 자리에 준비한 사진(판마다 구도 __camFrame) · 앱이 낸 소리 기록
const INIT = `(() => {
  try { sessionStorage.setItem("jupamin-admin", ${JSON.stringify(PASS)}) } catch {}
  const top = window.top;
  window.print = () => { top.__printed = (top.__printed || 0) + 1; };
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => {
    await new Promise((r) => setTimeout(r, 350));
    const c = document.createElement("canvas"); c.width = 960; c.height = 1280; const x = c.getContext("2d"); const t0 = performance.now();
    const s = c.captureStream(30); const tr = s.getVideoTracks()[0];
    const draw = () => { if (tr.readyState !== "live") return; const im = top.__cams[top.__camKey]; const F = top.__camFrame; const t = (performance.now() - t0) / 1000;
      if (im) { const k = Math.max(960 / im.naturalWidth, 1280 / im.naturalHeight) * F.z * (1.06 + 0.012 * Math.sin(t * 1.3)); const w = im.naturalWidth * k, h = im.naturalHeight * k; x.save(); x.translate(480 + F.x + 9 * Math.sin(t * 1.7), 640 + F.y + 8 * Math.cos(t * 1.1)); x.rotate(F.r + 0.008 * Math.sin(t * 0.9)); x.drawImage(im, -w / 2, -h / 2, w, h); x.restore(); }
      requestAnimationFrame(draw); };
    draw(); return s;
  };
  const names = new WeakMap(), bufs = new WeakMap(), gains = new WeakMap(); const f0 = window.fetch;
  window.fetch = async (...a) => { const r = await f0(...a); const m = String(a[0]?.url ?? a[0]).match(/\\/sfx\\/(\\w+)\\.mp3/); if (m) { const g = r.arrayBuffer.bind(r); r.arrayBuffer = async () => { const b = await g(); bufs.set(b, m[1]); return b; }; } return r; };
  if (window.AudioContext) {
    const d = AudioContext.prototype.decodeAudioData; AudioContext.prototype.decodeAudioData = function (b, ...a) { const n = bufs.get(b); return d.call(this, b, ...a).then((x) => { if (n) names.set(x, n); return x; }); };
    const c = AudioNode.prototype.connect; AudioNode.prototype.connect = function (n, ...a) { if (n instanceof GainNode) gains.set(this, n); return c.call(this, n, ...a); };
    const s = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (w = 0, ...a) { const n = names.get(this.buffer); if (n) top.__sfx.push({ n, v: gains.get(this)?.gain.value ?? 1, r: this.playbackRate.value, t: Date.now() / 1000 + Math.max(0, w - this.context.currentTime) }); return s.call(this, w, ...a); };
  }
})();`;

type Shot = { file: string; t: number };
type Sound = { n: string; v: number; r: number; t: number };
/** 프레임 아래 띠의 시각표를 읽어 프레임 시각을 '그 화면을 그린 시각'으로 고친다.
 *  화면이 무거우면 화면 녹화가 프레임을 늦게 넘겨 받은 시각과 화면 내용이 1~2초씩 어긋난다(자막·소리가 화면보다 먼저 나옴) */
function clockFix(frames: Shot[], dir: string) {
  const raw = execFileSync("ffmpeg", ["-loglevel", "error", "-i", path.join(dir, "f%06d.jpg"), "-vf", "crop=800:8:0:1072,format=gray", "-fps_mode", "passthrough", "-f", "rawvideo", "pipe:1"], { maxBuffer: 1 << 30 });
  const n = Math.floor(raw.length / 6400);
  const M = 2 ** 25;
  let lag = 0;
  let bad = 0;
  const lags: number[] = [];
  const out = frames.map((f, k) => {
    let v = 0;
    if (k < n)
      for (let i = 0; i < 25; i++) {
        let sum = 0;
        for (let y = 2; y < 6; y++) for (let x = i * 32 + 8; x < i * 32 + 24; x++) sum += raw[k * 6400 + y * 800 + x];
        if (sum / 64 > 127) v += 2 ** i;
      }
    const ms = f.t * 1000;
    const at = Math.round((ms - v) / M) * M + v;
    const d = (ms - at) / 1000; // 늦게 받은 만큼(0 이상이어야 정상)
    if (k >= n || d < -0.3 || d > 12) bad++;
    else {
      lag = d;
      lags.push(d);
    }
    return { file: f.file, t: f.t - lag };
  });
  for (let k = 1; k < out.length; k++) if (out[k].t < out[k - 1].t) out[k].t = out[k - 1].t;
  lags.sort((a, b) => a - b);
  const mid = lags[lags.length >> 1] ?? 0;
  console.log(`시각표: 프레임 ${frames.length}장 · 못 읽음 ${bad} · 늦게 받음 중간값 ${mid.toFixed(2)}초 · 최대 ${(lags[lags.length - 1] ?? 0).toFixed(2)}초`);
  return { frames: out, bad, mid };
}
/** 프레임 · 소리 → mp4. cuts(녹화 시각 구간, 초)는 영상에서 빼고, 그래도 LIMIT 초를 넘으면 전체를 FIT 초로 맞춰 조금 빠르게. 녹화 시각 → 영상 시각 함수를 돌려준다 */
function assemble(frames: Shot[], sfx: Sound[], t0: number, t1: number, cutsIn: [number, number][], out: string, posterAt: number, work: string) {
  const merged: [number, number][] = [];
  for (const c of cutsIn.filter(([a, b]) => b > a && a >= t0 && b <= t1).sort((p, q) => p[0] - q[0])) {
    const l = merged[merged.length - 1];
    if (l && c[0] <= l[1]) l[1] = Math.max(l[1], c[1]);
    else merged.push([c[0], c[1]]);
  }
  const raw = (t: number) => {
    let off = 0;
    for (const [a, b] of merged) {
      if (t >= b) off += b - a;
      else if (t > a) return null;
    }
    return t - t0 - off;
  };
  const total = raw(t1)!;
  const speed = total > LIMIT ? total / FIT : 1;
  const at = (t: number) => {
    const r = raw(t);
    return r === null ? null : Math.max(0, r) / speed;
  };
  const dur = total / speed;
  // 뺀 구간 안의 프레임은 구간 끝 시각으로 옮기고(그 순간의 화면), 같은 시각이면 마지막 것만
  const inCut = (t: number) => merged.find(([a, b]) => t > a && t < b)?.[1] ?? t;
  const st = Math.max(0, frames.findLastIndex((f) => f.t <= t0)); // frames 는 시각 순서
  const moved = frames.slice(st).filter((f) => f.t <= t1).map((f, i) => ({ file: f.file, t: i === 0 ? t0 : inCut(f.t) }));
  const use = moved.filter((f, i) => moved[i + 1]?.t !== f.t);
  const times = use.map((f) => at(f.t) ?? 0);
  const list = use.map((f, i) => `file '${f.file.replace(/\\/g, "/")}'\nduration ${Math.max(0.001, (times[i + 1] ?? dur) - times[i]).toFixed(4)}`);
  const lf = path.join(work, "list.txt");
  writeFileSync(lf, `${list.join("\n")}\nfile '${use[use.length - 1].file.replace(/\\/g, "/")}'\n`);
  const ev = sfx.map((e) => ({ ...e, o: at(e.t) })).filter((e): e is Sound & { o: number } => e.o !== null && e.o < dur);
  const flt = ev.map((e, i) => `[${i + 1}:a]asetrate=${Math.round(44100 * e.r)},aresample=48000,adelay=${Math.round(e.o * 1000)}:all=1,volume=${(e.v * 1.5).toFixed(2)}[a${i}]`);
  const audio = ev.length ? ["-filter_complex", `${flt.join(";")};${ev.map((_, i) => `[a${i}]`).join("")}amix=inputs=${ev.length}:normalize=0,alimiter=limit=0.8:level=disabled,apad[a]`, "-map", "0:v", "-map", "[a]"] : [];
  execFileSync(
    "ffmpeg",
    ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lf, ...ev.flatMap((e) => ["-i", path.join(APP, "public", "sfx", `${e.n}.mp3`)]), ...audio,
      "-vf", "split[a][b];[b]crop=800:8:0:1064[p];[a][p]overlay=0:1072,fps=60,scale=1920:1080:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:v", "libx264", "-preset", "medium", "-crf", "19",
      ...(ev.length ? ["-c:a", "aac", "-b:a", "160k"] : []), "-t", dur.toFixed(2), "-movflags", "+faststart", out],
    { stdio: "inherit" },
  );
  const base = out.replace(/\.mp4$/, "");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", (at(posterAt) ?? 2).toFixed(2), "-i", out, "-frames:v", "1", `${base}_poster.png`]);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", out, "-vf", `fps=1/${(dur / 30).toFixed(2)},scale=640:-1,tile=5x6`, "-frames:v", "1", `${base}_sheet.png`]);
  return { dur, speed, cutSec: merged.reduce((s, [a, b]) => s + b - a, 0), sounds: ev.length, at };
}

/** --check: 운영 주소에 접속하지 않고 준비물 · 시각 · 틀 그림 · 합치기를 시험한다 */
async function check() {
  const dir = path.join(os.tmpdir(), "jupamin-film-check");
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  let bad = 0;
  const ok = (good: boolean, s: string) => {
    if (!good) bad++;
    console.log(`${good ? "OK " : "없음"}  ${s}`);
  };
  ok(!blocked(), `지금 한국 시각 ${kst()} (06:50~13:00 에는 녹화를 막음)`);
  ok(!!PASS, "운영 암호 ADMIN_PASSCODE(루트 .env.local)");
  for (const id of [YOUTH_BIN, ...CROWD.map((c) => c.bin)]) ok(!!bins.find((b) => b.id === id)?.path, `수거함 ${id} QR 주소(bins/bins.local.json)`);
  for (const f of [...Object.values(CAMS), ...CROWD.map((c) => FIX(c.photo)), path.join(APP, "public", "hero", "gourd.webp")]) ok(existsSync(f), path.relative(APP, f));
  let ff = true;
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
  } catch {
    ff = false;
  }
  ok(ff, "ffmpeg");
  const br = await chromium.launch({ channel: "chromium" });
  const pg = await br.newPage({ viewport: { width: 1920, height: 1080 } });
  await pg.route("http://film.check/**", (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === "/__film") return r.fulfill({ contentType: "text/html; charset=utf-8", body: HOST });
    if (u.pathname === "/hero/gourd.webp") return r.fulfill({ path: path.join(APP, "public", "hero", "gourd.webp") });
    return r.abort();
  });
  await pg.goto("http://film.check/__film");
  await pg.evaluate(() => document.fonts.ready);
  const steps: [string, string][] = [
    ["open", `card(${JSON.stringify(OPEN)})`],
    ["p1", `card(null);setMode("admin");role("org");cap(1,"주최사","주최사가 레이드를 열어요","서울시 인구 예측으로 사람이 빠지는 03:00에 맞춰요")`],
    ["p2", `setMode("solo");role("young");cap(2,"청년","AI가 알아봤어요: 탄산음료 캔","반짝음료 제품이라 사례금 +15P");up("stage","반짝이는 너구리 <b>1</b>위");skip("AI 인식을 기다린 4초는 줄였어요")`],
    ["p2shop", `up("stage","");setMode("shop");role("shop");cap(2,"상인","가게가 번호를 넣으면 사용 끝","쿠폰 값은 기업 후원 예산에서 가게로 정산돼요");up("shop","쿠폰 사용 완료")`],
    ["p3", `up("shop","");setMode("co");role("brand");cap(3,"기업","우리 포장재가 어디서 얼마나 나왔는지","회수한 자사 포장재 192개, 골목 구역마다 지도로")`],
    ["p4", `setMode("guw");role("gu");cap(4,"구청","03:00 출동, 동선 8곳 1,068m","위험 지도와 인파 예측으로 시각과 길을 정해요")`],
    ["close", `card(${JSON.stringify(CLOSE)})`],
  ];
  const shots: string[] = [];
  for (const [n, s] of steps) {
    await pg.evaluate(s);
    await pg.waitForTimeout(900);
    const f = path.join(dir, `${n}.jpg`);
    await pg.screenshot({ path: f, type: "jpeg", quality: 90 });
    shots.push(f);
  }
  // 시각표 읽기 시험: 이 틀 화면을 3초 녹화해 프레임마다 시각을 읽는다
  const cdir = path.join(dir, "clock");
  mkdirSync(cdir);
  const cs: Shot[] = [];
  const cdp = await pg.context().newCDPSession(pg);
  cdp.on("Page.screencastFrame", (e: { data: string; sessionId: number; metadata: { timestamp?: number } }) => {
    const file = path.join(cdir, `f${String(cs.length + 1).padStart(6, "0")}.jpg`);
    writeFileSync(file, Buffer.from(e.data, "base64"));
    cs.push({ file, t: e.metadata.timestamp ?? Date.now() / 1000 });
    cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  await pg.evaluate(`card(null); setMode("solo")`);
  await pg.waitForTimeout(3000);
  await cdp.send("Page.stopScreencast");
  if (ff && cs.length) {
    const c = clockFix(cs, cdir);
    ok(c.bad === 0 && c.mid < 0.25, `시각표 읽기 ${cs.length}장, 못 읽음 ${c.bad}장, 늦게 받음 ${c.mid.toFixed(2)}초`);
  } else ok(false, "시각표 읽기(녹화 프레임 없음)");
  await br.close();
  console.log(`틀 그림: ${dir}`);
  if (ff) {
    // 1초마다 그림 한 장, 2.5~4초를 뺌, 소리 하나는 남고 하나(뺀 구간 안)는 빠져야 함 → 5.5초
    const t0 = 1000;
    const r = assemble(shots.map((file, i) => ({ file, t: t0 + i })), [{ n: "seal", v: 1, r: 1, t: t0 + 1.2 }, { n: "coin", v: 1, r: 1, t: t0 + 3 }], t0, t0 + 7, [[t0 + 2.5, t0 + 4]], path.join(dir, "check.mp4"), t0 + 1, dir);
    const got = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path.join(dir, "check.mp4")]).toString().trim());
    ok(Math.abs(got - 5.5) < 0.3 && r.sounds === 1, `합치기 시험 ${got.toFixed(2)}초(5.5초여야 함), 소리 ${r.sounds}개(1개여야 함)`);
  }
  console.log(bad ? `점검: ${bad}가지 확인 필요` : "점검: 모두 준비됨");
  if (bad) process.exitCode = 1;
}

async function main() {
  if (blocked()) throw new Error(`지금 한국 시각 ${kst()} — 06:50~13:00(이웃 기부 미션 07:00~13:00)에는 녹화하지 않아요. 13:00 뒤에 다시`);
  if (!PASS) throw new Error("ADMIN_PASSCODE 없음(루트 .env.local)");
  for (const id of [YOUTH_BIN, ...CROWD.map((c) => c.bin)]) bin(id);
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(TMP, { recursive: true });
  const br = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
  const crowdBr = await chromium.launch({ channel: "chromium" });
  const ctx = await br.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, locale: "ko-KR", timezoneId: "Asia/Seoul", permissions: ["camera"] });
  await ctx.addInitScript(INIT);
  await ctx.route(`${BASE}/__film`, (r) => r.fulfill({ contentType: "text/html; charset=utf-8", body: HOST }));
  const page: Page = await ctx.newPage();
  page.on("pageerror", (e) => console.log("화면 오류", e.message.slice(0, 160)));
  await page.goto(`${BASE}/__film`);
  await page.evaluate(
    (c) => Promise.all(Object.entries(c).map(([k, v]) => new Promise((ok) => { const i = new Image(); i.onload = () => { (window as never as { __cams: Record<string, HTMLImageElement> }).__cams[k] = i; ok(0); }; i.src = v; }))),
    Object.fromEntries(Object.entries(CAMS).map(([k, f]) => [k, `data:image/jpeg;base64,${b64(f)}`])),
  );
  // 이번 판 카메라 구도(확대 1.15~1.35, 옮김 ±40·±60px, 기울임 ±0.04) — 지난 판 사진과 지문이 겹치지 않게
  const camFrame = { z: 1.15 + Math.random() * 0.2, x: (Math.random() - 0.5) * 80, y: (Math.random() - 0.5) * 120, r: (Math.random() - 0.5) * 0.08 };
  await page.evaluate((f) => ((window as never as { __camFrame: typeof f }).__camFrame = f), camFrame);
  await page.evaluate(() => document.fonts.ready);
  const fr = {} as Record<"stage" | "gu" | "brand" | "shop" | "admin" | "ph", Frame>;
  for (const k of ["stage", "gu", "brand", "shop", "admin", "ph"] as const) fr[k] = (await (await page.$(`#${k}`))!.contentFrame())!;
  const js = (s: string) => page.evaluate(s);
  const cap = (n: number, w: string, t: string, s: string) => js(`cap(${n}, ${JSON.stringify(w)}, ${JSON.stringify(t)}, ${JSON.stringify(s)})`);
  const mode = (m: string) => js(`setMode(${JSON.stringify(m)})`);
  const up = (k: string, h: string) => js(`up(${JSON.stringify(k)}, ${JSON.stringify(h)})`);
  const skip = (t: string) => js(`skip(${JSON.stringify(t)})`);

  // ---------------------------------------------------------------- 준비(녹화 전)
  await js(`setMode("admin"); role("org"); card(${JSON.stringify(OPEN)})`);
  const api = ctx.request;
  const hd = { headers: { "x-admin-key": PASS } };
  type Raids = { raids: { id: string; status: string }[] };
  const last = ((await (await api.get(`${BASE}/api/admin/raids`, hd)).json()) as Raids).raids;
  if (last.some((r) => r.status === "live")) throw new Error("진행 중인 레이드가 있어요 — 끝난 뒤에 다시");
  let raid = "";
  const endRaid = async () => {
    if (!raid) return;
    const id = raid;
    raid = "";
    await fetch(`${BASE}/api/admin/raids/${id}`, { method: "POST", headers: { "content-type": "application/json", "x-admin-key": PASS }, body: JSON.stringify({ action: "end" }) }).catch(() => {});
  };
  const crowd = async (b: Browser, f: string) => {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const p = await c.newPage();
    await p.goto(`${BASE}/join`);
    await p.waitForSelector('[data-testid="join-page"][data-ready="1"]', { timeout: 40_000 });
    await p.goto(`${BASE}/capture`);
    await p.getByTestId("capture-input").setInputFiles(FIX(f));
    await p.waitForSelector('[data-testid="result-card"]', { timeout: 70_000 });
    return p;
  };
  try {
    await Promise.all([
      fr.stage.goto(last[0] ? `${BASE}/stage/${last[0].id}` : `${BASE}/stage`),
      fr.admin.goto(`${BASE}/admin`),
      fr.gu.goto(`${BASE}/report/gu?demo=gu&p=all`),
      fr.brand.goto(`${BASE}/partner`),
      fr.shop.goto(`${BASE}/shop?s=${SHOP}`),
      fr.ph.goto(`${BASE}/join`),
    ]);
    await fr.stage.waitForSelector('[data-testid="stage-page"][data-ready="1"]', { timeout: 60_000 });
    await fr.admin.waitForSelector('[data-testid="admin-page"][data-auth="1"]', { timeout: 40_000 });
    await fr.gu.waitForSelector('[data-testid="gu-page"][data-ready="1"]', { timeout: 40_000 });
    await fr.brand.waitForSelector('[data-testid="partner-account"][data-id="banjjak"]', { timeout: 40_000 }); // 반짝음료(가상, 안쪽 id 는 coca-cola)
    await fr.shop.waitForSelector(`[data-testid="shop-page"][data-stats="${SHOP}"]`, { timeout: 40_000 });
    await fr.ph.waitForSelector('[data-testid="join-page"][data-ready="1"]', { timeout: 40_000 });
    const nick = (await fr.ph.getByTestId("join-crew").innerText()).trim();
    await sleep(5000);

    // ---------------------------------------------------------------- 녹화
    const frames: Shot[] = [];
    const cdp = await ctx.newCDPSession(page);
    cdp.on("Page.screencastFrame", (e: { data: string; sessionId: number; metadata: { timestamp?: number } }) => {
      const file = path.join(TMP, `f${String(frames.length + 1).padStart(6, "0")}.jpg`);
      writeFileSync(file, Buffer.from(e.data, "base64"));
      frames.push({ file, t: e.metadata.timestamp ?? Date.now() / 1000 });
      cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
    await sleep(1500);
    const now = () => Date.now() / 1000;
    const t0 = now();
    const marks: { s: string; t: number }[] = [];
    const mark = (s: string) => {
      marks.push({ s, t: now() });
      console.log(`${(now() - t0).toFixed(1).padStart(6)}  ${s}`);
    };
    // 영상에서 뺄 구간(녹화 시각, 초) — 길게 기다린 시간
    const cuts: [number, number][] = [];
    const cut = (a: number, b: number) => (b - a > 0.4 ? (cuts.push([a, b]), b - a) : 0);
    /** 기다리기 — 길어지면 앞 head 초와 끝 tail 초만 영상에 남긴다 */
    const hold = async <T>(wait: () => Promise<T>, head = 1, tail = 0.3): Promise<T> => {
      const a = now();
      const v = await wait();
      cut(a + head, now() - tail);
      return v;
    };
    const finger = (x: number, y: number, o: number) => js(`finger(${x},${y},${o})`);
    const box = async (f: Frame, sel: string) => {
      const l = f.locator(sel).first();
      await l.waitFor({ state: "visible", timeout: 30_000 });
      await l.scrollIntoViewIfNeeded().catch(() => {}); // 틀 크기 = 보이는 창이라 앱 안에서 보이면 영상에서도 보인다
      return (await l.boundingBox())!;
    };
    /** 손가락이 가서 누름(fx · fy: 요소 안 어디를 누를지) */
    const tap = async (f: Frame, sel: string, fx = 0.5, fy = 0.5) => {
      const r = await box(f, sel);
      const x = r.x + r.width * fx;
      const y = r.y + r.height * fy;
      await finger(x, y, 1);
      await sleep(420);
      await page.mouse.click(x, y);
      await sleep(160);
      await finger(x, y, 0);
    };
    const shown = (f: Frame, id: string) => f.getByTestId(id).first().isVisible().catch(() => false);
    /** 호리병을 들었다가 위로 튕김 → 결과 카드. AI 를 오래 기다리면 들썩이는 가운데를 영상에서 뺀다 */
    const flick = async (again = false): Promise<{ item: string; brand: string; house: string; bounty: number }> => {
      const before = await fr.ph.locator('[data-testid="result-card"]').getAttribute("data-pickup", { timeout: 300 }).catch(() => null);
      const r = await box(fr.ph, '[data-testid="capture-button"]');
      const x = r.x + r.width / 2;
      const y = r.y + r.height * 0.62;
      await page.mouse.move(x, y);
      await finger(x, y, 1);
      await page.mouse.down();
      for (let i = 1; i <= 16; i++) {
        const px = x + Math.sin(i / 3.2) * 24;
        const py = y - i * 2.2;
        await page.mouse.move(px, py);
        await finger(px, py, 1);
        await sleep(52);
      }
      // 튕기는 동안은 손가락 그림을 기다리지 않는다(컴퓨터가 바쁘면 느린 던지기로 읽혀 '더 세게 위로!'가 뜬다)
      const sent: Promise<unknown>[] = [];
      for (let i = 1; i <= 6; i++) {
        sent.push(page.mouse.move(x, y - 35 - i * 46), finger(x, y - 35 - i * 46, 1));
        await sleep(9);
      }
      sent.push(page.mouse.up());
      await Promise.all(sent);
      const thrown = now();
      await finger(x, y - 300, 0);
      await sleep(1600);
      if (!again && (await fr.ph.locator('[data-testid="capture-page"]').getAttribute("data-stage")) === "aim") {
        console.log("       던지기가 약해 한 번 더");
        return flick(true);
      }
      const until = Date.now() + 60_000;
      for (;;) {
        if (Date.now() > until) throw new Error("인식 실패");
        if (await shown(fr.ph, "rethrow")) await fr.ph.getByTestId("rethrow").click().catch(() => {});
        if (await shown(fr.ph, "capture-fail")) throw new Error(await fr.ph.getByTestId("capture-fail").innerText());
        const nowId = await fr.ph.locator('[data-testid="result-card"]').getAttribute("data-pickup", { timeout: 300 }).catch(() => null);
        if (nowId && nowId !== before) break;
        await sleep(120);
      }
      // 던짐 · 빨려 듦 · 첫 들썩(2.6초)과 부적 봉인 · 결과(끝 2.7초)만 남김
      const c = cut(thrown + 2.6, now() - 2.7);
      if (c > 1.5) await skip(`AI 인식을 기다린 ${Math.round(c)}초는 줄였어요`);
      if (await shown(fr.ph, "candidates")) await fr.ph.getByTestId("candidates").locator("button").first().click();
      const item = (await fr.ph.getByTestId("item-name").first().innerText()).trim();
      const brand = (await fr.ph.getByTestId("brand").locator("b").first().innerText({ timeout: 800 }).catch(() => "")).trim();
      const chip = await fr.ph.getByTestId("bounty-chip").innerText({ timeout: 800 }).catch(() => "");
      const note = await fr.ph.getByTestId("bounty-note").innerText({ timeout: 800 }).catch(() => "");
      return { item, brand, house: note.match(/([^\s!]+) 집 깨비/)?.[1] ?? "", bounty: Number(chip.match(/\+(\d+)P/)?.[1] ?? 0) };
    };
    const num = (s: string | null) => Number((s ?? "").replace(/[^0-9]/g, "")) || 0;
    const guNow = async () => ({ got: num(await fr.gu.getAttribute('[data-testid="gu-page"]', "data-collected")), coupon: num(((await fr.gu.getByTestId("gu-tile-coupons").innerText()).match(/([\d,]+)\s*장/) ?? [])[1] ?? "") });
    const scroll = (f: Frame, sel: string, gap: number) => f.evaluate(([q, g]) => window.scrollTo({ top: Math.max(0, document.querySelector(q as string)!.getBoundingClientRect().top + window.scrollY - (g as number)), behavior: "smooth" }), [sel, gap] as const);
    /** AI 브리핑 답을 기다림 — 처음 1.8초 '답을 쓰는 중'만 남기고 나머지는 영상에서 뺀다. 답이 오면 true */
    const askWait = async (f: Frame) => {
      const a = now();
      const ok = await f
        .waitForSelector('[data-testid="ask-answer"], [data-testid="ask-error"]', { timeout: 45_000 })
        .then(async (e) => (await e.getAttribute("data-testid")) === "ask-answer")
        .catch(() => false);
      const c = cut(a + 1.8, now() - 0.4);
      if (c > 1.5) await skip(`AI 답을 기다린 ${Math.round(c)}초는 줄였어요`);
      return ok;
    };

    // ① 주최사가 레이드를 열어요 ---------------------------------------------
    await cap(1, "주최사", "주최사가 레이드를 열어요", "이름과 시간만 정하면 시작");
    await sleep(2300);
    await js("card(null)");
    mark("① 주최사");
    await sleep(1400);
    await tap(fr.admin, '[data-testid="admin-name"]');
    await fr.admin.getByTestId("admin-name").fill("");
    await fr.admin.getByTestId("admin-name").pressSequentially(RAID_NAME, { delay: 45 });
    await sleep(300);
    await tap(fr.admin, '[data-testid="admin-min-10"]');
    await sleep(300);
    await tap(fr.admin, '[data-testid="admin-start"]');
    let others: Promise<Page[]> = Promise.resolve([]);
    // 누른 뒤 0.15초만 남기고 전광판이 켜질 때까지는 뺀다(운영 콘솔 진행 카드에 '참여 크루' 글이 있어 보이지 않게)
    await hold(async () => {
      await fr.admin.waitForFunction(`document.querySelector('[data-testid="admin-page"]').dataset.live`, null, { timeout: 20_000 });
      raid = (await fr.admin.locator('[data-testid="admin-page"]').getAttribute("data-live"))!;
      others = Promise.all(CROWD.map((c) => crowd(crowdBr, c.photo)));
      others.catch(() => {});
      await fr.stage.goto(`${BASE}/stage/${raid}`);
      await fr.stage.waitForSelector('[data-testid="stage-page"][data-ready="1"][data-phase="live"][data-live="1"]', { timeout: 60_000 });
      await js(`(() => { const p = document.getElementById("p_admin"); p.style.transition = "none"; p.style.opacity = 0; })()`);
    }, 0.15, 0);
    mark("레이드 시작");
    await mode("solo");
    await cap(1, "주최사", "무대 전광판이 바로 켜져요", "남은 시간, 치울 골목 네 곳, 실시간 순위");
    await sleep(1400);
    await tap(fr.stage, '[data-testid="stage-sound"]');
    await sleep(2400);

    // ② 청년이 줍고, 쿠폰을 받아요 --------------------------------------------
    await js(`role("young")`);
    await cap(2, "청년", "청년이 줍고, 쿠폰을 받아요", "QR을 찍으면 설치도 가입도 없이 바로 시작");
    mark("② 청년 입장");
    await sleep(2400);
    await tap(fr.ph, '[data-testid="join-go"]');
    await hold(() => fr.ph.waitForSelector('[data-testid="map-page"][data-ready="1"]', { timeout: 45_000 }), 1.2, 0.3);
    await cap(2, "청년", "어느 골목이 지저분한지 지도로 봐요", "서울 열린데이터로 만든 쓰레기 위험 지도");
    mark("지도");
    // 관람객 셋이 차례로 수거함에(전광판에 '정화 완료!'가 하나씩) — 청년이 마지막 골목을 켠다
    const crowdBins = (async () => {
      const ps = await others;
      for (const [i, c] of CROWD.entries()) {
        await ps[i].goto(BASE + bin(c.bin).path);
        await ps[i].waitForSelector('[data-testid="bin-success"]', { timeout: 30_000 });
        await sleep(3200);
      }
    })();
    crowdBins.catch((e) => console.log("       관람객 수거함 실패", String(e).slice(0, 120)));
    await sleep(2600);
    await tap(fr.ph, '[data-testid="map-hint"]'); // 제일 지저분한 칸을 고름
    await fr.ph.waitForSelector('[data-testid="cell-peek"]', { timeout: 10_000 });
    await cap(2, "청년", "골목을 누르면 수배서와 참여 기업", "기업이 자기 제품 쓰레기에 사례금을 걸어 둬요");
    await sleep(1500);
    if (await shown(fr.ph, "cell-houses")) {
      await tap(fr.ph, '[data-testid="cell-houses"]');
      await fr.ph.waitForSelector('[data-testid="houses-board"]', { timeout: 10_000 });
      await sleep(2800);
      await tap(fr.ph, '[data-testid="houses"] > .sheet-dim', 0.5, 0.08); // 창 바깥(어두운 곳)을 눌러 닫기
      await sleep(500);
    } else console.log("       참여 기업 단추 없음(열린 본가 방 0)");
    await tap(fr.ph, '[data-testid="tab-capture"]');
    await hold(async () => {
      await fr.ph.waitForSelector('canvas[data-testid="gourd-3d"].opacity-100', { timeout: 30_000 });
      await fr.ph.waitForSelector('[data-testid="capture-button"][data-live="1"]', { timeout: 30_000 });
    }, 1, 0.3);
    await cap(2, "청년", "호리병을 던지면 사진이 찍혀요", "AI가 무엇인지, 어느 회사 제품인지 알아봐요");
    mark("촬영");
    await sleep(1500);
    const a = await flick();
    await cap(2, "청년", `AI가 알아봤어요: ${a.item}`, a.bounty ? `${a.house || "본가"} 제품이라 사례금 +${a.bounty}P` : a.brand ? `상표까지 읽어요: ${a.brand}` : "버려진 쓰레기가 줍깨비가 되어 도감에 모여요");
    mark(`인식 ${a.item} ${a.house || a.brand} 사례금 ${a.bounty}`);
    await sleep(2600);
    await js(`window.__camKey = "cup"`);
    await tap(fr.ph, 'button:has-text("또 찍기")');
    await cap(2, "청년", "컵도 하나 더", "점수는 수거함에 넣어야 들어와요");
    await fr.ph.waitForFunction(`!document.querySelector('[data-testid="capture-page"] video').classList.contains("invisible")`, null, { timeout: 15_000 }).catch(() => {});
    await fr.ph.waitForSelector('[data-testid="capture-button"][data-live="1"]', { timeout: 15_000 }).catch(() => {});
    await sleep(900);
    const b = await flick();
    await cap(2, "청년", `AI가 알아봤어요: ${b.item}`, "점수는 수거함에 넣어야 들어와요");
    mark(`인식 ${b.item}`);
    await sleep(1600);
    await hold(() => Promise.race([crowdBins.catch(() => {}), sleep(15_000)]), 0.2, 0.2); // 관람객이 먼저 넣도록(늦으면 그 기다림은 뺌)
    await cap(2, "청년", "수거함에 넣고 QR을 찍어요", "넣은 것만 점수와 사례금이 돼요");
    // 진짜 수거함 QR(서명 주소) — 체험 수거함이 아니라서 기업 사례금 내역에 잡힌다
    await hold(async () => {
      await fr.ph.goto(BASE + bin(YOUTH_BIN).path);
      await fr.ph.waitForSelector('[data-testid="bin-success"]', { timeout: 30_000 });
    }, 0.8, 0.2);
    const posterT = now() + 1.5;
    mark("수거함");
    await sleep(700);
    if (await shown(fr.ph, "bin-guide")) await tap(fr.ph, '[data-testid="bin-guide"]'); // 뚝딱 → 정화 · 본가로 귀가
    await sleep(2600);
    await tap(fr.ph, '[data-testid="bin-to-map"]');
    await hold(() => fr.ph.waitForSelector('[data-testid="map-page"][data-ready="1"]', { timeout: 30_000 }).catch(() => null), 1, 0.3);
    await fr.ph.waitForSelector('[data-testid="lit-toast"]', { timeout: 10_000 }).catch(() => {});
    await cap(2, "청년", "골목이 반딧불처럼 켜져요", "전광판 순위에도 바로 올라가요");
    const row = fr.stage.locator(`[data-testid="stage-row"][data-crew=${JSON.stringify(nick)}]`);
    await row.waitFor({ timeout: 8000 }).catch(() => {});
    const names = await fr.stage.locator('[data-testid="stage-row"]').evaluateAll((es) => es.map((e) => (e as HTMLElement).dataset.crew));
    const rank = names.indexOf(nick) + 1;
    if (rank) await up("stage", `${nick} <b>${rank}</b>위`);
    mark(`맵 · 전광판 ${rank || "-"}위`);
    await sleep(2600);
    await up("stage", "");
    await tap(fr.ph, '[data-testid="tab-wallet"]');
    await mode("shop");
    await js(`role("young", "shop")`);
    await hold(() => fr.ph.waitForSelector('[data-testid="wallet-page"][data-ready="1"]', { timeout: 20_000 }), 0.8, 0.2);
    await cap(2, "청년", "포인트로 같은 골목 가게 쿠폰을 받아요", "방금 치운 골목의 가게가 맨 위에");
    mark("쿠폰");
    await sleep(1600);
    await tap(fr.ph, `[data-testid="shop-open-${SHOP}"]`);
    await sleep(1300);
    await tap(fr.ph, '[data-testid="wallet-take"]');
    const coupon = fr.ph.locator('[data-testid="wallet-coupon"][data-status="active"]').first();
    await coupon.waitFor({ timeout: 20_000 });
    const code = (await coupon.getAttribute("data-code"))!;
    await sleep(1500);
    await js(`role("shop")`);
    await cap(2, "상인", "가게가 번호를 넣으면 사용 끝", "쿠폰 값은 기업 후원 예산에서 가게로 정산돼요");
    await tap(fr.shop, '[data-testid="shop-input"]');
    await fr.shop.getByTestId("shop-input").pressSequentially(code, { delay: 130 });
    await sleep(300);
    await tap(fr.shop, '[data-testid="shop-redeem"]');
    await fr.shop.waitForSelector('[data-testid="shop-result"][data-ok="1"]', { timeout: 20_000 });
    await up("shop", "쿠폰 사용 완료");
    await fr.ph.waitForSelector(`[data-testid="wallet-coupon"][data-code="${code}"][data-status="used"]`, { timeout: 20_000 }).catch(() => {});
    mark("쿠폰 사용");
    await sleep(2200);

    // ③ 기업은 리포트와 AI로 확인해요 ------------------------------------------
    await up("shop", "");
    await js(`role("brand")`);
    await mode("co");
    await cap(3, "기업", "기업은 리포트와 AI로 확인해요", "시연용 가상 기업 반짝음료 계정으로 들어가요");
    mark("③ 기업");
    await sleep(1500);
    const report = '[data-testid="report-page"][data-auth="1"][data-company="coca-cola"]';
    await tap(fr.brand, '[data-testid="partner-account"][data-id="banjjak"]');
    await hold(() => fr.brand.waitForSelector(report, { timeout: 30_000 }), 0.6, 0.3);
    const cans = num(await fr.brand.getAttribute('[data-testid="report-page"]', "data-count"));
    await cap(3, "기업", "우리 포장재가 어디서 얼마나 나왔는지", `회수한 자사 포장재 ${cans.toLocaleString()}개, 골목 구역마다 지도로`);
    await sleep(2600);
    await scroll(fr.brand, '[data-testid="report-panel-now"]', 118);
    await sleep(2800);
    await tap(fr.brand, '[data-testid="company-nav-bounty"]');
    await hold(() => fr.brand.waitForSelector('[data-testid="bounty-report"][data-auth="1"][data-company="coca-cola"]', { timeout: 30_000 }), 0.6, 0.3);
    await cap(3, "기업", "미션 1. 자사 쓰레기 회수 후원", a.bounty ? "방금 넣은 캔이 사례금 내역 맨 위에" : "자사 캔을 회수하면 청년에게 사례금이 가요");
    mark("미션 1");
    await sleep(900);
    await scroll(fr.brand, '[data-testid="bounty-ledger"]', 112);
    await sleep(3300);
    await tap(fr.brand, '[data-testid="company-nav-gold"]');
    await hold(() => fr.brand.waitForSelector('[data-testid="gold-report"]:not([data-state=""])', { timeout: 30_000 }), 0.6, 0.3);
    await cap(3, "기업", "미션 2. 이웃 기부", "오늘 7시~13시, 정화한 만큼 기부가 늘어요(예시)");
    mark("미션 2");
    await sleep(2600);
    await tap(fr.brand, '[data-testid="company-nav-report"]');
    await hold(() => fr.brand.waitForSelector(report, { timeout: 30_000 }), 0.6, 0.3);
    await scroll(fr.brand, '[data-testid="ask-panel"]', 118);
    await cap(3, "기업", "궁금한 건 AI에게 바로 물어요", "이 화면 숫자만 보내요. 사진과 위치는 보내지 않아요");
    mark("기업 AI");
    await sleep(1000);
    await tap(fr.brand, '[data-testid="ask-input"]');
    await fr.brand.getByTestId("ask-input").pressSequentially(ASK_BRAND, { delay: 55 });
    await sleep(300);
    await tap(fr.brand, '[data-testid="ask-send"]');
    if (!(await askWait(fr.brand))) {
      console.log("       직접 질문에 답이 없어 추천 질문으로");
      await tap(fr.brand, '[data-testid="ask-preset-quest"]');
      await sleep(300);
      await askWait(fr.brand);
    }
    await scroll(fr.brand, '[data-testid="ask-answer"]', 118);
    await sleep(4200);

    // ④ 구청은 어디를 먼저 치울지 봐요 -----------------------------------------
    await js(`role("gu")`);
    await mode("guw");
    const g = await guNow();
    await cap(4, "구청", "구청은 어디를 먼저 치울지 봐요", `수거한 쓰레기 ${g.got.toLocaleString()}개, 골목 가게 쿠폰 ${g.coupon.toLocaleString()}장`);
    mark("④ 구청");
    await sleep(2800);
    await scroll(fr.gu, '[data-testid="gu-plan"]', 66);
    const gt = await fr.gu.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
    const go = gt.match(/(\d{1,2}:\d{2}) 출동/)?.[1];
    const way = gt.match(/동선 (\d+)곳 · ([\d,]+)m/);
    await cap(4, "구청", [go && `${go} 출동`, way && `동선 ${way[1]}곳 ${way[2]}m`].filter(Boolean).join(", ") || "다음 출동 시각과 동선", "위험 지도와 인파 예측으로 시각과 길을 정해요");
    mark(`출동 계획 ${go ?? "-"} ${way?.[0] ?? "-"}`);
    await sleep(3800);
    await scroll(fr.gu, '[data-testid="ask-panel"]', 66);
    await cap(4, "구청", "주간 보고서 초안도 AI가 써요", "숫자는 화면과 맞춰 보고 고쳐 쓰면 돼요");
    mark("구청 AI");
    await sleep(1000);
    await tap(fr.gu, '[data-testid="ask-preset-report"]');
    await askWait(fr.gu);
    await scroll(fr.gu, '[data-testid="ask-answer"]', 66);
    await sleep(2400);
    await fr.gu.evaluate(() => document.querySelector('[data-testid="ask-draft"]')?.scrollBy({ top: 170, behavior: "smooth" }));
    await sleep(2200);

    // 닫는 카드
    await js(`card(${JSON.stringify(CLOSE)})`);
    mark("닫는 카드");
    await sleep(4600);
    const t1 = now();
    await sleep(3500); // 늦게 넘어오는 프레임(닫는 카드)까지 받기
    await cdp.send("Page.stopScreencast");
    const sfx = (await page.evaluate("window.__sfx")) as Sound[];
    await endRaid(); // 끝난 레이드로 남긴다(/stage 에 최종 순위)
    await br.close();
    await crowdBr.close();
    console.log(`끝 · 녹화 ${(t1 - t0).toFixed(1)}초 · 프레임 ${frames.length}장 · 소리 ${sfx.length}번`);

    // ---------------------------------------------------------------- 합치기
    const r = assemble(clockFix(frames, TMP).frames, sfx, t0, t1, cuts, OUT, posterT, TMP);
    for (const m of marks) console.log(`${(r.at(m.t) ?? -1).toFixed(1).padStart(6)}  ${m.s}`);
    rmSync(TMP, { recursive: true, force: true });
    console.log(`영상: ${OUT} ${r.dur.toFixed(1)}초 (뺀 기다림 ${r.cutSec.toFixed(1)}초${r.speed > 1 ? `, ${r.speed.toFixed(3)}배 빠르게` : ""}, 소리 ${r.sounds}번)`);
  } finally {
    await endRaid();
    await br.close().catch(() => {});
    await crowdBr.close().catch(() => {});
  }
}

(CHECK ? check() : main()).catch((e) => {
  console.error(e);
  process.exit(1);
});
