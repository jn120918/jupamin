"use client";
// 포획 장면(3D) — 촬영 화면 전체를 덮는 투명 캔버스(three.js, 촬영 화면에서만 불러옴).
// 나전칠기 호리병(gourd/model)이 손에 들려 있다가 위로 튕기면 포물선을 그리며 앞으로 구르듯 날아가 도깨비불(gourd/fx) 아래 땅에 쿵 떨어진다.
// 순서: 겨누기(육각 조준 · 눈이 손가락을 따라보는 도깨비불 · 던질 길) → 포착(찰칵 + 초점 줌 + 육각 칸 훑기) → 날기(빛 자국) → 착지(육각 파문 · 흔들림)
//   → 빨아들이기(사진이 소용돌이치며 병 입으로) → 들썩(자개에 연두 불이 아래부터 차오름) → 봉인(부적이 날아와 감기고 빛살 · 육각 조각) / 탈출 / 실패.
// 화면 위치는 매 장면 촬영 칸·패드의 실제 위치에서 계산. WebGL 을 못 쓰면 onNoGL → 예전 2D 연출. 느린 기기는 해상도를 낮추고, 소프트웨어 렌더러면 가벼운 효과만(lite).
import { useEffect, useRef, type RefObject } from "react";
import type * as THREE from "three";
import { makeArc, makeBurst, makeMotes, makePhoto, makeRays, makeReticle, makeShock, makeTrail, makeWisp } from "@/components/app/gourd/fx";
import { buildGourd, makeEnv } from "@/components/app/gourd/model";

export type Flick = { power: number; side: number }; // power 0.7~1.3(세게 튕길수록 높이·빨리) · side -1~1(옆으로 튕긴 만큼 휘어 날아감)
export type GourdCtl = { hold: (x: number, y: number) => boolean; move: (x: number, y: number) => void; drop: () => void; aim: (f: Flick) => void };

type Props = {
  ctl: RefObject<GourdCtl | null>;
  wrap: RefObject<HTMLDivElement | null>; // 캔버스가 덮는 틀(= 촬영 칸)
  pad: RefObject<HTMLDivElement | null>; // 던지기 패드 — 손에 든 자리
  stage: string;
  wob: number;
  show: boolean;
  photo: string | null; // 찍은 사진(data url) — GL 로 옮겨 줌·소용돌이
  live: boolean; // 화면 속 카메라가 켜져 있나(아니면 육각 바닥을 그림)
  again: boolean; // 다시 던지는 중(과녁이 줍깨비라 도깨비불은 안 그림)
  tint: string; // 봉인 빛깔(희귀도)
  ring: () => number; // 겨누기 육각 크기 1~0.35
  onLand?: () => void;
  onHot?: () => void; // 들고 있을 때 육각이 '완벽' 자리에 들어옴
  onReady: (lite: boolean) => void;
  onNoGL: () => void;
  onGone: () => void; // 탭을 떠나거나 그래픽이 끊겨 장면이 없어짐(다시 준비될 때까지 2D)
};

const FOV = 32;
const REST_Y = 0.66; // 호리병이 떨어지는 바닥(화면 높이 비율)
const AIM_Y = 0.36; // 도깨비불 자리
const WOB_DIR = [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]; // 들썩 방향: 좌우 → 앞뒤 → 대각선 → 반대 대각선
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ease = (k: number) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
/** at 초부터 dur 초 동안 높이 a 로 한 번 폴짝 */
const hop = (k: number, at: number, dur: number, a: number) => {
  const q = (k - at) / dur;
  return q > 0 && q < 1 ? a * 4 * q * (1 - q) : 0;
};
/** at 초에 땅에 닿으며 a 만큼 찌그러졌다 돌아옴 */
const hit = (k: number, at: number, a: number) => (k >= at ? a * Math.exp(-(k - at) * 22) : 0);
const backOut = (q: number) => 1 + 2.9 * Math.pow(q - 1, 3) + 1.9 * Math.pow(q - 1, 2);
const hexRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];

export default function Gourd3D(props: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef(props);
  const api = useRef<((s: string, w: number) => void) | null>(null);
  const setPhoto = useRef<((p: string | null) => void) | null>(null);
  useEffect(() => {
    live.current = props;
  });
  useEffect(() => {
    setPhoto.current?.(props.photo);
  }, [props.photo]);
  useEffect(() => {
    api.current?.(props.stage, props.wob);
  }, [props.stage, props.wob]);

  useEffect(() => {
    let dead = false;
    let cleanup = () => {};
    void import("three").then(async (T) => {
      const el = canvas.current;
      if (dead || !el) return;
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new T.WebGLRenderer({ canvas: el, alpha: true, antialias: true, powerPreference: "high-performance" });
      } catch {
        live.current.onNoGL();
        return;
      }
      const gl = renderer.getContext();
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      const soft = /swiftshader|llvmpipe|software|basic render/i.test(dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : "");
      const lite = soft;
      const loader = new T.TextureLoader();
      const load = (src: string, srgb: boolean) =>
        loader
          .loadAsync(src)
          .catch(() => new Promise((ok) => setTimeout(ok, 900)).then(() => loader.loadAsync(src))) // 한 번 더
          .then((t) => {
            if (srgb) t.colorSpace = T.SRGBColorSpace;
            return t;
          });
      let tex: { body: THREE.Texture; inlay: THREE.Texture; talisman: THREE.Texture };
      try {
        const [body, inlay, talisman] = await Promise.all([load("/gourd/body.webp", true), load("/gourd/inlay.webp", false), load("/gourd/talisman.webp", true)]);
        tex = { body, inlay, talisman };
      } catch {
        renderer.dispose();
        if (!dead) live.current.onNoGL();
        return;
      }
      if (dead) return renderer.dispose();
      let dpr = Math.min(lite ? 1 : 2, window.devicePixelRatio || 1);
      renderer.setPixelRatio(dpr);
      renderer.setClearColor(0x000000, 0);
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const scene = new T.Scene();
      const cam = new T.PerspectiveCamera(FOV, 1, 0.1, 300);
      const TAN = Math.tan((FOV * Math.PI) / 360);
      const trash: { dispose: () => void }[] = [tex.body, tex.inlay, tex.talisman];
      const keep = <X extends { dispose: () => void }>(x: X): X => {
        trash.push(x);
        return x;
      };
      const env = keep(makeEnv(T, renderer));
      scene.environment = env.texture;
      const key = new T.DirectionalLight(0xfff1d6, 1.5);
      key.position.set(-2.5, 4, 3);
      const rim = new T.DirectionalLight(0x9fe9ff, 1.3);
      rim.position.set(3, 1.5, -2.5);
      scene.add(key, rim);

      const M = keep(buildGourd(T, tex, lite));
      // 뼈대: root(바닥 위치·크기) → rock(바닥 축 기우뚱) → sq(바닥 기준 찌그러짐) → spin(가운데 축 공중제비) → model(제자리 회전)
      const root = new T.Group();
      const rock = new T.Group();
      const sq = new T.Group();
      const spin = new T.Group();
      const model = M.group;
      spin.position.y = 1;
      model.position.y = -1;
      root.add(rock);
      rock.add(sq);
      sq.add(spin);
      spin.add(model);
      scene.add(root);
      const inner = new T.PointLight(0xd2f54a, 0, 6, 1.6); // 병 입에서 새는 빛
      inner.position.set(0, 1.95, 0.25);
      model.add(inner);

      const radial = (inC: string, out: string) => {
        const c = document.createElement("canvas");
        c.width = c.height = 64;
        const g = c.getContext("2d")!;
        const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, inC);
        gr.addColorStop(1, out);
        g.fillStyle = gr;
        g.fillRect(0, 0, 64, 64);
        const t = keep(new T.CanvasTexture(c));
        t.colorSpace = T.SRGBColorSpace;
        return t;
      };
      const flat = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false };
      const halo = new T.Sprite(keep(new T.SpriteMaterial({ ...flat, map: radial("rgba(210,245,74,0.85)", "rgba(210,245,74,0)"), blending: T.AdditiveBlending, opacity: 0 })));
      halo.position.y = 0.75;
      halo.renderOrder = -1;
      root.add(halo);
      const flare = new T.Sprite(keep(new T.SpriteMaterial({ ...flat, map: radial("rgba(250,255,225,1)", "rgba(210,245,74,0)"), blending: T.AdditiveBlending, opacity: 0 })));
      flare.renderOrder = 4;
      model.add(flare);
      flare.position.y = 1.78;
      const shadowMat = keep(new T.MeshBasicMaterial({ ...flat, map: radial("rgba(2,4,8,0.85)", "rgba(2,4,8,0)") }));
      const shadow = new T.Mesh(keep(new T.PlaneGeometry(1, 1)), shadowMat);
      shadow.renderOrder = -3;
      scene.add(shadow);
      const dustTex = radial("rgba(240,245,235,0.95)", "rgba(240,245,235,0)");
      const dust = Array.from({ length: 14 }, () => {
        const m = keep(new T.SpriteMaterial({ ...flat, map: dustTex, opacity: 0 }));
        const s = new T.Sprite(m);
        s.renderOrder = 3;
        s.visible = false;
        scene.add(s);
        return { s, m, v: new T.Vector3(), t: -9 };
      });
      // 화면 효과
      const photo = keep(makePhoto(T, lite));
      const reticle = keep(makeReticle(T));
      const wisp = keep(makeWisp(T, lite));
      const rays = keep(makeRays(T));
      const shock = keep(makeShock(T));
      const motes = keep(makeMotes(T, lite ? 14 : 46));
      const burst = keep(makeBurst(T, lite ? 30 : 110));
      const arc = keep(makeArc(T));
      const trail = keep(makeTrail(T));
      scene.add(photo.mesh, reticle.mesh, wisp.mesh, rays.mesh, shock.mesh, motes.mesh, burst.mesh, arc.mesh, trail.mesh);

      // ---------------------------------------------------------------- 상태
      type Mode = "hand" | "drag" | "fly" | "land" | "rest" | "gone";
      let mode: Mode = "hand";
      let stage = "aim";
      let stageT = 0;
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
      let celeYaw = 0;
      let backT = -9;
      let lockT = -9;
      let landT = -9;
      let chargeTo = 0;
      let press = 0;
      let hotWas = false;
      let last = 0;
      let raf = 0;
      let ready = false;
      let slow = 0;
      let flick: Flick = { power: 1, side: 0 };
      let fl: Flick = flick;
      let blinkT = 2;
      const pos = new T.Vector3();
      const prev = new T.Vector3();
      const vel = new T.Vector3();
      const acc = new T.Vector3();
      const from = new T.Vector3();
      const handW = new T.Vector3();
      const restW = new T.Vector3();
      const tgt = new T.Vector3();
      const ground = new T.Vector3();
      const mouth = new T.Vector3();
      const v2 = new T.Vector2();
      const sw = { x: 0, z: 0, vx: 0, vz: 0 }; // 술 흔들림
      const look = { x: 0, y: 0 };
      const finger = { x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0 };
      const A = { W: 0, H: 0, L: 0, T: 0, rest: { x: 0, y: 0, h: 1 }, hand: { x: 0, y: 0, h: 1 }, aim: { x: 0, y: 0, r: 1 } };
      const now = () => performance.now() / 1000;

      // ---------------------------------------------------------------- 찍은 사진
      let shot: THREE.Texture | null = null;
      let shotW = 4;
      let shotH = 3;
      let shotSrc: string | null = null;
      setPhoto.current = (src) => {
        shotSrc = src;
        if (!src || lite) {
          photo.u.uHas.value = 0;
          return;
        }
        const img = new Image();
        img.onload = () => {
          if (dead || shotSrc !== src) return;
          shot?.dispose();
          shot = new T.Texture(img);
          shot.colorSpace = T.NoColorSpace; // 화면 그대로(색 변환 없이)
          shot.generateMipmaps = false;
          shot.minFilter = T.LinearFilter;
          shot.wrapS = shot.wrapT = T.MirroredRepeatWrapping;
          shot.needsUpdate = true;
          shotW = img.naturalWidth || 4;
          shotH = img.naturalHeight || 3;
          photo.u.tex.value = shot;
          photo.u.uHas.value = 1;
        };
        img.src = src;
      };
      setPhoto.current(live.current.photo);

      function measure() {
        const w = live.current.wrap.current;
        if (!w) return false;
        const wr = w.getBoundingClientRect();
        // 크기는 흔들림(회전)에 변하지 않는 값으로 — 보이는 상자로 재면 흔들리는 동안 매 장면 그림판을 다시 잡는다
        const cw = w.clientWidth;
        const ch = w.clientHeight;
        if (cw < 2 || ch < 2) return false;
        if (cw !== A.W || ch !== A.H) {
          A.W = cw;
          A.H = ch;
          renderer.setSize(A.W, A.H, false);
          cam.aspect = A.W / A.H;
          cam.updateProjectionMatrix();
        }
        A.L = wr.left;
        A.T = wr.top;
        const unit = Math.min(A.H, A.W * 1.75);
        A.rest = { x: A.W / 2, y: A.H * REST_Y, h: unit * 0.26 };
        A.aim = { x: A.W / 2, y: A.H * AIM_Y, r: Math.min(A.W * 0.42, A.H * 0.21) };
        const pr = live.current.pad.current?.getBoundingClientRect();
        A.hand =
          pr && pr.height > 0
            ? { x: pr.left - wr.left + pr.width / 2, y: pr.top - wr.top + pr.height - 80, h: Math.min(unit * 0.3, pr.height * 0.82) }
            : { x: A.W / 2, y: A.H + unit * 0.3, h: unit * 0.3 };
        return true;
      }
      /** 틀 안 화면 점(x, y)에 바닥이 오고 키가 h px 로 보이는 3D 위치 */
      function toWorld(x: number, y: number, h: number, out: THREE.Vector3) {
        const d = A.H / (h * TAN);
        return out.set(((x / A.W) * 2 - 1) * d * TAN * (A.W / A.H), (1 - (y / A.H) * 2) * d * TAN, -d);
      }
      const ndcX = (x: number) => (x / A.W) * 2 - 1;
      const ndcY = (y: number) => 1 - (y / A.H) * 2;
      const rectAt = (u: { rect: THREE.IUniform }, x: number, y: number, rx: number, ry = rx) => (u.rect.value as THREE.Vector4).set(ndcX(x - rx), ndcY(y + ry), ndcX(x + rx), ndcY(y - ry));
      function toHand(pop: boolean) {
        mode = "hand";
        placed = false;
        corkMode = "shut";
        spawnT = pop && !calm ? now() : -9;
        wobT = joltT = celeT = backT = landT = -9;
        M.talisman.visible = false;
      }
      function puff(at: THREE.Vector3, n: number, power: number) {
        const t = now();
        let k = 0;
        for (const d of dust) {
          if (k >= n) break;
          if (t - d.t < 0.6) continue;
          const side = k % 2 ? 1 : -1;
          d.t = t;
          d.s.position.set(at.x + side * (0.25 + Math.random() * 0.3), at.y + 0.08, at.z + (Math.random() - 0.5) * 0.4);
          d.v.set(side * (1.1 + Math.random() * 1.6) * power, (0.4 + Math.random() * 0.8) * power, (Math.random() - 0.5) * 0.6);
          d.s.visible = true;
          k++;
        }
      }

      function onStage(s: string, w: number) {
        const t = now();
        if (s !== stage) stageT = t;
        stage = s;
        if (w < lastWob) lastWob = 0;
        if (s !== "escaped") backT = -9;
        if (s === "aim") {
          toHand(true);
          chargeTo = 0;
          lockT = -9;
        } else if (s === "throw") {
          if (mode !== "hand" && mode !== "drag") {
            toHand(false);
            if (measure()) pos.copy(toWorld(A.hand.x, A.hand.y, A.hand.h, handW));
            placed = true;
          }
          corkMode = "shut";
          from.copy(pos);
          trail.reset(pos);
          fl = flick;
          flick = { power: 1, side: 0 };
          wobN = 0;
          chargeTo = 0;
          spawnT = -9;
          lockT = t;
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
          chargeTo = 0.12 + (Math.min(w, 3) / 3) * 0.74;
        } else if (s === "escaped") {
          corkMode = "pop";
          corkT = joltT = t;
          chargeTo = 0;
          backT = t + 0.95;
        } else if (s === "caught") {
          if (mode !== "land") mode = "rest";
          celeT = calm ? t - 2 : t;
          chargeTo = 1;
          M.talisman.visible = true;
          celeYaw = model.rotation.y;
          M.talisman.rotation.y = -celeYaw; // 부적은 보는 쪽에
          (burst.u.uTint.value as THREE.Vector3).set(...hexRgb(live.current.tint));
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
        const raw = last ? t - last : 0.016;
        const dt = Math.min(0.05, raw);
        last = t;
        // 느린 기기: 해상도를 한 단계씩 낮춤
        if (ready && !lite && raw < 0.3) {
          slow = slow * 0.97 + (raw > 0.04 ? 1 : 0) * 0.03; // 저전력 모드(초당 30장면)는 느린 것으로 보지 않음
          if (slow > 0.6 && dpr > 1) {
            dpr = Math.max(1, dpr - 0.5);
            slow = 0;
            renderer.setPixelRatio(dpr);
            renderer.setSize(A.W, A.H, false);
          }
        }
        toWorld(A.hand.x, A.hand.y, A.hand.h, handW);
        toWorld(A.rest.x, A.rest.y, A.rest.h, restW);
        if (!placed) {
          pos.copy(mode === "hand" || mode === "drag" ? handW : restW);
          prev.copy(pos);
          vel.set(0, 0, 0);
          placed = true;
        }
        let rx = 0;
        let rz = 0;
        let sx = 0.06;
        let sz = 0;
        let squash = 0;
        let lift = 0;
        let yaw = calm ? 0 : 0.45;
        let scale = 1;
        ground.copy(restW);

        if (mode === "hand" || mode === "drag") {
          ground.copy(handW);
          if (mode === "hand") {
            tgt.copy(handW);
            if (!calm) tgt.y += 0.05 * Math.sin(t * 2.1);
            pos.lerp(tgt, 1 - Math.exp(-dt * 12));
            sz = calm ? 0 : 0.06 * Math.sin(t * 1.5);
          } else {
            toWorld(finger.x, finger.y + A.hand.h * 0.5, A.hand.h, tgt);
            pos.lerp(tgt, 1 - Math.exp(-dt * 26));
            const k = 1 - Math.exp(-dt * 12);
            finger.vx += ((finger.x - finger.px) / dt - finger.vx) * k;
            finger.vy += ((finger.y - finger.py) / dt - finger.vy) * k;
            finger.px = finger.x;
            finger.py = finger.y;
            sz = clamp(-finger.vx * 0.0011, -0.6, 0.6);
            sx = 0.06 + clamp(finger.vy * 0.0007, -0.7, 0.5);
            ground.x = pos.x;
            yaw = 1.6;
          }
          if (spawnT > 0) scale = backOut(clamp((t - spawnT) / 0.42, 0, 1));
        } else if (mode === "fly") {
          const dur = 0.6 / Math.pow(fl.power, 0.35);
          const u = clamp((t - t0) / dur, 0, 1);
          const dm = (-from.z - restW.z) / 2;
          const side = fl.side * 0.5 * dm * TAN * Math.sin(Math.PI * u);
          pos.lerpVectors(from, restW, u);
          pos.x += side;
          pos.y += 0.5 * dm * TAN * fl.power * 4 * u * (1 - u);
          ground.set(from.x, handW.y, from.z).lerp(restW, u);
          ground.x += side;
          const turns = fl.power > 1.05 ? 3 : 2;
          sx = 0.06 * (1 - u) - turns * Math.PI * 2 * (1 - Math.pow(1 - u, 2.2));
          sz = -fl.side * 0.9 * Math.sin(Math.PI * u);
          yaw = 4;
          tgt.copy(pos);
          tgt.y += 1;
          trail.push(tgt, 0.42);
          if (u >= 1) {
            mode = "land";
            t0 = landT = t;
            puff(restW, 8, 1.1);
            live.current.onLand?.();
          }
        } else if (mode === "land") {
          const k = t - t0;
          pos.copy(restW);
          lift = hop(k, 0, 0.24, 0.34) + hop(k, 0.24, 0.14, 0.1);
          squash = hit(k, 0, 0.2) + hit(k, 0.24, 0.1) + hit(k, 0.38, 0.05);
          sz = 0.16 * Math.exp(-k * 6) * Math.sin(k * 22);
          if (k > 0.24 && k - dt <= 0.24) puff(restW, 2, 0.5);
          if (k > 0.45) mode = "rest";
        } else if (mode === "rest") {
          pos.copy(restW);
        } else {
          scale = clamp(1 - (t - t0) / 0.28, 0, 1);
        }

        const kc = t - celeT;
        if (mode === "rest" || mode === "land") {
          const kw = t - wobT;
          if (kw >= 0 && kw < 1) {
            // 들썩: 폴짝 뛰었다 기우뚱(번마다 방향이 바뀜)
            const th = 0.42 * Math.exp(-kw * 3.3) * Math.sin(kw * Math.PI * 2 * 2.3);
            const phi = WOB_DIR[(wobN - 1 + WOB_DIR.length) % WOB_DIR.length] + (wobN % 2 ? 0 : Math.PI);
            rz += th * Math.cos(phi);
            rx += th * Math.sin(phi);
            lift += hop(kw, 0, 0.17, 0.2);
            squash += hit(kw, 0.17, 0.12);
            if (kw > 0.17 && kw - dt <= 0.17) puff(restW, 2, 0.45);
          }
          const ko = (t - corkT) / 0.55;
          if (corkMode === "open" && ko >= 0 && ko < 1) rx -= 0.16 * Math.sin(Math.PI * ko);
          const kj = t - joltT;
          if (kj >= 0 && kj < 0.7) {
            rz += 0.5 * Math.exp(-kj * 5) * Math.sin(kj * 28);
            squash += hit(kj, 0, 0.24);
          }
          if (kc >= 0 && kc < 1.4) {
            squash += hit(kc, 0.16, 0.2);
            yaw = 0;
            if (kc > 0.16 && kc - dt <= 0.16) puff(restW, 6, 0.9);
          }
          if (stage === "caught") {
            // 제자리 한 바퀴 — 끝나면 부적이 다시 정면
            const q = clamp((kc - 0.34) / 0.8, 0, 1);
            yaw = 0;
            model.rotation.y = celeYaw + Math.PI * 2 * (1 - Math.pow(1 - q, 3)) + (calm ? 0 : 0.12 * Math.sin(kc * 1.8) * q);
          }
          if (backT > 0 && t >= backT) toHand(true); // 탈출 뒤 다시 손으로
        }

        // 마개
        M.cork.position.set(0, M.corkY, 0);
        M.cork.rotation.set(0, 0, 0);
        M.cork.visible = true;
        let open = 0;
        if (corkMode === "open") {
          const q = (t - corkT) / 0.55;
          if (q >= 0 && q < 1) {
            open = Math.sin(Math.PI * q);
            M.cork.position.y += 0.3 * open;
            M.cork.position.x += 0.1 * open;
            M.cork.rotation.z = -0.7 * open;
          }
        } else if (corkMode === "pop") {
          const k = t - corkT;
          if (k < 0.9) {
            M.cork.position.set(1.1 * k, M.corkY + 6 * k - 7 * k * k, 0.8 * k);
            M.cork.rotation.set(7 * k, 0, -11 * k);
          } else M.cork.visible = false;
          open = Math.max(0, 1 - k * 1.6);
        }

        // 자개 불 · 병 입 빛
        const c = M.charge;
        c.value += (chargeTo - c.value) * (1 - Math.exp(-dt * (chargeTo > c.value ? 5 : 9)));
        M.time.value = t;
        inner.intensity = open * 9 + c.value * 0.7;
        flare.material.opacity = open * 0.9;
        flare.scale.setScalar(0.25 + open * 0.95);
        const kGlow = stage === "caught" ? Math.max(0, 1 - Math.max(0, kc - 0.3) * 0.5) : c.value * 0.45;
        halo.material.opacity = 0.5 * c.value * (0.35 + kGlow * 0.65);
        halo.scale.setScalar(2.3 + c.value * 1.2 + (calm ? 0 : Math.sin(t * 5) * 0.1 * c.value));

        model.rotation.y += dt * yaw;
        // 부적: 앞에서 날아와 몸통에 철썩 감김 → 붉은 붓 자국이 달아올랐다 식음
        if (M.talisman.visible) {
          const q = calm ? 1 : clamp(kc / 0.17, 0, 1);
          const k = 1 - Math.pow(q, 2.4);
          M.talisman.scale.setScalar(1 + k * 1.5);
          M.talisman.position.set(0, k * 0.15, 0).addScaledVector(v3(Math.sin(M.talisman.rotation.y), 0, Math.cos(M.talisman.rotation.y)), k * 1.7);
          M.talismanMat.opacity = clamp(q * 2.5, 0, 1);
          M.talismanMat.emissiveIntensity = kc > 0.14 ? 0.1 + 1.1 * Math.exp(-(kc - 0.14) * 4.6) : 0.2;
        }

        root.position.copy(pos);
        root.position.y += lift;
        root.scale.setScalar(Math.max(0.0001, scale));
        rock.rotation.set(rx, 0, rz);
        const s = clamp(squash, 0, 0.4);
        sq.scale.set(1 + s * 0.45, 1 - s, 1 + s * 0.45);
        spin.rotation.set(sx, 0, sz);

        // 술: 움직임의 반대로 쏠렸다 돌아오는 흔들이(몸통이 도는 각도만큼 틀어서)
        if (dt > 0) {
          tgt.copy(root.position).sub(prev).divideScalar(dt);
          acc.copy(tgt).sub(vel).divideScalar(dt);
          vel.copy(tgt);
          prev.copy(root.position);
          const d = Math.max(1, -pos.z);
          const ax = clamp(acc.x / d, -14, 14) + rz * 22 + sz * 5;
          const az = clamp(acc.z / d, -14, 14) - rx * 22 - clamp(acc.y / d, -10, 10) * 0.35;
          const a = -(model.rotation.y + 0.7);
          const fx = -(ax * Math.cos(a) - az * Math.sin(a)) - yaw * 0.9;
          const fz = -(ax * Math.sin(a) + az * Math.cos(a)) + Math.abs(yaw) * 0.5;
          const st = Math.min(dt, 0.03);
          sw.vx += (fx * 0.5 - sw.x * 70 - sw.vx * 6.5) * st;
          sw.vz += (fz * 0.5 - sw.z * 70 - sw.vz * 6.5) * st;
          sw.x = clamp(sw.x + sw.vx * st, -0.32, 0.32);
          sw.z = clamp(sw.z + sw.vz * st, -0.22, 0.32);
          M.setSway(calm ? 0 : sw.x, calm ? 0 : sw.z);
        }

        // 땅 그림자: 높이 뜰수록 작고 옅게
        const hgt = Math.max(0, pos.y + lift - ground.y);
        const ss = (1.35 - Math.min(1, hgt / 2.5) * 0.6) * scale;
        shadow.position.copy(ground);
        shadow.position.y -= 0.02;
        shadow.scale.set(1.45 * Math.max(0.0001, ss), 0.32 * Math.max(0.0001, ss), 1);
        shadowMat.opacity = 0.8 - Math.min(1, hgt / 3) * 0.45;
        for (const d of dust) {
          const k = (t - d.t) / 0.6;
          if (k < 0 || k >= 1) {
            d.s.visible = false;
            continue;
          }
          d.s.position.addScaledVector(d.v, dt);
          d.v.multiplyScalar(Math.exp(-dt * 4));
          d.s.scale.setScalar(0.3 + k * 0.8);
          d.m.opacity = 0.45 * (1 - k);
        }

        // ---------------------------------------------------------------- 화면 효과
        const px = dpr;
        const asp = A.W / A.H;
        const ks = t - stageT;
        const aiming = stage === "aim" && !live.current.photo; // 동작 줄이기: 사진을 찍고 기다리는 동안도 단계는 aim
        const busy = !aiming && stage !== "fail";
        press += ((mode === "drag" ? 1 : 0) - press) * (1 - Math.exp(-dt * 9));
        // 병 입 화면 위치
        root.updateWorldMatrix(true, true);
        mouth.set(0, 1.76, 0).applyMatrix4(model.matrixWorld).project(cam);

        // 사진: 포착 줌 · 훑기 · 소용돌이
        const kl = t - lockT;
        const pu = photo.u;
        const showPhoto = !lite && (pu.uHas.value > 0.5 ? busy || stage === "fail" : !live.current.live && aiming);
        photo.mesh.visible = showPhoto;
        if (showPhoto) {
          rectAt(pu as never, A.W / 2, A.H / 2, A.W / 2, A.H / 2);
          const ar = shotW / shotH;
          (pu.uCover.value as THREE.Vector2).set(ar > asp ? asp / ar : 1, ar > asp ? 1 : ar / asp);
          pu.uAsp.value = asp;
          pu.uTime.value = t;
          pu.uA.value = 1;
          (pu.uC.value as THREE.Vector2).set(0.5, 1 - AIM_Y);
          (pu.uM.value as THREE.Vector2).set(mouth.x * 0.5 + 0.5, mouth.y * 0.5 + 0.5);
          const z = calm || lockT < 0 ? 0 : ease(kl / 0.5);
          const suck = stage === "suck" && !calm ? Math.sin(Math.PI * clamp(ks / 0.52, 0, 1)) : 0;
          const settle = stage === "wobble" || stage === "caught" ? ease(ks / 0.8) : 0;
          pu.uZoom.value = 1 + 0.16 * z - 0.05 * settle + suck * 0.05;
          pu.uBlur.value = calm ? 0 : 0.3 * Math.exp(-kl * 5.5) * (kl >= 0 ? 1 : 0) * (lockT > 0 ? 1 : 0) + suck * 0.05;
          pu.uAb.value = calm ? 0 : 0.05 * Math.exp(-Math.max(0, kl) * 5) * (lockT > 0 ? 1 : 0) + suck * 0.02 + 0.012 * Math.exp(-Math.max(0, t - landT) * 7) * (landT > 0 ? 1 : 0);
          const beat = stage === "wobble" ? 0.09 * Math.exp(-Math.max(0, t - wobT) * 4) : 0;
          pu.uBeat.value = beat;
          const bright = stage === "caught" ? ease((kc - 0.15) / 0.9) : 0;
          pu.uDim.value = (pu.uHas.value > 0.5 ? 0.82 * z : 0.5) * (1 - bright * 0.3);
          pu.uSat.value = 0.75 * z * (1 - bright);
          pu.uSwirl.value = suck;
          pu.uScan.value = calm || lockT < 0 ? 9 : stage === "wobble" ? (ks * 0.7) % 1.6 : kl * 1.5;
          pu.uGrid.value = pu.uHas.value > 0.5 ? 0 : 1;
        }

        // 조준
        const ring = live.current.ring();
        const hot = aiming && ring < 0.5;
        if (hot && !hotWas && mode === "drag") live.current.onHot?.();
        hotWas = hot;
        const ru = reticle.u;
        const lockK = lockT > 0 ? clamp(kl / 0.42, 0, 1) : 0;
        const rA = aiming ? clamp(ks / 0.35, 0, 1) : lockT > 0 && !live.current.again ? 1 - clamp((kl - 0.16) / 0.3, 0, 1) : 0;
        reticle.mesh.visible = rA > 0.01;
        ru.uA.value = rA;
        ru.uTime.value = calm ? 0 : t;
        ru.uRing.value = aiming ? ring : (ru.uRing.value as number);
        ru.uHot.value += ((hot ? 1 : 0) - (ru.uHot.value as number)) * (1 - Math.exp(-dt * 18));
        ru.uLock.value = aiming ? 0 : ease(lockK);
        ru.uPress.value = press;
        rectAt(ru as never, A.aim.x, A.aim.y, A.aim.r * (1.12 - press * 0.04));

        // 도깨비불: 눈은 손가락(없으면 이리저리)을 따라봄
        const wu = wisp.u;
        const tx = mode === "drag" ? clamp((finger.x - A.aim.x) / (A.W * 0.4), -1, 1) : Math.sin(t * 0.7) * 0.7;
        const ty = mode === "drag" ? clamp((A.aim.y - finger.y) / (A.H * 0.4), -1, 1) : Math.sin(t * 0.9 + 1) * 0.35;
        look.x += (tx - look.x) * (1 - Math.exp(-dt * 7));
        look.y += (ty - look.y) * (1 - Math.exp(-dt * 7));
        if (t > blinkT + 0.16) blinkT = t + 1.6 + Math.random() * 2.4;
        (wu.uLook.value as THREE.Vector2).set(look.x, look.y);
        wu.uBlink.value = calm ? 0 : Math.max(0, 1 - Math.abs(t - blinkT - 0.08) / 0.08);
        wu.uTime.value = calm ? 1 : t;
        wu.uAlert.value += (((stage === "throw" ? 1 : press * 0.6) as number) - (wu.uAlert.value as number)) * (1 - Math.exp(-dt * 10));
        let wx = A.aim.x;
        let wy = A.aim.y + (calm ? 0 : Math.sin(t * 1.9) * A.aim.r * 0.05);
        let wr = A.aim.r * 0.72;
        let wa = 0;
        wu.uStretch.value = 0;
        if (aiming) wa = clamp((ks - 0.05) / 0.4, 0, 1);
        else if (stage === "throw" && !live.current.again) {
          wa = 1;
          wr *= 1 + 0.08 * Math.exp(-kl * 6) + 0.02 * Math.sin(t * 40) * clamp(kl / 0.5, 0, 1);
        } else if (stage === "suck" && !live.current.again) {
          const q = clamp(ks / 0.46, 0, 1);
          const e = q * q * q;
          const mx = (mouth.x * 0.5 + 0.5) * A.W;
          const my = (0.5 - mouth.y * 0.5) * A.H;
          wx += (mx - wx) * e + Math.sin(q * 9) * A.aim.r * 0.22 * (1 - q) * q * 2;
          wy += (my - wy) * e;
          wr *= 1 - 0.93 * e;
          wu.uStretch.value = Math.sin(Math.PI * Math.min(1, q * 1.1)) * 1.2;
          wa = 1 - clamp((q - 0.9) / 0.1, 0, 1);
        } else if (stage === "fail") {
          const q = clamp(ks / 0.6, 0, 1);
          wx += q * q * A.W * 0.7;
          wy -= q * q * A.H * 0.35;
          wr *= 1 - q * 0.5;
          wa = 1 - q;
        }
        wisp.mesh.visible = wa > 0.01;
        wu.uA.value = wa;
        rectAt(wu as never, wx, wy, wr);

        // 던질 길
        const arcA = mode === "drag" ? clamp((A.hand.y - A.hand.h * 0.5 - finger.y) / 60, 0, 1) : 0;
        arc.u.uA.value += (arcA - (arc.u.uA.value as number)) * (1 - Math.exp(-dt * 12));
        arc.mesh.visible = (arc.u.uA.value as number) > 0.02 && aiming;
        if (arc.mesh.visible) {
          tgt.set(0, 2, 0).applyMatrix4(sq.matrixWorld).project(cam);
          const ax = tgt.x;
          const ay = tgt.y;
          const bx = ndcX(A.aim.x);
          const by = ndcY(A.aim.y + A.aim.r * 0.2);
          const cx = (ax + bx) / 2 + clamp(finger.vx * 0.0005, -0.5, 0.5);
          const cy = Math.max(ay, by) + 0.06;
          for (let i = 0; i < arc.n; i++) {
            const k = i / (arc.n - 1);
            const q = 1 - k;
            arc.at.setXYZ(i, q * q * ax + 2 * q * k * cx + k * k * bx, q * q * ay + 2 * q * k * cy + k * k * by, 0);
          }
          arc.at.needsUpdate = true;
          arc.u.uTime.value = t;
          arc.u.uPx.value = px;
        }

        // 반딧불 · 자국 · 파문 · 빛살 · 조각
        const mu = motes.u;
        mu.uTime.value = calm ? 3 : t;
        mu.uAsp.value = asp;
        mu.uPx.value = px;
        (mu.uTo.value as THREE.Vector2).copy(v2.set(mouth.x, mouth.y));
        mu.uPull.value = stage === "suck" ? clamp(ks / 0.5, 0, 1) : stage === "wobble" ? 1 : Math.max(0, (mu.uPull.value as number) - dt * 1.2);
        mu.uA.value = stage === "wobble" ? 0 : 0.75;
        trail.u.uA.value = mode === "fly" ? 0.9 : Math.max(0, (trail.u.uA.value as number) - dt * 3.5);
        trail.mesh.visible = (trail.u.uA.value as number) > 0.01;
        if (trail.mesh.visible && mode !== "fly") trail.push(tgt.copy(restW).setY(restW.y + 0.6), 0.3);
        const kd = t - landT;
        shock.mesh.visible = landT > 0 && kd < 0.6;
        if (shock.mesh.visible) {
          shock.u.uT.value = ease(kd / 0.6);
          shock.u.uA.value = 1;
          rectAt(shock.u as never, A.rest.x, A.rest.y, A.W * 0.5, A.W * 0.15);
        }
        const rayA = celeT > 0 && stage === "caught" && kc > 0.14 ? Math.min(1, (kc - 0.14) * 6) * (0.28 + 0.72 * Math.exp(-(kc - 0.14) * 1.5)) : 0;
        rays.mesh.visible = rayA > 0.01;
        rays.u.uA.value = rayA;
        rays.u.uTime.value = calm ? 0 : t;
        rectAt(rays.u as never, A.rest.x, A.rest.y - A.rest.h * 0.45, A.W * 0.78);
        burst.mesh.visible = stage === "caught" && kc > 0.14 && kc < 2;
        burst.u.uT.value = kc - 0.14;
        burst.u.uAsp.value = asp;
        burst.u.uPx.value = px;
        (burst.u.uO.value as THREE.Vector2).set(ndcX(A.rest.x), ndcY(A.rest.y - A.rest.h * 0.45));

        renderer.render(scene, cam);
        if (!ready) {
          ready = true;
          live.current.onReady(lite);
        }
      };
      const tmp = new T.Vector3();
      const v3 = (x: number, y: number, z: number) => tmp.set(x, y, z);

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
      // 안 보이는 효과까지 미리 컴파일해 두고 시작(날아가는 도중 처음 그리며 멈칫하지 않게)
      const start = () => {
        if (!dead) raf = requestAnimationFrame(frame);
      };
      measure();
      renderer.compileAsync(scene, cam).then(start, start);
      const lost = () => {
        ready = false;
        live.current.onGone();
      };
      const restored = () => {
        scene.environment = keep(makeEnv(T, renderer)).texture; // 비치는 빛은 저절로 되살아나지 않음
      };
      el.addEventListener("webglcontextlost", lost);
      el.addEventListener("webglcontextrestored", restored);
      cleanup = () => {
        cancelAnimationFrame(raf);
        el.removeEventListener("webglcontextlost", lost);
        el.removeEventListener("webglcontextrestored", restored);
        live.current.onGone();
        api.current = null;
        setPhoto.current = null;
        if (live.current.ctl.current === ctl) live.current.ctl.current = null;
        shot?.dispose();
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
