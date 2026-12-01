"""줍파민 — 건대맛의거리 금요일 밤 연작 생성 (유료: Gemini 이미지 1장 = 1회 호출).
키는 환경변수 GEMINI_API_KEY 에서만 읽고 출력하지 않는다. 실패해도 자동 재시도하지 않는다.
  python -I tools/gen_art.py cover            → assets/art/cover.jpg (있으면 건너뜀, --force 로 다시)
  python -I tools/gen_art.py kit pickup        → cover 를 참조 그림으로 같은 출연진 · 같은 색 보정
"""
import base64
import json
import os
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "art"
MODEL = "gemini-3-pro-image"
PHOTO = ("Photorealistic cinematic night photograph, like a candid documentary still: shot on a full-frame camera with a 35mm lens at "
         "f/1.8, handheld feel, natural candid moment, shallow depth of field with large soft bokeh of warm shop lights, subtle film grain, "
         "realistic skin texture and natural imperfections, no beauty retouching, not a stock photo, not posed. ")
WORLD = ("Setting: the university food-and-pub street near Konkuk University in Hwayang-dong, Seoul, on a Friday night in late November: a dense "
         "maze of narrow alleys packed with small pubs, fried-chicken places, Korean barbecue and snack restaurants and a convenience store, "
         "warm-lit windows, outdoor plastic stools, utility poles with low tangled overhead power lines, glowing shop signs that are completely "
         "blank or out of focus, a lively crowd of people in their twenties. Typical night litter on the ground near poles and corners: crushed "
         "plain plastic cups, plain empty cans, cigarette butts, plain paper flyers and takeout containers. There are no public trash bins in the "
         "alley. ")
CAST = ("Recurring cast, a volunteer clean-up crew of four university students, keep them identical to the reference image in every image. "
        "All four wear the same bright lime-green knit beanie (their crew uniform), grey knit work gloves and a plain lime-green armband, and "
        "carry long metal litter-picker tongs and clear plastic trash bags. HAEUN - Korean woman, 22, long straight black hair, navy zip-up "
        "jacket, dark jeans, often holding her phone; DAIN - Korean woman, 23, shoulder-length dark hair, cream fleece jacket with a navy chest "
        "panel; JUNSEO - Korean man, 24, olive-green padded jacket; MINJAE - Korean man, 25, tall, black zip-up jacket. They look like real "
        "ordinary students, natural varied faces, not models. ")
GRADE = ("Color grade: deep navy night shadows (#0F1522 to #1C2840) with warm amber-gold practical light (#FFB547); small accents of lime green "
         "(#D2F54A) and coral orange (#FF6B45) only in clothing, armbands and tiny lights. Hopeful, lively, a little cinematic. ")
RULE = ("ABSOLUTELY NO readable text, letters, numbers, Hangul, logos, brand names or watermarks anywhere: every shop sign, menu, poster, cup, can, "
        "bag and screen is blank, abstract or out of focus. No alcohol bottles visible. All clothing is plain and unbranded. Correct human anatomy, "
        "natural hands with five fingers. One single continuous photo, not a collage. ")
SAME = ("Same photographic series as the attached reference image: the same four people with the same faces, hair and clothes, the same "
        "Konkuk-University pub-alley night setting, the same camera style and color grade. ")
SAME_GRADE = "Same photographic series and color grade as the attached reference image, but without those people. "
BASE = PHOTO + WORLD + CAST + GRADE + RULE
PLACE = PHOTO + WORLD + GRADE + RULE

ART = {
    "cover": ("16:9", BASE +
              "Composition: wide 16:9 frame, camera at chest height with a slight wide angle. The four crew members walk side by side down the "
              "middle of a busy narrow pub alley TOWARD the camera, smiling and energetic like a team starting a mission, tongs in hand and "
              "bags over shoulders; HAEUN is at the center holding up her phone with a softly glowing blank screen, DAIN laughs, MINJAE points "
              "ahead, JUNSEO adjusts his glove. A few plain cups and cans lie on the ground in the foreground near a utility pole. The group "
              "occupies the RIGHT 60% of the frame. The LEFT 40% is a calmer, darker area: an out-of-focus wall in shadow and deep night with "
              "soft round bokeh lights, kept free of people (reserved for a big title)."),
    "alley": ("16:9", SAME_GRADE + PLACE +
              "Scene at 1:10 am after most pubs have closed: the same narrow alley nearly empty, a few metal shutters half down, warm light from "
              "one or two places still open. Around the foot of a utility pole in the CENTER-LEFT a messy heap of litter has piled up and "
              "spilled onto the street: plain plastic cups, cans, takeout containers, flyers and cigarette butts; a few young people walk away "
              "toward the bright main road in the background. No trash bins. Melancholic but realistic, not gross.", "cover"),
    # 줍깨비 이야기 장(본선 덱 8장): 왼쪽 옛 밤길 먹그림, 오른쪽 오늘 밤 골목 — 같은 구도(물건이 오른쪽 기둥 밑)
    "tale_old": ("21:9",
              "Traditional Korean ink-wash painting (sumuk-damchae) on aged hanji paper, monochrome black and grey ink with soft bleeding edges and visible paper "
              "fibre, quiet and eerie, painted at night. Wide panoramic composition. In the RIGHT THIRD, large and clearly readable, one old worn-out Korean "
              "straw broom (a short hand broom of bound dried sorghum stalks, frayed tips, hemp-tied handle) stands upright, bound with a coil of kudzu vine to the foot of a wooden "
              "post by a village path. A small pale blue-green dokkaebi fire (will-o'-the-wisp) floats just above the broom, the only color in the picture, softly lighting it. "
              "Far behind, faint mist, the silhouette of a thatched-roof Joseon village and a thin crescent moon. The LEFT HALF is calm, dark ink mist with almost "
              "no detail (reserved for a title). Overall dark: deep charcoal night, not bright paper. No people, no goblin figure, no face on the broom, no horns. "
              "Absolutely no text, letters, calligraphy, seals, stamps or signature."),
    "tale_now": ("21:9", SAME_GRADE + PHOTO + GRADE +
              "Setting: a narrow pub alley near Konkuk University in Seoul on a late November night, wet asphalt, blank out-of-focus warm signs. "
              "Wide panoramic composition, low camera close to the ground. In the RIGHT THIRD at the foot of a concrete utility pole, sharp and large in the foreground, one "
              "plain unbranded crushed aluminium drink can and one plain empty clear plastic cup with a straw have been left standing on the ground. Tiny lime-green (#D2F54A) firefly lights float just "
              "above them and softly light them. The LEFT HALF is a calm, dark, out-of-focus alley with soft bokeh (reserved for a title). No people. "
              "No readable text, letters, numbers, Hangul, logos, brand names or watermarks anywhere.", "alley"),
    "kit": ("16:9", SAME + BASE +
              "Scene at 9:55 pm next to a subway station exit on a busy street corner near the alley (station signs blank): a small pop-up "
              "table with neat rows of litter-picker tongs, black gloves and rolled grey bags; a friendly young staff member hands a picker to "
              "HAEUN while JUNSEO, DAIN and MINJAE grin and pull on their gloves. Medium shot, the table and people in the CENTER and RIGHT, "
              "street bokeh on the LEFT.", "cover"),
    "pickup": ("16:9", SAME + BASE +
              "Scene at 10:20 pm in the alley: a medium close-up action shot. DAIN picks up a crushed plain plastic cup from the ground with her "
              "tongs and drops it into a bag held open by JUNSEO; HAEUN crouches beside them pointing her phone camera at a plain can on the "
              "ground (the phone screen is a softly glowing blank panel). Warm pub windows and people softly out of focus behind them. The "
              "action is in the CENTER-RIGHT, darker bokeh on the LEFT.", "cover"),
    "drop": ("16:9", SAME + BASE +
              "Scene at 10:50 pm on the corner where the alley meets a wider street: MINJAE drops a full grey bag into a sleek modern recycling "
              "collection kiosk (a plain white-and-charcoal machine about chest height with a softly glowing blank panel and an opening, no "
              "text) while HAEUN holds her phone up to scan the kiosk and DAIN gives a thumbs-up. Medium-wide shot, the kiosk at the CENTER, "
              "the crew around it.", "cover"),
    "second": ("16:9", SAME + BASE +
              "Scene at 11:30 pm at a small outdoor street-food tent pub (pocha) table under warm string lights: the four crew members sit "
              "around a table with soft drinks, hot tea and a plate of tteokbokki, laughing; DAIN shows her phone (blank glowing screen) to the "
              "smiling middle-aged owner who gives a thumbs-up; their tongs and a tied full bag rest by the table. Warm, cozy, celebratory.", "cover"),
    "riverside": ("16:9", SAME_GRADE + PHOTO + GRADE + RULE +
              "Setting: Yeouido Hangang riverside park in Seoul at about 9:30 pm on a cold autumn night right after a huge fireworks festival: "
              "thousands of people are leaving in streams toward the exits, and the wide lawn behind them is covered with abandoned picnic mats, "
              "plain plastic bottles, cups and bags; faint smoke drifts in the dark sky, city towers and a long bridge glitter with lights across "
              "the river. Wide shot from a slightly raised angle, the littered lawn in the foreground LOWER half, crowds in the middle, skyline "
              "on top.", "cover"),
    "raid": ("16:9", SAME + PHOTO + GRADE + RULE +
              "Setting: the same Yeouido Hangang riverside park at night, during a joyful organised clean-up game right after the fireworks: the "
              "last golden sparks fade in the dark sky, and many small teams of young people wearing lime-green armbands spread across the lawn "
              "picking up mats, bottles and cups quickly and happily with tongs and grey bags; a big outdoor LED screen at the far edge glows "
              "with a blank bright panel. In the foreground RIGHT the four crew members cheer with full bags raised. Wide dynamic shot, sense of "
              "teamwork and fun.", "cover"),
    "selfie": ("16:9", SAME + BASE +
              "Scene at 11:50 pm in the same alley, now visibly clean behind them: a close, joyful group selfie of all four crew members squeezed "
              "into the frame, taken from slightly above by MINJAE's outstretched arm, big genuine smiles, HAEUN in the center making a small V "
              "sign, tied full grey bags held up proudly, warm pub lights and blue night bokeh behind them. Tight framing, faces large.", "cover"),
    "morning": ("16:9", SAME_GRADE + PHOTO + RULE +
              "The same narrow pub alley at 7:00 am the next morning in soft cool blue morning light with a hint of warm sun: the street is "
              "clean, a middle-aged shop owner rolls up a metal shutter, a delivery scooter passes in the distance, a small plain modern "
              "collection kiosk stands at the corner. Calm and fresh. Wide shot, no crew members.", "cover"),
}


def _mime(b: bytes) -> str:
    return "image/png" if b[:4] == b"\x89PNG" else "image/jpeg"


def generate(name, force=False):
    aspect, prompt, *ref = ART[name]
    dest = OUT / f"{name}.jpg"
    if dest.exists() and not force:
        return f"skip {name} (있음)"
    parts = [{"text": prompt}]
    if ref:
        rb = (OUT / f"{ref[0]}.jpg").read_bytes()
        parts.insert(0, {"inlineData": {"mimeType": _mime(rb), "data": base64.b64encode(rb).decode()}})
    body = {"contents": [{"parts": parts}],
            "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": aspect, "imageSize": "2K"}}}
    key = os.environ["GEMINI_API_KEY"]
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={key}"
    req = urllib.request.Request(url, json.dumps(body).encode(), {"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            res = json.load(r)
    except Exception as e:   # 키가 주소에 들어가므로 오류 문구에서 키를 가린다
        return f"FAIL {name}: {str(e).replace(key, '***')}"
    cand = (res.get("candidates") or [{}])[0]
    for part in cand.get("content", {}).get("parts", []):
        data = part.get("inlineData") or part.get("inline_data")
        if data:
            OUT.mkdir(parents=True, exist_ok=True)
            raw = base64.b64decode(data["data"])
            if _mime(raw) == "image/png":           # 저장은 늘 JPG(용량)
                from io import BytesIO
                from PIL import Image
                buf = BytesIO()
                Image.open(BytesIO(raw)).convert("RGB").save(buf, "JPEG", quality=93)
                raw = buf.getvalue()
            dest.write_bytes(raw)
            return f"ok {name} → {dest.relative_to(ROOT)}"
    return f"FAIL {name}: finish={cand.get('finishReason')} {json.dumps(res.get('promptFeedback', ''))[:200]}"


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    force = "--force" in sys.argv
    names = [a for a in sys.argv[1:] if not a.startswith("--")]
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(4) as ex:
        for msg in ex.map(lambda n: generate(n, force), names):
            print(msg, flush=True)
