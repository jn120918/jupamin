"use client";
// 3D 호리병 — 촬영 칸과 그 아래 던지기 패드 위에 겹친 투명 캔버스(three.js, 촬영 화면에서만 불러옴).
// 패드(손)에 들려 빙글 돌다가 손가락으로 위로 튕기면: 포물선을 그리며 앞으로 구르듯 돌고, 멀어질수록 작아지며, 옆으로 튕긴 만큼 휘어
// '?' 줍깨비 아래 땅에 통통 떨어진다(흙먼지). 빨아들이기 = 마개 열림 · 들썩 = 번마다 방향을 바꿔 사방으로 기우뚱 · 탈출 = 마개 펑 → 다시 손으로
// · 봉인 = 부적 철썩에 찌그러지며 빛나고 제자리 한 바퀴. 그림체는 2D 줍깨비와 맞춰 3단 만화 명암 + 화면 기준 일정한 검은 테두리.
// 화면 위치는 매 장면 촬영 칸·패드의 실제 위치에서 계산(부적·게이지 같은 DOM 연출과 맞물림). WebGL 을 못 쓰면 onNoGL → 예전 2D 연출.
import { useEffect, useRef, type RefObject } from "react";
import type * as THREE from "three";

export type Flick = { power: number; side: number }; // power 0.7~1.3(세게 튕길수록 높이·빨리) · side -1~1(옆으로 튕긴 만큼 휘어 날아감)
export type GourdCtl = { hold: (x: number, y: number) => boolean; move: (x: number, y: number) => void; drop: () => void; aim: (f: Flick) => void };

type Props = {
  ctl: RefObject<GourdCtl | null>;
  wrap: RefObject<HTMLDivElement | null>; // 캔버스가 덮는 틀(촬영 칸 + 패드)
  box: RefObject<HTMLDivElement | null>; // 촬영 칸 — 호리병이 떨어지는 곳(바닥 86%, 키 24%)
  pad: RefObject<HTMLDivElement | null>; // 던지기 패드 — 손에 든 자리
  stage: string;
  wob: number;
  show: boolean;
  onLand?: () => void;
  onReady: () => void;
  onNoGL: () => void;
};

const FOV = 32;
const WOB_DIR = [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]; // 들썩 방향: 좌우 → 앞뒤 → 대각선 → 반대 대각선
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** at 초부터 dur 초 동안 높이 a 로 한 번 폴짝 */
const hop = (k: number, at: number, dur: number, a: number) => {
  const q = (k - at) / dur;
  return q > 0 && q < 1 ? a * 4 * q * (1 - q) : 0;
};
/** at 초에 땅에 닿으며 a 만큼 찌그러졌다 돌아옴 */
const hit = (k: number, at: number, a: number) => (k >= at ? a * Math.exp(-(k - at) * 22) : 0);
const backOut = (q: number) => 1 + 2.9 * Math.pow(q - 1, 3) + 1.9 * Math.pow(q - 1, 2);

// 3단 만화 명암 + 크림색 반짝 + 봉인 빛(연두)
const VERT = `varying vec3 vN; varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = `uniform vec3 base; uniform float glow; uniform float shine; varying vec3 vN; varying vec3 vV;
void main() {
  vec3 n = normalize(vN);
  vec3 L = normalize(vec3(-0.55, 0.75, 0.6));
  float d = dot(n, L);
  vec3 c = base * (d > 0.3 ? 1.0 : d > -0.25 ? 0.86 : 0.72);
  if (shine > 0.5 && dot(n, normalize(L + vV)) > 0.935) c = mix(c, vec3(1.0, 0.953, 0.769), 0.85);
  c = mix(c, vec3(0.824, 0.961, 0.29), glow * 0.22 * (0.55 + 0.45 * (1.0 - abs(dot(n, vV)))));
  gl_FragColor = vec4(c, 1.0);
}`;
// 테두리: 뒷면을 화면 기준 px 만큼 바깥으로 밀어 검게(거리와 상관없이 같은 굵기)
const LINE_V = `uniform vec2 res; uniform float px;
void main() {
  vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec2 d = (projectionMatrix * vec4(normalMatrix * normal, 0.0)).xy;
  float l = length(d);
  if (l > 1e-5) c.xy += d / l * px * 2.0 / res * c.w;
  gl_Position = c;
}`;
const LINE_F = `void main() { gl_FragColor = vec4(0.106, 0.106, 0.106, 1.0); }`;

export default function Gourd3D(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(props);
  const api = useRef<((s: string, w: number) => void) | null>(null);
  useEffect(() => {
    live.current = props;
  });
  useEffect(() => {
    api.current?.(props.stage, props.wob);
  }, [props.stage, props.wob]);

  useEffect(() => {
    let dead = false;
    let cleanup = () => {};
    void import("three").then((T) => {
      const el = canvas.current;
      if (dead || !el) return;
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new T.WebGLRenderer({ canvas: el, alpha: true, antialias: true, powerPreference: "low-power" });
      } catch {
        live.current.onNoGL();
        return;
      }
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setClearColor(0x000000, 0);
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const scene = new T.Scene();
      const cam = new T.PerspectiveCamera(FOV, 1, 0.1, 300);
      const TAN = Math.tan((FOV * Math.PI) / 360);
      const res = { value: new T.Vector2(1, 1) };
      const glow = { value: 0 };
      const trash: { dispose: () => void }[] = [];
      function keep<X extends { dispose: () => void }>(x: X): X {
        trash.push(x);
        return x;
      }
      const rgb = (hex: number) => new T.Vector3(((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);
      /** 만화 색칠 + 검은 테두리 한 벌 */
      const inked = (geo: THREE.BufferGeometry, hex: number, px: number, shine = true) => {
        keep(geo);
        const uniforms = { base: { value: rgb(hex) }, glow, shine: { value: shine ? 1 : 0 } };
        const fill = keep(new T.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG }));
        const ink = keep(new T.ShaderMaterial({ uniforms: { res, px: { value: px } }, vertexShader: LINE_V, fragmentShader: LINE_F, side: T.BackSide }));
        const g = new T.Group();
        g.add(new T.Mesh(geo, ink), new T.Mesh(geo, fill));
        return g;
      };
      const radial = (inner: string, outer: string) => {
        const c = document.createElement("canvas");
        c.width = c.height = 64;
        const g = c.getContext("2d")!;
        const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, inner);
        gr.addColorStop(1, outer);
        g.fillStyle = gr;
        g.fillRect(0, 0, 64, 64);
        const t = keep(new T.CanvasTexture(c));
        t.colorSpace = T.SRGBColorSpace;
        return t;
      };

      // ---------------------------------------------------------------- 호리병(키 2, 바닥 = 0) — 2D 호리병 그림과 같은 비율
      const prof: THREE.Vector2[] = [];
      const ell = (cy: number, rx: number, ry: number, a0: number, a1: number, n: number) => {
        for (let i = 0; i <= n; i++) {
          const a = a0 + ((a1 - a0) * i) / n;
          prof.push(new T.Vector2(Math.max(0.0001, rx * Math.cos(a)), cy + ry * Math.sin(a)));
        }
      };
      ell(0.563, 0.6, 0.563, -Math.PI / 2, 1.12, 24); // 아래 큰 몸통
      prof.push(new T.Vector2(0.19, 1.13)); // 허리
      ell(1.437, 0.34, 0.31, -1.0, 1.2, 16); // 위 작은 몸통
      prof.push(new T.Vector2(0.125, 1.74), new T.Vector2(0.0001, 1.74));
      const model = new T.Group();
      model.add(inked(new T.LatheGeometry(prof, 44), 0xf2c14e, 2.8));
      const string = inked(new T.TorusGeometry(0.205, 0.06, 8, 40), 0xd2463c, 2, false);
      string.rotation.x = Math.PI / 2;
      string.position.y = 1.125;
      const knot = inked(new T.SphereGeometry(0.075, 12, 8), 0xd2463c, 1.6, false);
      knot.position.set(0.15, 1.11, 0.15);
      model.add(string, knot);
      for (const [rz, len] of [
        [0.45, 0.34],
        [0.85, 0.28],
      ]) {
        const tassel = inked(new T.CylinderGeometry(0.028, 0.028, len, 6), 0xd2463c, 1.4, false);
        tassel.rotation.set(0.35, 0, rz);
        tassel.position.set(0.15 + Math.sin(rz) * len * 0.5, 1.1 - Math.cos(rz) * len * 0.5, 0.2);
        model.add(tassel);
      }
      const corkPivot = new T.Group(); // 목 위 가운데가 축
      const cork = inked(new T.CylinderGeometry(0.17, 0.15, 0.3, 22), 0x8a5a2e, 2.4, false);
      cork.position.y = 0.15;
      corkPivot.add(cork);
      model.add(corkPivot);

      // 뼈대: root(바닥 위치·크기) → rock(바닥 축 기우뚱) → sq(바닥 기준 찌그러짐) → spin(가운데 축 공중제비) → model(제자리 회전)
      const root = new T.Group();
      const rock = new T.Group();
      const sq = new T.Group();
      const spin = new T.Group();
      spin.position.y = 1;
      model.position.y = -1;
      root.add(rock);
      rock.add(sq);
      sq.add(spin);
      spin.add(model);
      scene.add(root);

      const soft = { transparent: true, depthTest: false, depthWrite: false }; // 늘 호리병 앞·뒤에 겹쳐 그림(renderOrder 로 순서)
      const halo = new T.Sprite(keep(new T.SpriteMaterial({ ...soft, map: radial("rgba(210,245,74,0.9)", "rgba(210,245,74,0)"), blending: T.AdditiveBlending, opacity: 0 })));
      halo.position.y = 0.75;
      halo.renderOrder = -1;
      root.add(halo);
      const shadowMat = keep(new T.MeshBasicMaterial({ ...soft, map: radial("rgba(4,7,14,0.8)", "rgba(4,7,14,0)") }));
      const shadow = new T.Mesh(keep(new T.PlaneGeometry(1, 1)), shadowMat);
      shadow.renderOrder = -2;
      scene.add(shadow);
      const dustTex = radial("rgba(255,255,255,0.95)", "rgba(255,255,255,0)");
      const dust = Array.from({ length: 12 }, () => {
        const m = keep(new T.SpriteMaterial({ ...soft, map: dustTex, opacity: 0 }));
        const s = new T.Sprite(m);
        s.renderOrder = 3;
        s.visible = false;
        scene.add(s);
        return { s, m, v: new T.Vector3(), t: -9 };
      });

      // ---------------------------------------------------------------- 상태
      type Mode = "hand" | "drag" | "fly" | "land" | "rest" | "gone";
      let mode: Mode = "hand";
      let placed = false;
      let t0 = 0;
      let spawnT = -9;
      let wobT = -9;
      let wobN = 0;
      let lastWob = 0;
      let corkMode: "shut" | "open" | "pop" = "shut";
      let corkT = -9;
      let joltT = -9;
      let celeT = -9;
      let backT = -9;
      let glowT = 0;
      let last = 0;
      let raf = 0;
      let ready = false;
      let flick: Flick = { power: 1, side: 0 };
      let fl: Flick = flick;
      const pos = new T.Vector3();
      const from = new T.Vector3();
      const handW = new T.Vector3();
      const restW = new T.Vector3();
      const tgt = new T.Vector3();
      const ground = new T.Vector3();
      const finger = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0 };
      const A = { W: 0, H: 0, L: 0, T: 0, rest: { x: 0, y: 0, h: 1 }, hand: { x: 0, y: 0, h: 1 } };
      const now = () => performance.now() / 1000;

      function measure() {
        const w = live.current.wrap.current;
        const b = live.current.box.current;
        if (!w || !b) return false;
        const wr = w.getBoundingClientRect();
        if (wr.width < 2 || wr.height < 2) return false;
        if (wr.width !== A.W || wr.height !== A.H) {
          A.W = wr.width;
          A.H = wr.height;
          renderer.setSize(A.W, A.H, false);
          cam.aspect = A.W / A.H;
          cam.updateProjectionMatrix();
          res.value.set(A.W, A.H);
        }
        A.L = wr.left;
        A.T = wr.top;
        const br = b.getBoundingClientRect();
        A.rest = { x: br.left - wr.left + br.width / 2, y: br.top - wr.top + br.height * 0.86, h: br.height * 0.24 };
        const pr = live.current.pad.current?.getBoundingClientRect();
        A.hand =
          pr && pr.height > 0
            ? { x: pr.left - wr.left + pr.width / 2, y: pr.top - wr.top + pr.height * 0.8, h: Math.min(pr.height * 0.62, br.height * 0.42) }
            : { x: A.rest.x, y: A.H + br.height * 0.3, h: br.height * 0.36 };
        return true;
      }
      /** 틀 안 화면 점(x, y)에 바닥이 오고 키가 h px 로 보이는 3D 위치 */
      function toWorld(x: number, y: number, h: number, out: THREE.Vector3) {
        const d = A.H / (h * TAN);
        return out.set(((x / A.W) * 2 - 1) * d * TAN * (A.W / A.H), (1 - (y / A.H) * 2) * d * TAN, -d);
      }
      function toHand(pop: boolean) {
        mode = "hand";
        placed = false;
        corkMode = "shut";
        spawnT = pop && !calm ? now() : -9;
        wobT = joltT = celeT = backT = -9;
      }
      function puff(at: THREE.Vector3, n: number, power: number) {
        const t = now();
        let k = 0;
        for (const d of dust) {
          if (k >= n) break;
          if (t - d.t < 0.5) continue;
          const side = k % 2 ? 1 : -1;
          d.t = t;
          d.s.position.set(at.x + side * (0.25 + Math.random() * 0.3), at.y + 0.08, at.z + (Math.random() - 0.5) * 0.4);
          d.v.set(side * (1 + Math.random() * 1.4) * power, (0.4 + Math.random() * 0.8) * power, (Math.random() - 0.5) * 0.6);
          d.s.visible = true;
          k++;
        }
      }

      function onStage(s: string, w: number) {
        const t = now();
        if (w < lastWob) lastWob = 0;
        if (s !== "escaped") backT = -9;
        if (s === "aim") {
          toHand(true);
          glowT = 0;
        } else if (s === "throw") {
          if (mode !== "hand" && mode !== "drag") {
            toHand(false);
            if (measure()) pos.copy(toWorld(A.hand.x, A.hand.y, A.hand.h, handW));
            placed = true;
          }
          corkMode = "shut";
          from.copy(pos);
          fl = flick;
          flick = { power: 1, side: 0 };
          wobN = 0;
          glowT = 0;
          spawnT = -9;
          mode = calm ? "rest" : "fly";
          t0 = t;
        } else if (s === "suck") {
          corkMode = "open";
          corkT = t;
        } else if (s === "wobble") {
          if (w > lastWob) {
            wobT = t;
            wobN++;
          }
          glowT = Math.min(w, 3) / 3;
        } else if (s === "escaped") {
          corkMode = "pop";
          corkT = joltT = t;
          glowT = 0;
          backT = t + 0.95;
        } else if (s === "caught") {
          if (mode !== "land") mode = "rest";
          celeT = calm ? -9 : t;
          glowT = 1;
        } else if (s === "fail") {
          mode = "gone";
          t0 = t;
        }
        lastWob = w;
      }

      const frame = () => {
        raf = requestAnimationFrame(frame);
        if (!live.current.show || !measure()) return;
        const t = now();
        const dt = Math.min(0.05, last ? t - last : 0.016);
        last = t;
        toWorld(A.hand.x, A.hand.y, A.hand.h, handW);
        toWorld(A.rest.x, A.rest.y, A.rest.h, restW);
        if (!placed) {
          pos.copy(mode === "hand" || mode === "drag" ? handW : restW);
          placed = true;
        }
        let rx = 0;
        let rz = 0;
        let sx = 0.1;
        let sz = 0;
        let squash = 0;
        let lift = 0;
        let yaw = calm ? 0 : 0.9;
        let scale = 1;
        ground.copy(restW);

        if (mode === "hand" || mode === "drag") {
          ground.copy(handW);
          if (mode === "hand") {
            tgt.copy(handW);
            if (!calm) tgt.y += 0.06 * Math.sin(t * 3);
            pos.lerp(tgt, 1 - Math.exp(-dt * 14));
            sz = calm ? 0 : 0.07 * Math.sin(t * 2);
          } else {
            toWorld(finger.x, finger.y + A.hand.h * 0.5, A.hand.h, tgt);
            pos.lerp(tgt, 1 - Math.exp(-dt * 30));
            const k = 1 - Math.exp(-dt * 12);
            finger.vx += ((finger.x - finger.px) / dt - finger.vx) * k;
            finger.vy += ((finger.y - finger.py) / dt - finger.vy) * k;
            finger.px = finger.x;
            finger.py = finger.y;
            sz = clamp(-finger.vx * 0.0011, -0.6, 0.6);
            sx = 0.1 + clamp(finger.vy * 0.0007, -0.7, 0.5);
            ground.x = pos.x;
          }
          if (spawnT > 0) scale = backOut(clamp((t - spawnT) / 0.38, 0, 1));
        } else if (mode === "fly") {
          const dur = 0.6 / Math.pow(fl.power, 0.35);
          const u = clamp((t - t0) / dur, 0, 1);
          const dm = (-from.z - restW.z) / 2;
          const side = fl.side * 0.5 * dm * TAN * Math.sin(Math.PI * u);
          pos.lerpVectors(from, restW, u);
          pos.x += side;
          pos.y += 0.62 * dm * TAN * fl.power * 4 * u * (1 - u);
          ground.set(from.x, handW.y, from.z).lerp(restW, u);
          ground.x += side;
          const turns = fl.power > 1.05 ? 3 : 2;
          sx = 0.1 * (1 - u) - turns * Math.PI * 2 * (1 - Math.pow(1 - u, 2.2));
          sz = -fl.side * 0.9 * Math.sin(Math.PI * u);
          yaw = 4;
          if (u >= 1) {
            mode = "land";
            t0 = t;
            puff(restW, 6, 1);
            live.current.onLand?.();
          }
        } else if (mode === "land") {
          const k = t - t0;
          pos.copy(restW);
          lift = hop(k, 0, 0.24, 0.4) + hop(k, 0.24, 0.14, 0.13);
          squash = hit(k, 0, 0.24) + hit(k, 0.24, 0.13) + hit(k, 0.38, 0.06);
          sz = 0.18 * Math.exp(-k * 6) * Math.sin(k * 22);
          if (k > 0.24 && k - dt <= 0.24) puff(restW, 2, 0.5);
          if (k > 0.45) mode = "rest";
        } else if (mode === "rest") {
          pos.copy(restW);
        } else {
          scale = clamp(1 - (t - t0) / 0.28, 0, 1);
        }

        if (mode === "rest" || mode === "land") {
          // 들썩: 폴짝 뛰었다 기우뚱(번마다 방향이 바뀜)
          const kw = t - wobT;
          if (kw >= 0 && kw < 1) {
            const th = 0.45 * Math.exp(-kw * 3.3) * Math.sin(kw * Math.PI * 2 * 2.3);
            const phi = WOB_DIR[(wobN - 1 + WOB_DIR.length) % WOB_DIR.length] + (wobN % 2 ? 0 : Math.PI);
            rz += th * Math.cos(phi);
            rx += th * Math.sin(phi);
            lift += hop(kw, 0, 0.17, 0.22);
            squash += hit(kw, 0.17, 0.14);
            if (kw > 0.17 && kw - dt <= 0.17) puff(restW, 2, 0.45);
          }
          // 빨아들이기: 마개가 열리며 살짝 뒤로 젖힘
          const ko = (t - corkT) / 0.55;
          if (corkMode === "open" && ko >= 0 && ko < 1) rx -= 0.16 * Math.sin(Math.PI * ko);
          // 탈출: 펑 반동
          const kj = t - joltT;
          if (kj >= 0 && kj < 0.7) {
            rz += 0.5 * Math.exp(-kj * 5) * Math.sin(kj * 28);
            squash += hit(kj, 0, 0.28);
          }
          // 봉인: 부적이 철썩 붙는 순간 찌그러지고(흙먼지) 제자리에서 한 바퀴 — 부적(DOM)과 어긋나지 않게 뛰지는 않음
          const kc = t - celeT;
          if (kc >= 0 && kc < 0.9) {
            squash += hit(kc, 0.06, 0.3);
            if (kc > 0.1 && kc < 0.6) yaw += (Math.PI * 2) / 0.5;
            if (kc > 0.06 && kc - dt <= 0.06) puff(restW, 4, 0.8);
          }
          if (backT > 0 && t >= backT) toHand(true); // 탈출 뒤 다시 손으로
        }

        // 마개
        corkPivot.position.set(0, 1.7, 0);
        corkPivot.rotation.set(0, 0, 0);
        corkPivot.visible = true;
        if (corkMode === "open") {
          const q = (t - corkT) / 0.55;
          if (q >= 0 && q < 1) {
            const b = Math.sin(Math.PI * q);
            corkPivot.position.y += 0.26 * b;
            corkPivot.rotation.z = 0.8 * b;
          }
        } else if (corkMode === "pop") {
          const k = t - corkT;
          if (k < 0.9) {
            corkPivot.position.set(1.1 * k, 1.7 + 6 * k - 7 * k * k, 0.8 * k);
            corkPivot.rotation.set(7 * k, 0, -11 * k);
          } else corkPivot.visible = false;
        }

        // 봉인 빛
        glow.value += (glowT - glow.value) * (1 - Math.exp(-dt * 6));
        const g = glow.value;
        halo.material.opacity = g * 0.55;
        halo.scale.setScalar(2.2 + g * 1.1 + (calm ? 0 : Math.sin(t * 7) * 0.12 * g));

        model.rotation.y += dt * yaw;
        root.position.copy(pos);
        root.position.y += lift;
        root.scale.setScalar(Math.max(0.0001, scale));
        rock.rotation.set(rx, 0, rz);
        const s = clamp(squash, 0, 0.45);
        sq.scale.set(1 + s * 0.55, 1 - s, 1 + s * 0.55);
        spin.rotation.set(sx, 0, sz);

        // 땅 그림자: 높이 뜰수록 작고 옅게
        const hgt = Math.max(0, pos.y + lift - ground.y);
        const ss = (1.35 - Math.min(1, hgt / 2.5) * 0.6) * scale;
        shadow.position.copy(ground);
        shadow.position.y -= 0.04;
        shadow.scale.set(1.5 * Math.max(0.0001, ss), 0.34 * Math.max(0.0001, ss), 1);
        shadowMat.opacity = 0.75 - Math.min(1, hgt / 3) * 0.45;

        // 흙먼지
        for (const d of dust) {
          const k = (t - d.t) / 0.5;
          if (k < 0 || k >= 1) {
            d.s.visible = false;
            continue;
          }
          d.s.position.addScaledVector(d.v, dt);
          d.v.multiplyScalar(Math.exp(-dt * 4));
          d.s.scale.setScalar(0.35 + k * 0.7);
          d.m.opacity = 0.65 * (1 - k);
        }

        renderer.render(scene, cam);
        if (!ready) {
          ready = true;
          live.current.onReady();
        }
      };

      const ctl: GourdCtl = {
        hold: (x, y) => {
          if (mode !== "hand") return false;
          mode = "drag";
          finger.x = finger.px = x - A.L;
          finger.y = finger.py = y - A.T;
          finger.vx = finger.vy = 0;
          return true;
        },
        move: (x, y) => {
          finger.x = x - A.L;
          finger.y = y - A.T;
        },
        drop: () => {
          if (mode === "drag") mode = "hand";
        },
        aim: (f) => {
          flick = { power: clamp(f.power, 0.7, 1.3), side: clamp(f.side, -1, 1) };
        },
      };
      live.current.ctl.current = ctl;
      api.current = onStage;
      onStage(live.current.stage, live.current.wob);
      raf = requestAnimationFrame(frame);
      cleanup = () => {
        cancelAnimationFrame(raf);
        api.current = null;
        if (live.current.ctl.current === ctl) live.current.ctl.current = null;
        trash.forEach((x) => x.dispose());
        renderer.dispose();
      };
    });
    return () => {
      dead = true;
      cleanup();
    };
  }, []);

  return (
    <canvas
      ref={canvas}
      aria-hidden
      data-testid="gourd-3d"
      className={`pointer-events-none absolute inset-0 z-10 h-full w-full transition-opacity duration-300 ${props.show ? "opacity-100" : "opacity-0"}`}
    />
  );
}
