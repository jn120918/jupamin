// 테스트 공용 — 점수가 걸린 흐름 테스트는 낮에도 돌 수 있게 '행사 보상 시간'을 연다(운영 암호는 루트 .env.local)
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { loadEnvConfig } from "@next/env";
import { expect, type APIRequestContext } from "@playwright/test";

loadEnvConfig(path.resolve(process.cwd(), ".."), false, { info: () => {}, error: console.error });

export const ADMIN = process.env.ADMIN_PASSCODE ?? "";
export const FIX = (f: string) => path.join(process.cwd(), "tests", "fixtures", f);
const BINS = path.join(process.cwd(), "..", "bins", "bins.local.json");
export const HAS_BINS = existsSync(BINS);
export const binPath = (id: string): string => JSON.parse(readFileSync(BINS, "utf8")).bins.find((b: { id: string }) => b.id === id).path;

/** 지금부터 적어도 15분은 점수를 주게 — 이미 열려 있으면(밤·레이드·행사) 그대로 둔다 */
export async function openRewards(request: APIRequestContext) {
  const now = await (await request.get("/api/rewards")).json();
  if (now.open && now.until > now.now + 15 * 60_000) return;
  const r = await request.post("/api/admin/rules", { headers: { "x-admin-key": ADMIN }, data: { minutes: 60 } });
  expect(r.status(), "행사 보상 시간 열기").toBe(200);
}
