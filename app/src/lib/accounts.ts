// 기업·구청 시연 계정 — 암호 없이 주소(/report/…?demo=계정)로 바로 열리는 임시 계정. 읽기만 되고, 기업은 자기 리포트만 본다.
// 운영 콘솔·상인 화면(레이드 시작, 쿠폰 처리)은 열지 못한다. 정식 서비스에선 기업·부서마다 로그인.
import { PARTNERS, partnerIdOf, slugOf, type Partner } from "./partners";

export const DEMO_UNTIL = Date.parse("2027-01-01T00:00:00+09:00"); // 2026-12-31 밤까지
export const DEMO_UNTIL_LABEL = "12월 31일";
export const GU_ACCOUNT = { id: "gu", name: "광진구청 청소과" };

// 시연 기록이 있는 기업부터
const ORDER = ["coca-cola", "hitejinro", "ob", "ktng", "lotte-chilsung", "donga-otsuka", "pmk", "bat", "gs25", "cu", "baemin", "coupang-eats"];
export const DEMO_COMPANIES: Partner[] = ORDER.map((id) => PARTNERS.find((p) => p.id === id)!);
/** 자사 쓰레기 회수 후원(본가 방) 시연 기업 — DB bounty_campaigns 시드와 같은 순서(docs/22) */
export const BOUNTY_HOUSES: string[] = ["coca-cola", "ob", "lotte-chilsung", "ktng"];

/** 요청 머리글(x-admin-key)에 싣는 값 — 머리글에는 영문만 들어간다 */
export const demoKey = (account: string) => `demo:${encodeURIComponent(account)}`;
/** 화면 주소 — 기록이 비어 보이지 않게 전체 기간으로 연다. 기업은 가상 slug 로(?demo=banjjak) */
export const demoHref = (account: string) => (account === GU_ACCOUNT.id ? "/report/gu?demo=gu&p=all" : `/report/brand?demo=${slugOf(account)}&p=all`);
/** 주소의 ?demo= 값(가상 slug 또는 예전 id) → 계정 id */
export const demoAccount = (param: string) => (param === GU_ACCOUNT.id ? param : partnerIdOf(param));
/** 주소에 쓸 ?demo= 값 */
export const demoParam = (account: string) => (account === GU_ACCOUNT.id ? account : slugOf(account));
/** 계정 이름 — 모르는 계정이면 빈 글자 */
export const accountName = (account: string) => (account === GU_ACCOUNT.id ? GU_ACCOUNT.name : (DEMO_COMPANIES.find((p) => p.id === account)?.name ?? ""));
