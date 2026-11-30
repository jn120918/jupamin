// 나전칠기 호리병(3D) — 검은 옻칠 몸통에 자개 구름·육각(칸) 무늬, 금테, 옥 마개(금 도깨비 뿔), 비단 매듭과 술.
// 모양은 코드로 깎고(회전체 · 관 · 인스턴스) 자개 무늬·부적 그림만 파일을 입힌다(public/gourd — 생성 이미지를 가공).
// 자개는 charge(0~1)만큼 아래에서 위로 연두 불이 차오른다 = 들썩 게이지. 술은 움직임에 따라 흔들린다(setSway).
import type * as THREE from "three";

type Three = typeof THREE;
export type GourdModel = {
  group: THREE.Group; // 키 약 2, 바닥 = 0
  cork: THREE.Group; // 마개(목 위 가운데가 축)
  corkY: number;
  charge: { value: number };
  time: { value: number };
  talisman: THREE.Group; // 부적 — 자식 mesh 가 몸통 앞(+z)에 감긴 모양
  talismanMat: THREE.MeshStandardMaterial;
  setSway: (x: number, z: number) => void;
  dispose: () => void;
};

// 몸통 옆모습 [반지름, 높이]
const PROFILE: [number, number][] = [
  [0.0001, 0.045], [0.3, 0.045], [0.365, 0.065], [0.475, 0.165], [0.556, 0.335], [0.578, 0.52], [0.534, 0.715], [0.415, 0.89],
  [0.275, 1.005], [0.206, 1.085], [0.238, 1.155], [0.323, 1.24], [0.366, 1.355], [0.345, 1.475], [0.265, 1.59], [0.176, 1.67], [0.138, 1.73], [0.13, 1.79],
];
const GOLD = 0xe2b257;
const SILK = 0x9d1730;

/** 어두운 방에 켠 등(흰 소프트박스 · 호박색 등불 · 청록 네온 · 연두 띠) — 옻칠에 비치는 빛 */
export function makeEnv(T: Three, renderer: THREE.WebGLRenderer) {
  const room = new T.Scene();
  const mats: THREE.Material[] = [];
  const geo = new T.PlaneGeometry(1, 1);
  const panel = (color: number, power: number, x: number, y: number, z: number, w: number, h: number) => {
    const m = new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide });
    mats.push(m);
    const p = new T.Mesh(geo, m);
    p.position.set(x, y, z);
    p.scale.set(w, h, 1);
    p.lookAt(0, 0, 0);
    room.add(p);
  };
  room.background = new T.Color(0x05070c);
  panel(0xffffff, 7, -1.6, 4.2, 2.6, 2.6, 1.6);
  panel(0xffb35c, 9, -4.4, 0.8, 1.2, 0.8, 4.2);
  panel(0x6fe8ff, 5, 4.3, 0.9, 0.4, 0.6, 4.6);
  panel(0xd2f54a, 6, 2.6, -1.4, 3.6, 2.2, 0.28);
  panel(0xffffff, 10, 1.5, 1.6, -4.4, 0.5, 4);
  panel(0xff7a4a, 7, -2.2, 0.4, -4, 0.5, 2.4);
  for (let i = 0; i < 7; i++) panel(i % 2 ? 0xffc27a : 0xfff0d0, 14, -2.6 + i * 0.9, 0.5 + (i % 3) * 0.55, 4.4, 0.2, 0.26); // 등불 점점이
  const pm = new T.PMREMGenerator(renderer);
  const rt = pm.fromScene(room, 0.02);
  pm.dispose();
  geo.dispose();
  mats.forEach((m) => m.dispose());
  return rt;
}

export function buildGourd(T: Three, tex: { body: THREE.Texture; inlay: THREE.Texture; talisman: THREE.Texture }, lite: boolean): GourdModel {
  const bin: { dispose: () => void }[] = [];
  const keep = <X extends { dispose: () => void }>(x: X) => {
    bin.push(x);
    return x;
  };
  const charge = { value: 0 };
  const time = { value: 0 };
  const group = new T.Group();
  const root = new T.Group();
  root.scale.setScalar(0.945); // 마개 뿔까지 키 2
  group.add(root);

  const curve = new T.CatmullRomCurve3(PROFILE.map(([r, y]) => new T.Vector3(r, y, 0)), false, "centripetal");
  const prof = curve.getSpacedPoints(lite ? 60 : 110).map((p) => new T.Vector2(Math.max(0.0001, p.x), p.y));

  // ---------------------------------------------------------------- 몸통: 옻칠 + 자개
  for (const t of [tex.body, tex.inlay]) {
    t.wrapS = T.RepeatWrapping;
    t.wrapT = T.ClampToEdgeWrapping;
    t.repeat.set(2, 1);
    t.anisotropy = 4;
  }
  const bodyMat = keep(
    new T.MeshPhysicalMaterial({
      map: tex.body,
      metalnessMap: tex.inlay,
      metalness: 0.62,
      roughness: 0.17,
      emissive: 0xc9f03c,
      emissiveMap: tex.inlay,
      emissiveIntensity: 1,
      bumpMap: tex.inlay,
      bumpScale: 0.5,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.15,
      ...(lite ? {} : { iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessMinimum: 220, iridescenceThicknessMaximum: 560, iridescenceMap: tex.inlay }),
    }),
  );
  bodyMat.onBeforeCompile = (s) => {
    s.uniforms.uCharge = charge;
    s.uniforms.uTime = time;
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uCharge; uniform float uTime;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        {
          float h = vEmissiveMapUv.y;
          float lv = uCharge * 1.12;
          float fill = smoothstep(lv + 0.02, lv - 0.07, h) * step(0.004, uCharge);
          float ek = (h - lv) * 16.0; float edge = exp(-ek * ek) * step(0.004, uCharge) * (1.0 - smoothstep(0.96, 1.0, uCharge));
          float breathe = 0.82 + 0.18 * sin(uTime * 5.0 - h * 9.0);
          totalEmissiveRadiance *= fill * breathe * 1.25 + edge * 2.6;
        }`,
      );
  };
  root.add(new T.Mesh(keep(new T.LatheGeometry(prof, lite ? 48 : 96)), bodyMat));

  // ---------------------------------------------------------------- 금테
  const gold = keep(new T.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.2, envMapIntensity: 1.35 }));
  const lathe = (pts: [number, number][], mat: THREE.Material, seg = lite ? 40 : 72) => {
    const m = new T.Mesh(keep(new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), seg)), mat);
    root.add(m);
    return m;
  };
  lathe([[0.3, 0.004], [0.385, 0], [0.402, 0.012], [0.404, 0.036], [0.392, 0.052], [0.396, 0.066], [0.385, 0.082], [0.36, 0.088]], gold);
  lathe([[0.252, 1.018], [0.272, 1.012], [0.274, 1.03], [0.248, 1.038]], gold);
  lathe([[0.222, 1.128], [0.236, 1.132], [0.246, 1.148], [0.232, 1.154]], gold);
  lathe([[0.13, 1.722], [0.158, 1.728], [0.164, 1.744], [0.152, 1.758], [0.156, 1.776], [0.168, 1.786], [0.166, 1.804], [0.14, 1.81]], gold);
  // 목테 구슬
  const bead = keep(new T.SphereGeometry(0.013, 8, 6));
  const beads = new T.InstancedMesh(bead, gold, 22);
  const mtx = new T.Matrix4();
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    beads.setMatrixAt(i, mtx.makeTranslation(Math.cos(a) * 0.162, 1.7665, Math.sin(a) * 0.162));
  }
  root.add(keep(beads));

  // ---------------------------------------------------------------- 옥 마개 + 금 도깨비 뿔
  const cork = new T.Group();
  const corkY = 1.8 * 0.945;
  const corkIn = new T.Group();
  corkIn.scale.setScalar(0.945);
  cork.add(corkIn);
  const jade = keep(new T.MeshPhysicalMaterial({ color: 0x58b48a, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.12, emissive: 0x15482f, emissiveIntensity: 0.55, envMapIntensity: 1.1, sheen: 0.5, sheenColor: new T.Color(0xd9ffe9), sheenRoughness: 0.5 }));
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new T.Mesh(keep(geo), mat);
    m.position.set(x, y, z);
    corkIn.add(m);
    return m;
  };
  const dome: [number, number][] = [[0.0001, -0.07], [0.105, -0.07], [0.112, 0], [0.15, 0.004], [0.158, 0.03], [0.152, 0.052], [0.142, 0.06], [0.15, 0.072], [0.152, 0.12], [0.14, 0.162], [0.11, 0.196], [0.066, 0.217], [0.0001, 0.224]];
  add(new T.LatheGeometry(dome.map(([r, y]) => new T.Vector2(r, y)), 48), jade);
  for (const y of [0.062, 0.0]) add(new T.TorusGeometry(y ? 0.145 : 0.156, 0.0085, 8, 48), gold, 0, y, 0).rotation.x = Math.PI / 2;
  add(new T.SphereGeometry(0.036, 20, 14), gold, 0, 0.246, 0);
  add(new T.SphereGeometry(0.02, 14, 10), gold, 0, 0.29, 0);
  for (const s of [-1, 1]) {
    const c = new T.CatmullRomCurve3([new T.Vector3(s * 0.018, 0.25, 0), new T.Vector3(s * 0.066, 0.272, 0), new T.Vector3(s * 0.086, 0.318, 0.004), new T.Vector3(s * 0.066, 0.362, 0.012)]);
    add(taper(T, c, 18, 0.019, 0.003), gold);
  }
  cork.position.y = corkY;
  group.add(cork);

  // ---------------------------------------------------------------- 비단 끈 · 매듭 · 술
  const rope = document.createElement("canvas");
  rope.width = rope.height = 32;
  const rc = rope.getContext("2d")!;
  rc.fillStyle = "#777";
  rc.fillRect(0, 0, 32, 32);
  rc.strokeStyle = "#fff";
  rc.lineWidth = 7;
  for (let i = -1; i < 3; i++) {
    rc.beginPath();
    rc.moveTo(i * 16, 32);
    rc.lineTo(i * 16 + 32, 0);
    rc.stroke();
  }
  const ropeTex = keep(new T.CanvasTexture(rope));
  ropeTex.wrapS = ropeTex.wrapT = T.RepeatWrapping;
  ropeTex.repeat.set(40, 2);
  const silk = keep(new T.MeshPhysicalMaterial({ color: SILK, roughness: 0.5, bumpMap: ropeTex, bumpScale: 1.2, sheen: 1, sheenColor: new T.Color(0xff6a78), sheenRoughness: 0.35, envMapIntensity: 0.9 }));
  for (const [y, r] of [[1.066, 0.228], [1.103, 0.226]]) {
    const m = new T.Mesh(keep(new T.TorusGeometry(r, 0.026, 10, 64)), silk);
    m.rotation.x = Math.PI / 2;
    m.position.y = y;
    root.add(m);
  }
  const hang = new T.Group(); // 매듭 자리(앞 오른쪽)
  hang.position.set(0.265 * Math.sin(0.7), 1.085, 0.265 * Math.cos(0.7));
  hang.rotation.set(-0.62, 0.7, 0, "YXZ"); // 아래 몸통 곡면을 타고 늘어짐
  root.add(hang);
  const silkThin = keep(silk.clone());
  silkThin.bumpMap = null;
  const tube = (pts: [number, number, number][], r: number, closed = false) => {
    const c = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)), closed, "centripetal");
    const m = new T.Mesh(keep(new T.TubeGeometry(c, lite ? 16 : 28, r, 7, closed)), silkThin);
    hang.add(m);
  };
  const KY = -0.1;
  tube([[0, 0.02, 0], [0.012, -0.03, 0.02], [0, KY + 0.02, 0.02]], 0.017);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const L = i % 3 === 0 ? 0.12 : 0.105;
    const u = [Math.cos(a), Math.sin(a)];
    const v = [-Math.sin(a), Math.cos(a)];
    const p = (l: number, w: number, z: number): [number, number, number] => [u[0] * l + v[0] * w, KY + u[1] * l + v[1] * w, 0.02 + z];
    tube([p(0.012, 0, 0), p(L * 0.55, 0.034, 0.012), p(L, 0.02, 0.004), p(L, -0.02, -0.004), p(L * 0.55, -0.034, 0.012)], 0.0135, true);
  }
  const ball = new T.Mesh(keep(new T.SphereGeometry(0.036, 18, 14)), gold);
  ball.position.set(0, KY, 0.032);
  ball.scale.z = 0.55;
  hang.add(ball);
  const TY = KY - 0.125;
  tube([[0, KY - 0.03, 0.02], [0.004, KY - 0.08, 0.026], [0, TY, 0.02]], 0.014);
  const cap = new T.Mesh(
    keep(new T.LatheGeometry([[0.0001, 0.03], [0.026, 0.026], [0.04, 0.008], [0.046, -0.02], [0.043, -0.032], [0.047, -0.044], [0.044, -0.058], [0.034, -0.062]].map(([r, y]) => new T.Vector2(r, y)), 28)),
    gold,
  );
  cap.position.set(0, TY, 0.02);
  hang.add(cap);

  const LEN = 0.5;
  const N = lite ? 34 : 84;
  const strandMat = keep(new T.MeshStandardMaterial({ color: 0xb41d36, roughness: 0.42, envMapIntensity: 1 }));
  const sway = { value: new T.Vector2(0, 0) };
  strandMat.onBeforeCompile = (s) => {
    s.uniforms.uSway = sway;
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform vec2 uSway; uniform float uTime;").replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      {
        float q = clamp(-position.y / ${LEN.toFixed(2)}, 0.0, 1.0);
        vec2 o = instanceMatrix[3].xz;
        float k = pow(max(q, 0.0001), 1.6);
        transformed.xz += o * (0.9 * q + 0.35 * q * q);
        transformed.z -= 0.17 * q * q; // 끝은 곧게 아래로
        transformed.xz += uSway * k + vec2(sin(uTime * 1.7 + o.x * 90.0), cos(uTime * 1.3 + o.y * 70.0)) * 0.006 * k;
        transformed.y += dot(uSway, uSway) * k * 0.55;
      }`,
    );
  };
  const strandGeo = keep(new T.CylinderGeometry(0.0062, 0.0052, LEN, 5, 10, true));
  strandGeo.translate(0, -LEN / 2, 0);
  const strands = keep(new T.InstancedMesh(strandGeo, strandMat, N));
  strands.frustumCulled = false;
  for (let i = 0; i < N; i++) {
    const a = i * 2.39996;
    const r = 0.036 * Math.sqrt((i + 0.5) / N);
    const sc = 0.88 + 0.16 * Math.abs(Math.sin(i * 12.9898) * 43758.5453 % 1);
    strands.setMatrixAt(i, mtx.makeScale(1, sc, 1).setPosition(Math.cos(a) * r, 0, Math.sin(a) * r));
  }
  strands.position.set(0, TY - 0.056, 0.02);
  hang.add(strands);

  // ---------------------------------------------------------------- 부적: 아래 몸통 앞에 감긴 종이
  const talisman = new T.Group();
  talisman.visible = false;
  root.add(talisman);
  tex.talisman.anisotropy = 4;
  const talismanMat = keep(new T.MeshStandardMaterial({ map: tex.talisman, emissiveMap: tex.talisman, emissive: 0xffd27a, emissiveIntensity: 0, roughness: 0.86, transparent: true, alphaTest: 0.35, side: T.DoubleSide, envMapIntensity: 0.6 }));
  const belly = prof.filter((p) => p.y > 0.17 && p.y < 0.93);
  const COLS = 14;
  const HALF = 0.335;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let len = 0;
  const acc = belly.map((p, i) => (len += i ? p.distanceTo(belly[i - 1]) : 0));
  belly.forEach((p, i) => {
    for (let j = 0; j <= COLS; j++) {
      const w = (j / COLS) * 2 - 1;
      const a = (w * HALF * 0.56) / Math.max(0.34, p.x); // 종이 너비를 위아래 같게
      const r = p.x + 0.013 + 0.012 * Math.pow(Math.abs(w), 3); // 가장자리는 살짝 들뜸
      pos.push(r * Math.sin(a), p.y, r * Math.cos(a));
      uv.push((w + 1) / 2, acc[i] / len);
    }
  });
  for (let i = 0; i < belly.length - 1; i++)
    for (let j = 0; j < COLS; j++) {
      const a = i * (COLS + 1) + j;
      idx.push(a, a + 1, a + COLS + 1, a + 1, a + COLS + 2, a + COLS + 1);
    }
  const tg = keep(new T.BufferGeometry());
  tg.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  tg.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  tg.setIndex(idx);
  tg.computeVertexNormals();
  talisman.add(new T.Mesh(tg, talismanMat));

  // 화면 효과(사진·도깨비불)와 그리는 순서를 맞추려고 모두 투명 목록에(깊이는 그대로 씀)
  group.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (m) m.transparent = true;
  });
  return {
    group,
    cork,
    corkY,
    charge,
    time,
    talisman,
    talismanMat,
    setSway: (x, z) => sway.value.set(x, z),
    dispose: () => bin.forEach((x) => x.dispose()),
  };
}

/** 끝으로 갈수록 가늘어지는 관(뿔) */
function taper(T: Three, curve: THREE.Curve<THREE.Vector3>, seg: number, r0: number, r1: number) {
  const g = new T.TubeGeometry(curve, seg, 1, 8, false);
  const p = g.attributes.position as THREE.BufferAttribute;
  const c = new T.Vector3();
  const v = new T.Vector3();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c);
    const r = r0 + (r1 - r0) * Math.pow(i / seg, 1.2);
    for (let j = 0; j <= 8; j++) {
      const k = i * 9 + j;
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return g;
}
