import type { Metadata } from "next";
import Link from "next/link";
import { Guide } from "@/components/app/Kkaebi";

export const metadata: Metadata = { title: "없는 주소 | 줍파민" };

// 없는 주소
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-ink px-6 py-10" data-testid="not-found">
      <div className="w-full max-w-[400px] text-center">
        {/* 404 화면은 모든 화면에 딸려 가므로, 그림을 미리 받지 않게 */}
        <Guide className="mx-auto h-[150px]" lazy />
        <h1 className="font-head mt-4 text-[30px] leading-tight text-white">여긴 골목 지도에 없어요</h1>
        <p className="mt-2 text-[15px] text-on-dark2">주소가 바뀌었거나 잘못 들어온 것 같아요.</p>
        <Link href="/map" className="mt-6 flex h-[52px] items-center justify-center rounded-[12px] bg-lime text-[17px] font-extrabold text-ink">
          반딧불 맵으로
        </Link>
        <Link href="/" className="mt-3 flex h-12 items-center justify-center rounded-[12px] border border-white/25 text-[15px] font-bold text-on-dark">
          처음 화면
        </Link>
      </div>
    </main>
  );
}
