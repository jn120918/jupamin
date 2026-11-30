// 촬영(포획) 화면 효과 — 모두 화면에 붙은 사각형/점에 셰이더로 그린다(three.js, 그림 파일 없음).
//   photo   찍은 사진을 GL 로: 포착 줌(초점 쪽으로 빨려드는 잔상·색 번짐) · 육각 칸 훑기 · 빨아들이는 소용돌이 · 둘레 어둡게
//   reticle 육각 조준: 줄었다 커지는 육각(타이밍) · 눈금 고리 · 포착 순간 찰칵
//   wisp    정체 모를 도깨비불: 뿔 달린 불꽃, 눈동자가 손가락을 따라봄 · 빨려 들 때 늘어남
//   motes   떠다니는 반딧불(빨아들일 때 병 입으로) · burst 육각 조각 · rays 빛살 · shock 땅 육각 파문 · trail 날아간 자국 · arc 던질 길
import type * as THREE from "three";

type Three = typeof THREE;
type U = Record<string, THREE.IUniform>;

const RECT_V = `uniform vec4 rect; varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(mix(rect.xy, rect.zw, uv), 0.0, 1.0); }`;

const LIB = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < OCT; i++) { s += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }
// 윗변이 평평한 육각(칸 모양) 거리
float sdHex(vec2 p, float r) { p = abs(p); const vec3 k = vec3(-0.8660254, 0.5, 0.5773503);
  p -= 2.0 * min(dot(k.xy, p), 0.0) * k.xy; p -= vec2(clamp(p.x, -k.z * r, k.z * r), r); return length(p) * sign(p.y); }
// 육각 격자: x = 칸 테두리까지 거리(0 = 테두리), yz = 칸 번호
vec3 hexGrid(vec2 p) { p = p.yx; const vec2 s = vec2(1.0, 1.7320508); vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
  vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s); vec4 b = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy) : vec4(h.zw, c.zw + 0.5);
  vec2 q = abs(b.xy); return vec3(0.5 - max(dot(q, s * 0.5), q.x), b.zw); }
const vec3 LIME = vec3(0.824, 0.961, 0.29);
const vec3 MINT = vec3(0.42, 0.95, 0.78);
const vec3 GOLD = vec3(1.0, 0.86, 0.46);
`;

/** 더하기 섞기(투명 캔버스에서도 아래 화면에 빛만 더해지게 알파는 그대로) · 미리 곱한 섞기 */
const addMix = (T: Three) => ({ blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }) as const;
const preMix = (T: Three) => ({ blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor }) as const;

function quad(T: Three, frag: string, uniforms: U, order: number, add: boolean, oct: number) {
  const u: U = { rect: { value: new T.Vector4(-1, -1, 1, 1) }, uTime: { value: 0 }, uA: { value: 0 }, ...uniforms };
  const mat = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: RECT_V,
    fragmentShader: `precision highp float;\n#define OCT ${oct}\nvarying vec2 vUv; uniform float uTime; uniform float uA;\n${LIB}\n${frag}`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    ...(add ? addMix(T) : preMix(T)),
    toneMapped: false,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  return { mesh, u, dispose: () => (mesh.geometry.dispose(), mat.dispose()) };
}

export function makePhoto(T: Three, lite: boolean) {
  const taps = lite ? 1 : 9;
  return quad(
    T,
    `uniform sampler2D tex; uniform float uHas, uAsp, uZoom, uBlur, uAb, uDim, uSat, uSwirl, uScan, uGrid, uBeat;
    uniform vec2 uCover, uC, uM;
    vec3 pick(vec2 p) { vec2 q = (p - 0.5) * uCover + 0.5; return texture2D(tex, q).rgb; }
    void main() {
      vec2 d = (vUv - uC) * vec2(uAsp, 1.0);
      float r = length(d);
      vec3 col;
      if (uHas > 0.5) {
        // 소용돌이: 초점 둘레가 감기며 병 입 쪽으로 끌려감
        float g = exp(-r * r * 7.0) * uSwirl;
        float a = g * 4.2; float s = sin(a), c = cos(a);
        vec2 q = mat2(c, -s, s, c) * d * (1.0 + g * 1.5);
        vec2 p = uC + q / vec2(uAsp, 1.0) - (uM - uC) * g * 0.55;
        p = uC + (p - uC) / uZoom;
        vec2 dir = p - uC;
        if (uBlur + abs(uAb) < 0.002) { col = pick(p); } else {
        vec3 sum = vec3(0.0); float w = 0.0;
        for (int i = 0; i < ${taps}; i++) {
          float k = float(i) / ${taps}.0;
          vec2 o = dir * (1.0 - uBlur * k);
          float ww = 1.0 - k * 0.6;
          sum += vec3(pick(uC + o * (1.0 + uAb)).r, pick(uC + o).g, pick(uC + o * (1.0 - uAb)).b) * ww; w += ww;
        }
        col = sum / w; }
      } else {
        col = mix(vec3(0.075, 0.105, 0.16), vec3(0.03, 0.045, 0.075), smoothstep(0.1, 0.9, r));
      }
      float gray = dot(col, vec3(0.3, 0.59, 0.11));
      col = mix(col, vec3(gray) * vec3(0.8, 0.95, 1.05), uSat * smoothstep(0.16, 0.5, r));
      col *= 1.0 - uDim * smoothstep(0.08, 0.72, r + uBeat);
      // 육각 칸 훑기
      vec3 hx = hexGrid(d * 13.0);
      float ln = smoothstep(0.075, 0.0, hx.x);
      float fk = (r - uScan) * 9.0; float front = exp(-fk * fk);
      float trail = smoothstep(uScan, uScan - 0.5, r) * smoothstep(-0.02, 0.1, uScan - r);
      float tw = 0.5 + 0.5 * sin(uTime * 3.0 + hash(hx.yz) * 6.28);
      float fade = 1.0 - smoothstep(0.9, 1.5, uScan);
      col += LIME * (ln * front * 0.95 + front * 0.13 + step(0.72, hash(hx.yz + 3.0)) * front * 0.3) * fade;
      col += MINT * ln * trail * 0.1 * tw * fade;
      col += LIME * ln * uGrid * (0.05 + 0.1 * tw) * smoothstep(0.95, 0.2, r);
      gl_FragColor = vec4(col * uA, uA);
    }`,
    {
      tex: { value: null }, uHas: { value: 0 }, uAsp: { value: 1 }, uZoom: { value: 1 }, uBlur: { value: 0 }, uAb: { value: 0 }, uDim: { value: 0 }, uSat: { value: 0 },
      uSwirl: { value: 0 }, uScan: { value: 9 }, uGrid: { value: 0 }, uBeat: { value: 0 }, uCover: { value: new T.Vector2(1, 1) }, uC: { value: new T.Vector2(0.5, 0.6) }, uM: { value: new T.Vector2(0.5, 0.4) },
    },
    -20,
    false,
    2,
  );
}

export function makeReticle(T: Three) {
  return quad(
    T,
    `uniform float uRing, uHot, uLock, uPress;
    float ln(float d, float w) { float f = fwidth(d); return smoothstep(w + f, w - f, abs(d)); }
    void main() {
      vec2 p = (vUv - 0.5) * 2.0; float r = length(p); float an = atan(p.y, p.x);
      vec3 hot = mix(LIME, GOLD, uHot);
      float a = 0.0; vec3 c = vec3(0.0);
      // 바깥 눈금 고리(천천히 돎) + 세 호
      float rot = an + uTime * 0.25;
      float tick = smoothstep(0.75, 0.9, cos(rot * 72.0)) * step(0.885, r) * step(r, 0.915 + 0.025 * step(0.97, cos(rot * 12.0)));
      float arc = ln(r - 0.955, 0.006) * smoothstep(0.35, 0.6, cos((an - uTime * 0.6) * 3.0));
      c += vec3(0.75, 0.85, 0.9) * tick * 0.45 + hot * arc * 0.8; a += tick * 0.45 + arc * 0.8;
      // 안쪽 기준 육각(완벽 자리) — 점선
      float hi = sdHex(p, 0.36);
      float dash = smoothstep(-0.1, 0.25, sin(an * 18.0 - uTime * 1.4));
      float gi = ln(hi, 0.005) * dash * (0.55 + 0.45 * uHot);
      c += mix(vec3(0.9), GOLD, uHot) * gi; a += gi;
      c += GOLD * smoothstep(0.02, -0.2, hi) * uHot * 0.10; a += smoothstep(0.02, -0.2, hi) * uHot * 0.06;
      // 줄었다 커지는 육각 — 모서리만 굵게, 변은 가늘게
      float R = mix(uRing * 0.72, 0.36, uLock);
      float ro = uLock * 1.0472; mat2 m = mat2(cos(ro), -sin(ro), sin(ro), cos(ro));
      vec2 pr = m * p; float hr = sdHex(pr, R); float ar = atan(pr.y, pr.x);
      float corner = smoothstep(0.8, 0.95, cos(ar * 6.0));
      float thick = ln(hr, 0.014) * corner; float thin = ln(hr, 0.0045) * 0.55; float glow = exp(-abs(hr) * 26.0) * (0.22 + 0.3 * corner + 0.35 * uHot);
      c += hot * (thick + thin + glow); a += max(thick, thin) + glow * 0.5;
      // 잔상 육각
      float h2 = sdHex(p, R + 0.06); float t2 = ln(h2, 0.003) * 0.28; c += hot * t2; a += t2;
      // 네 방향 짧은 선
      float cr = max(step(abs(p.x), 0.006) * step(0.46, abs(p.y)) * step(abs(p.y), 0.53), step(abs(p.y), 0.006) * step(0.46, abs(p.x)) * step(abs(p.x), 0.53));
      c += vec3(0.9) * cr * 0.7; a += cr * 0.7;
      // 포착: 번쩍 퍼지는 육각
      float fl = sin(clamp(uLock, 0.0, 1.0) * 3.14159);
      float hf = sdHex(p, 0.36 + uLock * 0.6); float f1 = exp(-abs(hf) * 14.0) * fl; c += mix(vec3(1.0), LIME, 0.4) * f1 * 1.2; a += f1;
      c += LIME * smoothstep(0.0, -0.3, sdHex(p, 0.5)) * fl * 0.25; a += fl * 0.1 * step(sdHex(p, 0.5), 0.0);
      float press = 1.0 + uPress * 0.35;
      gl_FragColor = vec4(c * press, 0.0) * uA * step(0.0, a);
    }`,
    { uRing: { value: 1 }, uHot: { value: 0 }, uLock: { value: 0 }, uPress: { value: 0 } },
    -10,
    true,
    2,
  );
}

export function makeWisp(T: Three, lite: boolean) {
  return quad(
    T,
    `uniform vec2 uLook; uniform float uAlert, uStretch, uBlink;
    float horn(vec2 p) { // 안으로 굽은 뿔(오른쪽) — 세 점 굽은 선까지 거리
      vec2 A = vec2(0.16, 0.34), B = vec2(0.46, 0.5), C = vec2(0.34, 0.86);
      vec2 a = B - A, b = A - 2.0 * B + C, c = a * 2.0, d = A - p;
      float best = 9.0; float bt = 0.0;
      for (int i = 0; i <= 10; i++) { float t = float(i) / 10.0; float l = length(d + (c + b * t) * t); if (l < best) { best = l; bt = t; } }
      return best - mix(0.13, 0.012, pow(max(bt, 0.0001), 0.85));
    }
    void main() {
      vec2 p = (vUv - 0.5) * 2.4; p.y += 0.18;
      p.x *= 1.0 + uStretch * 1.6; p.y *= 1.0 - uStretch * 0.25;
      float t = uTime;
      // 불꽃 몸: 아래 둥글고 위로 타오름
      vec2 q = p; q.x += sin(q.y * 3.0 + t * 2.2) * 0.05 * smoothstep(-0.2, 1.0, q.y);
      float up = smoothstep(-0.1, 1.2, q.y);
      float n = fbm(vec2(q.x * 2.6, q.y * 2.0 - t * 1.5)) - 0.5;
      float n2 = fbm(vec2(q.x * 5.0 + 9.0, q.y * 3.6 - t * 2.6)) - 0.5;
      float body = length(vec2(q.x * (1.0 + up * 1.25), (q.y + 0.08) * mix(1.05, 0.62, step(-0.08, q.y)))) - 0.5 + n * (0.16 + 0.55 * up) + n2 * 0.14 * up;
      float hd = min(horn(p), horn(vec2(-p.x, p.y))) + n * 0.012;
      float core = min(body, hd);
      float inside = smoothstep(0.03, -0.06, core);
      float rim = exp(-abs(body) * 10.0); float rimH = exp(-abs(hd) * 26.0) * smoothstep(-0.02, 0.12, body);
      float halo = exp(-max(core, 0.0) * 4.2);
      // 속: 짙은 남보라 → 테: 연두·민트 불
      float lick = smoothstep(0.25, 0.75, fbm(vec2(p.x * 3.2, p.y * 2.4 - t * 1.9)) + up * 0.15);
      vec3 dark = mix(vec3(0.035, 0.045, 0.085), vec3(0.07, 0.10, 0.17), smoothstep(-0.5, 0.5, p.y));
      vec3 fire = mix(MINT, LIME, smoothstep(0.1, 0.8, lick + up * 0.3));
      vec3 col = dark * inside;
      // 뿔: 뿌리는 짙고 끝은 연두로 달아오름
      float hin = smoothstep(0.015, -0.03, hd) * smoothstep(-0.02, 0.1, body);
      col = mix(col, mix(vec3(0.05, 0.085, 0.1), LIME, smoothstep(0.42, 0.95, p.y)), hin * 0.9);
      col += mix(MINT, LIME, smoothstep(0.35, 0.8, p.y)) * rimH * 1.1;
      col += fire * (rim * (1.0 - hin * 0.8) * (0.85 + 0.35 * lick) + inside * (1.0 - hin) * lick * smoothstep(-0.42, -0.02, body) * 0.75);
      col += fire * halo * (0.16 + 0.06 * sin(t * 4.0)) * (1.0 - inside);
      // 눈: 치켜뜬 두 눈 + 눈동자(손가락을 따라봄)
      vec2 look = uLook * 0.045;
      for (int s = 0; s < 2; s++) {
        float sg = s == 0 ? -1.0 : 1.0;
        vec2 e = p - vec2(sg * 0.2, 0.02) - look * 0.6;
        float tilt = sg * (0.32 - uAlert * 0.2); e = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * e;
        float open = mix(1.0, 0.06, uBlink) * (1.0 + uAlert * 0.35);
        float ed = length(e / vec2(0.135, 0.085 * open)) - 1.0;
        float cut = smoothstep(0.02, -0.02, e.y - (0.035 + uAlert * 0.06) * open); // 윗눈꺼풀이 눌러 매서운 눈
        float eye = smoothstep(0.08, -0.08, ed) * cut;
        vec2 pu = e - look * 1.2; float pupil = smoothstep(0.034, 0.02, length(pu * vec2(1.35, 0.8)));
        col = mix(col, mix(LIME, vec3(1.0, 1.0, 0.88), smoothstep(0.1, -0.7, ed)) * 1.15, eye);
        col = mix(col, vec3(0.03, 0.05, 0.05), eye * pupil * (1.0 - uBlink));
        col += LIME * exp(-max(ed, 0.0) * 3.2) * 0.22 * cut * inside;
      }
      float alpha = clamp(inside * 0.985 + rim * 0.75 + rimH * 0.8 + halo * 0.2, 0.0, 1.0);
      alpha *= smoothstep(1.2, 0.95, max(abs((vUv.x - 0.5) * 2.4), abs((vUv.y - 0.5) * 2.4)));
      gl_FragColor = vec4(col * smoothstep(1.2, 0.95, max(abs((vUv.x - 0.5) * 2.4), abs((vUv.y - 0.5) * 2.4))), alpha) * uA;
    }`,
    { uLook: { value: new T.Vector2() }, uAlert: { value: 0 }, uStretch: { value: 0 }, uBlink: { value: 0 } },
    -5,
    false,
    lite ? 2 : 4,
  );
}

export function makeRays(T: Three) {
  return quad(
    T,
    `void main() {
      vec2 p = (vUv - 0.5) * 2.0; float r = length(p); float a = atan(p.y, p.x);
      float n = noise(vec2(a * 3.8 + uTime * 0.25, 2.0)) * noise(vec2(a * 7.0 - uTime * 0.4, 7.0));
      n += noise(vec2((a + 6.2831853) * 3.8 + uTime * 0.25, 2.0)) * 0.12;
      float ray = smoothstep(0.12, 0.6, n) * smoothstep(1.0, 0.12, r);
      float core = exp(-r * 5.0);
      gl_FragColor = vec4(mix(LIME, GOLD, 0.25) * (ray * 0.8 + core * 0.75), 1.0) * uA;
    }`,
    {},
    -4,
    true,
    2,
  );
}

export function makeShock(T: Three) {
  return quad(
    T,
    `uniform float uT;
    void main() {
      vec2 p = (vUv - 0.5) * 2.0; float h = sdHex(p, 0.1 + uT * 0.85);
      float w = mix(0.07, 0.01, uT); float lk = h / w; float l = exp(-lk * lk);
      float h2 = sdHex(p, 0.06 + uT * 0.55); float mk = h2 / (w * 0.6); float l2 = exp(-mk * mk) * 0.5;
      gl_FragColor = vec4(mix(vec3(1.0, 1.0, 0.92), LIME, smoothstep(0.0, 0.5, uT)) * (l + l2) * (1.0 - uT), 1.0) * uA;
    }`,
    { uT: { value: 1 } },
    -3,
    true,
    2,
  );
}

const POINT_F = `precision highp float; varying float vA; varying vec3 vC; uniform float uHexy;
void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; vec2 q = abs(p.yx);
  float hex = max(dot(q, vec2(0.8660254, 0.5)), q.y);
  float a = uHexy > 0.5 ? smoothstep(0.78, 0.66, hex) : exp(-dot(p, p) * 4.5);
  gl_FragColor = vec4(vC * a * vA, a * vA); }`;

/** 떠다니는 반딧불 — uPull 만큼 uTo(병 입)로 휘감겨 빨려 든다 */
export function makeMotes(T: Three, n: number) {
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("seed", new T.Float32BufferAttribute(Array.from({ length: n * 4 }, () => Math.random()), 4));
  const u: U = { uTime: { value: 0 }, uPull: { value: 0 }, uTo: { value: new T.Vector2() }, uAsp: { value: 1 }, uPx: { value: 1 }, uA: { value: 1 }, uHexy: { value: 0 } };
  const m = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: `attribute vec4 seed; uniform float uTime, uPull, uAsp, uPx, uA; uniform vec2 uTo; varying float vA; varying vec3 vC;
    void main() {
      float t = uTime * (0.12 + seed.z * 0.2) + seed.w * 40.0;
      vec2 p = vec2(seed.x * 2.0 - 1.0 + sin(t * 1.7) * 0.12, fract(seed.y + t * 0.07) * 2.0 - 1.0 + cos(t * 2.1) * 0.06);
      float k = smoothstep(seed.z * 0.45, 0.55 + seed.z * 0.45, uPull);
      vec2 d = (p - uTo) * vec2(uAsp, 1.0); float a = k * 5.0; d = mat2(cos(a), -sin(a), sin(a), cos(a)) * d * (1.0 - k);
      p = uTo + d / vec2(uAsp, 1.0);
      gl_Position = vec4(p, 0.0, 1.0);
      float tw = 0.45 + 0.55 * sin(uTime * (1.5 + seed.x * 2.5) + seed.y * 20.0);
      vA = uA * max(0.0, tw) * (0.25 + 0.75 * seed.z) * (1.0 + k * 1.5) * step(k, 0.995);
      vC = mix(vec3(0.824, 0.961, 0.29), vec3(1.0, 0.86, 0.46), step(0.75, seed.w));
      gl_PointSize = uPx * (3.0 + seed.z * 7.0) * (1.0 + k);
    }`,
    fragmentShader: POINT_F,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    ...addMix(T),
    toneMapped: false,
  });
  const mesh = new T.Points(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -6;
  return { mesh, u, dispose: () => (g.dispose(), m.dispose()) };
}

/** 봉인 순간 터지는 육각 조각 */
export function makeBurst(T: Three, n: number) {
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute("seed", new T.Float32BufferAttribute(Array.from({ length: n * 4 }, () => Math.random()), 4));
  const u: U = { uT: { value: 9 }, uO: { value: new T.Vector2() }, uAsp: { value: 1 }, uPx: { value: 1 }, uHexy: { value: 1 }, uTint: { value: new T.Vector3(0.824, 0.961, 0.29) } };
  const m = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: `attribute vec4 seed; uniform float uT, uAsp, uPx; uniform vec2 uO; uniform vec3 uTint; varying float vA; varying vec3 vC;
    void main() {
      float life = 0.7 + seed.z * 0.9; float k = clamp(uT / life, 0.0, 1.0); float a = seed.x * 6.2831853; float sp = 0.25 + seed.y * 0.95;
      float e = 1.0 - exp(-uT * 4.2); vec2 d = vec2(cos(a), sin(a)) * sp * e * 0.62; d.y += 0.16 * e - 0.42 * uT * uT * 0.5;
      d.x += sin(uT * 6.0 + seed.w * 20.0) * 0.015;
      gl_Position = vec4(uO + d / vec2(uAsp, 1.0), 0.0, 1.0);
      float flip = abs(cos(uT * (5.0 + seed.w * 9.0) + seed.w * 9.0));
      vA = (1.0 - k) * step(0.0, uT) * step(uT, life) * (0.35 + 0.65 * flip);
      vC = mix(uTint, seed.w > 0.6 ? vec3(1.0, 0.86, 0.46) : vec3(0.95, 1.0, 0.95), step(0.5, seed.w));
      gl_PointSize = uPx * (4.0 + seed.z * 11.0) * (1.0 - k * 0.5);
    }`,
    fragmentShader: POINT_F,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    ...addMix(T),
    toneMapped: false,
  });
  const mesh = new T.Points(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return { mesh, u, dispose: () => (g.dispose(), m.dispose()) };
}

/** 던질 길(점) — 손에서 과녁까지 */
export function makeArc(T: Three, n = 16) {
  const g = new T.BufferGeometry();
  const at = new T.Float32BufferAttribute(new Float32Array(n * 3), 3);
  g.setAttribute("position", at);
  g.setAttribute("k", new T.Float32BufferAttribute(Array.from({ length: n }, (_, i) => i / (n - 1)), 1));
  const u: U = { uTime: { value: 0 }, uPx: { value: 1 }, uA: { value: 0 }, uHexy: { value: 1 } };
  const m = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: `attribute float k; uniform float uTime, uPx, uA; varying float vA; varying vec3 vC;
    void main() { gl_Position = vec4(position, 1.0); float rk = fract(k - uTime * 0.9) * 4.0 - 0.6; float run = exp(-rk * rk * 3.0);
      vA = uA * (0.25 + 0.75 * run) * smoothstep(0.0, 0.12, k) * (1.0 - k * 0.35); vC = vec3(0.824, 0.961, 0.29); gl_PointSize = uPx * mix(11.0, 5.0, k) * (1.0 + run * 0.4); }`,
    fragmentShader: POINT_F,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    ...addMix(T),
    toneMapped: false,
  });
  const mesh = new T.Points(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return { mesh, u, at, n, dispose: () => (g.dispose(), m.dispose()) };
}

/** 날아간 자국(빛 리본) — 매 장면 앞에 점 하나를 더하고 뒤는 사라진다 */
export function makeTrail(T: Three, n = 26) {
  const g = new T.BufferGeometry();
  const at = new T.Float32BufferAttribute(new Float32Array(n * 2 * 3), 3);
  g.setAttribute("position", at);
  g.setAttribute("k", new T.Float32BufferAttribute(Array.from({ length: n * 2 }, (_, i) => Math.floor(i / 2) / (n - 1)), 1));
  g.setAttribute("side", new T.Float32BufferAttribute(Array.from({ length: n * 2 }, (_, i) => (i % 2 ? 1 : -1)), 1));
  const idx: number[] = [];
  for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  g.setIndex(idx);
  const u: U = { uA: { value: 0 } };
  const m = new T.ShaderMaterial({
    uniforms: u,
    vertexShader: `attribute float k; attribute float side; varying float vK; varying float vS; void main() { vK = k; vS = side; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `precision highp float; varying float vK; varying float vS; uniform float uA;
    void main() { float e = 1.0 - abs(vS); float a = pow(max(1.0 - vK, 0.0001), 1.6) * (e * 0.5 + pow(max(e, 0.0001), 6.0)); vec3 c = mix(vec3(1.0, 1.0, 0.9), vec3(0.55, 0.95, 0.35), smoothstep(0.0, 0.5, vK)); gl_FragColor = vec4(c * a, a) * uA; }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: T.DoubleSide,
    ...addMix(T),
    toneMapped: false,
  });
  const mesh = new T.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -2;
  const pts = Array.from({ length: n }, () => new T.Vector3());
  const a = new T.Vector3();
  return {
    mesh,
    u,
    reset: (p: THREE.Vector3) => pts.forEach((q) => q.copy(p)),
    push: (p: THREE.Vector3, w: number) => {
      pts.unshift(pts.pop()!.copy(p));
      for (let i = 0; i < n; i++) {
        a.subVectors(pts[Math.max(0, i - 1)], pts[Math.min(n - 1, i + 1)]);
        const l = Math.hypot(a.x, a.y) || 1;
        const k = w * (1 - i / n);
        at.setXYZ(i * 2, pts[i].x - (a.y / l) * k, pts[i].y + (a.x / l) * k, pts[i].z);
        at.setXYZ(i * 2 + 1, pts[i].x + (a.y / l) * k, pts[i].y - (a.x / l) * k, pts[i].z);
      }
      at.needsUpdate = true;
    },
    dispose: () => (g.dispose(), m.dispose()),
  };
}
