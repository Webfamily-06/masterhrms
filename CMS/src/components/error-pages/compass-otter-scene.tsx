"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildCompassOtterCodeGeometries } from "./compass-otter-glyphs";

export interface CompassOtterController {
  triggerJoyHop: () => void;
  kickLeftEar: () => void;
  kickRightEar: () => void;
}

export interface CompassOtterSceneProps {
  code?: string;
  brandRef?: React.RefObject<HTMLElement | null>;
  actionRef?: React.RefObject<HTMLElement | null>;
  ctaRef?: React.RefObject<HTMLElement | null>;
  controllerRef?: React.MutableRefObject<CompassOtterController | null>;
  /** When false, sizes to its parent container instead of the full viewport. */
  fullViewport?: boolean;
  /** Slight vertical shift (fraction of stage height) to leave extra bottom room for inline forms. */
  feetYFraction?: number;
}

// ---------------------------------------------------------------------------
// Rig: every landmark of otter.webp (835 x 1624 RGBA) in image pixels
// ---------------------------------------------------------------------------
const RIG = {
  size: [835, 1624] as const,
  visTop: 35,
  feetY: 1609,
  midX: 418,
  head: { mask: [418, 330, 400, 330] as const, neck: [418, 682] as const },
  depth: {
    head: [418, 400, 330, 330] as const,
    muzzle: [415, 529, 170, 112] as const,
    nose: [413.5, 487, 62, 54] as const,
    z: [1.0, 0.45, 0.25] as const,
  },
  earL: { pivot: [140, 249] as const, c: [90, 204] as const, r: 64 },
  earR: { pivot: [695, 249] as const, c: [734, 204] as const, r: 64 },
  browL: [215, 235, 92, 40] as const,
  browR: [593, 235, 92, 40] as const,
  tail: { pivot: [140, 1486] as const, c: [63, 1458] as const, r: 95 },
  feet: [
    [213, 1606] as const,
    [543, 1606] as const,
  ],
  eyeMask: { origin: [173.72, 320.79] as const, size: [488.4, 155.4] as const },
  eyeL: {
    c: [263.95, 396.74] as const,
    half: 75.98,
    rx: 80.14,
    ry: 69.3,
    iris: 59.02,
    gain: 1.0,
    mirror: 1,
  },
  eyeR: {
    c: [570.14, 397.49] as const,
    half: 75.73,
    rx: 79.03,
    ry: 67.78,
    iris: 59.9,
    gain: 0.93,
    mirror: -1,
  },
  pupil: 0.579,
};
const PAD = 48;

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = vec2(uv.x, 1.0 - uv.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const OTTER_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uTex, uIris, uMask;
  uniform vec2 uSize;
  uniform vec4 uQuad;
  uniform float uLod;
  uniform vec2 uFeet, uBodyScale, uBodyT;
  uniform float uLean;
  uniform vec4 uTail; uniform float uTailR, uTailAng;
  uniform vec4 uHeadMask; uniform vec2 uNeck, uHeadT, uYawPitch; uniform float uRoll;
  uniform vec4 uDHead, uDMuzzle, uDNose; uniform vec3 uDepthZ;
  uniform vec4 uEarL, uEarR; uniform float uEarRad; uniform vec2 uEarAng;
  uniform vec4 uBrowL, uBrowR; uniform vec2 uBrowLift;
  uniform vec4 uMaskRect;
  uniform vec4 uEyeL, uEyeR;
  uniform vec4 uEyePL, uEyePR;
  uniform vec4 uGazeL, uGazeR;
  uniform vec4 uCatchL, uCatchR;
  uniform vec2 uBlink;

  vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
  float bump(vec2 p, vec4 e) { vec2 d = (p - e.xy) / e.zw; float k = max(0.0, 1.0 - dot(d, d)); return k * k; }

  vec4 tex(vec2 s) {
    vec2 uv = s / uSize;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
    return textureLod(uTex, uv, uLod);
  }

  vec2 warp(vec2 q) {
    vec2 v = rot(q - uFeet - uBodyT, -uLean) / uBodyScale;
    vec2 s = uFeet + v;
    float wt = 1.0 - smoothstep(0.5, 1.0, length((s - uTail.zw) / uTailR));
    s = uTail.xy + rot(s - uTail.xy, -uTailAng * wt);
    float wh = 1.0 - smoothstep(0.82, 1.22, length((s - uHeadMask.xy) / uHeadMask.zw));
    if (wh > 0.0) {
      s -= uHeadT * wh;
      s = uNeck + rot(s - uNeck, -uRoll * wh);
      float z = uDepthZ.x * bump(s, uDHead) + uDepthZ.y * bump(s, uDMuzzle) + uDepthZ.z * bump(s, uDNose);
      s -= uYawPitch * z * wh;
      float wl = 1.0 - smoothstep(0.45, 1.0, length(s - uEarL.zw) / uEarRad);
      s = uEarL.xy + rot(s - uEarL.xy, -uEarAng.x * wl);
      float wr = 1.0 - smoothstep(0.45, 1.0, length(s - uEarR.zw) / uEarRad);
      s = uEarR.xy + rot(s - uEarR.xy, -uEarAng.y * wr);
      s.y += (uBrowLift.x * bump(s, uBrowL) + uBrowLift.y * bump(s, uBrowR)) * wh;
    }
    return s;
  }

  vec4 eye(vec2 s, vec4 E, vec4 P, vec4 G, vec4 C, float bl, float md) {
    vec2 e = (s - E.xy) / E.zw;
    float sq = sqrt(max(0.0, 1.0 - e.x * e.x));
    float U = mix(-1.0, 0.62, bl) * sq;
    float Lo = mix(1.0, 0.62, smoothstep(0.25, 1.0, bl)) * sq;
    if (e.y < U) {
      float D = U + sq, off = min(D, 0.24), band = min(D, 0.3);
      float sy = e.y >= -sq ? -sq - off - band * (U - e.y) / max(D, 1e-4)
                            : e.y - (off + band) * max(0.0, 1.0 - (-sq - e.y) / 0.16);
      vec4 f = tex(vec2(s.x, E.y + sy * E.w));
      float edge = U - e.y;
      float w = smoothstep(0.02, 0.18, bl);
      vec3 c = f.rgb * (1.0 - w * 0.22 * (1.0 - smoothstep(0.0, 0.5, edge)));
      c = mix(c, vec3(0.14, 0.08, 0.045) * f.a, w * 0.92 * (1.0 - smoothstep(0.01, 0.10, edge)));
      return vec4(c, f.a);
    }
    if (e.y > Lo) {
      float D = sq - Lo, off = min(D, 0.06), band = min(D, 0.14);
      float sy = e.y <= sq ? sq + off + band * (e.y - Lo) / max(D, 1e-4)
                           : e.y + (off + band) * max(0.0, 1.0 - (e.y - sq) / 0.16);
      vec4 f = tex(vec2(s.x, E.y + sy * E.w));
      float edge = e.y - Lo;
      vec3 c = mix(f.rgb, vec3(0.24, 0.15, 0.10) * f.a, smoothstep(0.30, 0.60, bl) * 0.7 * (1.0 - smoothstep(0.01, 0.08, edge)));
      return vec4(c, f.a);
    }
    vec2 l = (s - E.xy) / P.x;
    float z = sqrt(max(0.0, 1.0 - dot(l, l)));
    vec3 n = vec3(l, z);
    vec3 g = G.xyz;
    float ca = clamp(dot(n, g), -1.0, 1.0);
    float r = acos(ca) / P.y;
    const vec3 LD = vec3(-0.45, -0.53, 0.72);
    float dif = clamp(dot(n, LD), 0.0, 1.0);
    vec3 col = vec3(0.955, 0.922, 0.882) * P.z * mix(0.80, 1.03, dif);
    col *= mix(vec3(1.0), vec3(0.985, 0.925, 0.89), smoothstep(0.30, 0.90, length(l)));
    col *= 1.0 - 0.10 * (1.0 - smoothstep(1.0, 1.15, r));
    if (r < 1.08) {
      vec3 t1 = normalize(vec3(g.z, 0.0, -g.x));
      vec3 t2 = cross(g, t1);
      vec3 nd = n - g * ca;
      float th = atan(dot(nd, t2), dot(nd, t1));
      float p = G.w;
      float rt = 0.579 + max(r - p, 0.0) / (1.0 - p) * (1.0 - 0.579);
      vec3 ic = texture(uIris, 0.5 + 0.5 * 0.9709 * rt * vec2(cos(th) * P.w, sin(th))).rgb;
      ic *= mix(1.0, 0.48, smoothstep(0.76, 1.0, r));
      vec2 v = (s - E.xy - P.x * g.xy) / (P.x * sin(P.y));
      float side = dot(v, vec2(0.52, 0.85));
      ic *= 0.78 + 0.24 * smoothstep(-0.9, 0.9, side);
      float ann = smoothstep(p - 0.02, p + 0.16, r) * (1.0 - smoothstep(0.66, 0.94, r));
      ic += ic * vec3(0.26, 0.20, 0.06) * smoothstep(0.05, 0.85, side) * ann;
      vec3 pupil = vec3(0.030, 0.019, 0.013) + vec3(0.07, 0.04, 0.015) * smoothstep(0.1, 0.9, dot(v, vec2(0.3, 0.95)));
      ic = mix(pupil, ic, smoothstep(p - 0.025, p + 0.02, r));
      col = mix(col, ic * mix(0.88, 1.0, dif), 1.0 - smoothstep(0.955, 1.045, r));
    }
    float t = e.y - U;
    float occ = 0.72 * pow(1.0 - smoothstep(0.0, 0.60, t), 1.4) + 0.14 * (1.0 - smoothstep(0.0, 1.1, t));
    occ = max(occ, 0.28 * pow(1.0 - smoothstep(0.0, 0.26, Lo - e.y), 1.5));
    col *= mix(vec3(1.0), vec3(0.50, 0.38, 0.31), occ);
    float rim = 0.92 * pow(1.0 - clamp(md * 12.0 / 9.0, 0.0, 1.0), 1.6);
    vec3 rimTone = mix(vec3(0.30, 0.19, 0.13), vec3(0.47, 0.34, 0.26), smoothstep(-0.2, 0.7, e.y));
    col = mix(col, rimTone, rim);
    vec2 lc = l - 0.22 * g.xy;
    float zc2 = 0.3844 - dot(lc, lc);
    if (zc2 > 0.0) {
      vec3 nc = vec3(lc, sqrt(zc2)) / 0.62;
      const vec3 HK = vec3(-0.4013, -0.4414, 0.8026);
      vec3 ax = normalize(vec3(HK.z, 0.0, -HK.x));
      vec3 ay = cross(HK, ax);
      vec2 tp = vec2(dot(nc, ax), dot(nc, ay)) / C.xy;
      float box = pow(pow(abs(tp.x), 4.0) + pow(abs(tp.y), 4.0), 0.25);
      float hk = (1.0 - smoothstep(0.78, 1.04, box)) * step(0.0, dot(nc, HK));
      float gk = 1.0 - 0.28 * clamp(0.5 + 0.35 * (tp.x + tp.y), 0.0, 1.0);
      float sheen = pow(max(dot(nc, HK), 0.0), 18.0) * 0.10;
      const vec3 HF = vec3(0.4986, 0.3390, 0.7978);
      float hf = 1.0 - smoothstep(0.035, 0.075, acos(clamp(dot(nc, HF), -1.0, 1.0)));
      col = 1.0 - (1.0 - col) * (1.0 - sheen);
      col = 1.0 - (1.0 - col) * (1.0 - hk * C.z * gk);
      col = 1.0 - (1.0 - col) * (1.0 - hf * C.w);
    }
    return vec4(col, 1.0);
  }

  void main() {
    vec2 q = uQuad.xy + vUv * uQuad.zw;
    vec2 s = warp(q);
    vec4 base = tex(s);
    vec2 mUv = (s - uMaskRect.xy) / uMaskRect.zw;
    if (mUv.x > 0.0 && mUv.y > 0.0 && mUv.x < 1.0 && mUv.y < 1.0) {
      vec3 md = texture(uMask, mUv).rgb;
      if (md.b > 0.003) {
        bool left = s.x < 0.5 * (uEyeL.x + uEyeR.x);
        vec4 E = left ? uEyeL : uEyeR;
        float bl = left ? uBlink.x : uBlink.y;
        vec2 e = (s - E.xy) / E.zw;
        float sq = sqrt(max(0.0, 1.0 - e.x * e.x));
        bool lid = e.y < mix(-1.0, 0.62, bl) * sq || e.y > mix(1.0, 0.62, smoothstep(0.25, 1.0, bl)) * sq;
        float cov = lid ? md.b : md.r;
        if (cov > 0.003) {
          vec4 ec = left ? eye(s, uEyeL, uEyePL, uGazeL, uCatchL, bl, md.g)
                         : eye(s, uEyeR, uEyePR, uGazeR, uCatchR, bl, md.g);
          base = mix(base, ec, cov);
        }
        float socket = pow(smoothstep(0.05, 1.0, md.b), 1.5) * (1.0 - md.r) * (1.0 - smoothstep(0.24, 0.42, bl));
        base.rgb *= mix(vec3(1.0), vec3(0.58, 0.45, 0.37), 0.62 * socket);
      }
    }
    gl_FragColor = base;
  }
`;

const SHADOW_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform vec4 uQuad; uniform vec2 uC, uF1, uF2; uniform float uLift, uSpread;
  void main() {
    vec2 q = uQuad.xy + vUv * uQuad.zw;
    vec2 d0 = (q - uC) / vec2(330.0 * uSpread, 46.0 * uSpread);
    float broad = exp(-dot(d0, d0) * 2.2) * 0.30;
    vec2 d1 = (q - uF1) / vec2(118.0, 17.0); vec2 d2 = (q - uF2) / vec2(118.0, 17.0);
    float feet = (exp(-dot(d1, d1) * 2.6) + exp(-dot(d2, d2) * 2.6)) * 0.42 * (1.0 - uLift);
    vec2 d3 = (q - uC) / vec2(250.0, 20.0);
    float core = exp(-dot(d3, d3) * 3.0) * 0.22 * (1.0 - uLift);
    float a = clamp(broad * (1.0 - 0.45 * uLift) + feet + core, 0.0, 0.85);
    gl_FragColor = vec4(vec3(0.36, 0.24, 0.09) * a, a);
  }
`;

interface SpringVal {
  x: number;
  v: number;
}
interface KickInput {
  earL?: number;
  earR?: number;
  joy?: number;
}
interface SimState {
  t: number;
  ex: SpringVal;
  ey: SpringVal;
  hx: SpringVal;
  hy: SpringVal;
  cam: SpringVal;
  earL: SpringVal;
  earR: SpringVal;
  lean: SpringVal;
  brow: SpringVal;
  joy: SpringVal;
  pupil: SpringVal;
  lastHead: number | null;
}

const DT = 1 / 120;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function spring(o: SpringVal, target: number, k: number, c: number) {
  o.v += ((target - o.x) * k - o.v * c) * DT;
  o.x += o.v * DT;
}
function blinkAt(t: number, t0: number) {
  const d = t - t0;
  if (d < 0 || d > 0.2) return 0;
  if (d < 0.06) return smooth(0, 0.06, d);
  if (d < 0.085) return 1;
  return 1 - smooth(0.085, 0.2, d);
}

/**
 * DOM/CSS fallback rendered cleanly whenever WebGL is unavailable (e.g. disabled GPU).
 * Composites otter-iris.webp into both exact eye openings so the otter never has blank white eyes.
 */
function CompassOtterDomFallback({ code, feetYFraction }: { code: string; feetYFraction: number }) {
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [blinking, setBlinking] = useState(false);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const nx = Math.max(-1, Math.min(1, (e.clientX / (window.innerWidth || 1) - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, (e.clientY / (window.innerHeight || 1) - 0.42) * 2));
      setGaze({ x: nx, y: ny });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    let timer: ReturnType<typeof setTimeout>;
    const scheduleBlink = () => {
      timer = setTimeout(() => {
        setBlinking(true);
        setTimeout(() => {
          setBlinking(false);
          scheduleBlink();
        }, 145);
      }, 2800 + Math.random() * 2400);
    };
    scheduleBlink();
    return () => {
      window.removeEventListener("pointermove", onMove);
      clearTimeout(timer);
    };
  }, []);

  const eyeShiftX = gaze.x * 16;
  const eyeShiftY = gaze.y * 12;

  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden select-none">
      {/* Large soft cream 3D-styled error code behind the otter */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 flex items-center justify-center font-extrabold tracking-tight"
        style={{
          top: `${Math.round((feetYFraction - 0.53) * 100)}%`,
          fontSize: "clamp(130px, 26vw, 350px)",
          lineHeight: 0.9,
          color: "#FFF9EE",
          textShadow:
            "0 2px 0 #F4E6C9, 0 5px 0 #EEDBB4, 0 9px 0 #E6CD9D, 0 22px 42px rgba(122, 84, 20, 0.24)",
          letterSpacing: "-0.04em",
        }}
      >
        {code}
      </div>

      {/* Otter explorer with precision-composited amber eyes */}
      <div
        className="relative"
        style={{
          height: "min(66vh, 520px)",
          aspectRatio: "835 / 1624",
          transform: `translateY(${Math.round((feetYFraction - 0.72) * 100)}%)`,
        }}
      >
        {/* Floor contact shadow */}
        <div
          aria-hidden="true"
          className="absolute bottom-[0.6%] left-1/2 -translate-x-1/2 rounded-full"
          style={{
            width: "78%",
            height: "4.2%",
            background:
              "radial-gradient(ellipse at center, rgba(92, 61, 22, 0.42) 0%, rgba(92, 61, 22, 0.14) 55%, transparent 78%)",
          }}
        />
        <img
          src="/assets/error-otter/otter.webp"
          alt="MasterHRMS Compass Otter explorer"
          className="h-full w-full object-contain"
          draggable={false}
        />

        {/* Left & Right Eye Overlays (exact RIG coordinates: 31.61%/24.43% and 68.28%/24.48%) */}
        {[
          { left: "31.61%", top: "24.43%" },
          { left: "68.28%", top: "24.48%" },
        ].map((pos, i) => (
          <div
            key={i}
            aria-hidden="true"
            className="absolute overflow-hidden rounded-full"
            style={{
              left: pos.left,
              top: pos.top,
              width: "16.8%",
              height: "7.8%",
              transform: "translate(-50%, -50%)",
              background: "radial-gradient(circle at 40% 35%, #FAF4EC 0%, #E9DED0 100%)",
              boxShadow: "inset 0 2px 4px rgba(58, 36, 20, 0.35)",
            }}
          >
            <div
              className="absolute inset-0 flex items-center justify-center transition-transform duration-100 ease-out"
              style={{ transform: `translate(${eyeShiftX}%, ${eyeShiftY}%)` }}
            >
              <div className="relative flex h-[86%] aspect-square items-center justify-center overflow-hidden rounded-full">
                <img
                  src="/assets/error-otter/otter-iris.webp"
                  alt=""
                  className="h-full w-full object-cover"
                  draggable={false}
                />
                <span className="absolute h-[54%] w-[54%] rounded-full bg-[#180E08]" />
                <span
                  className="absolute rounded-full bg-white/95"
                  style={{ width: "26%", height: "22%", top: "17%", left: "21%" }}
                />
                <span
                  className="absolute rounded-full bg-white/55"
                  style={{ width: "11%", height: "11%", bottom: "20%", right: "22%" }}
                />
              </div>
            </div>
            {/* Upper eyelid blink shutter */}
            <div
              className="absolute inset-x-0 top-0 transition-all duration-100"
              style={{
                height: blinking ? "100%" : "0%",
                backgroundColor: "#78533B",
                borderBottom: blinking ? "2px solid #2A190E" : "none",
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CompassOtterScene({
  code = "404",
  brandRef,
  actionRef,
  ctaRef,
  controllerRef,
  fullViewport = true,
  feetYFraction = 0.76,
}: CompassOtterSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        premultipliedAlpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    let disposed = false;
    let rafId = 0;

    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.VSMShadowMap;

    const numScene = new THREE.Scene();
    const numCam = new THREE.PerspectiveCamera(22, 1, 1, 400);
    const ovScene = new THREE.Scene();
    const ovCam = new THREE.OrthographicCamera(0, 1, 0, -1, -10, 10);

    const numMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff9ee,
      roughness: 0.62,
      metalness: 0,
      sheen: 0.35,
      sheenRoughness: 0.8,
      sheenColor: new THREE.Color(0xffe9b8),
      clearcoat: 0.05,
      clearcoatRoughness: 0.6,
    });

    const numGroup = new THREE.Group();
    numScene.add(numGroup);

    const { geometries: glyphGeoms, totalWidth: codeSpanWidth } = buildCompassOtterCodeGeometries(code);
    glyphGeoms.forEach((g) => {
      const m = new THREE.Mesh(g, numMat);
      m.castShadow = true;
      m.receiveShadow = true;
      numGroup.add(m);
    });

    const floorGeom = new THREE.PlaneGeometry(80, 40);
    const floorMat = new THREE.ShadowMaterial({ color: 0x7a5414, opacity: 0.15 });
    const floor = new THREE.Mesh(floorGeom, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -0.36, 0);
    floor.receiveShadow = true;
    numGroup.add(floor);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    numScene.environment = envTarget.texture;
    numScene.environmentIntensity = 0.42;

    const hemi = new THREE.HemisphereLight(0xffffff, 0xf2cb78, 2.2);
    const glow = new THREE.PointLight(0xfff4de, 260, 0, 2);
    glow.position.set(-11, 17, 15);
    numScene.add(glow);
    numScene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff8ec, 2.6);
    key.position.set(-5, 40, 13);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -20;
    key.shadow.camera.right = 20;
    key.shadow.camera.top = 15;
    key.shadow.camera.bottom = -8;
    key.shadow.camera.near = 10;
    key.shadow.camera.far = 70;
    key.shadow.radius = 18;
    key.shadow.blurSamples = 25;
    key.shadow.bias = -0.0004;
    numGroup.add(key);
    numGroup.add(key.target);
    key.target.position.set(0, 4, 0);

    const fill = new THREE.DirectionalLight(0xffe7b5, 0.7);
    fill.position.set(18, 8, 14);
    numGroup.add(fill);

    const U = {
      uTex: { value: null as THREE.Texture | null },
      uIris: { value: null as THREE.Texture | null },
      uMask: { value: null as THREE.Texture | null },
      uSize: { value: new THREE.Vector2(...RIG.size) },
      uQuad: { value: new THREE.Vector4(-PAD, -PAD, RIG.size[0] + PAD * 2, RIG.size[1] + PAD * 2) },
      uLod: { value: 0 },
      uFeet: { value: new THREE.Vector2(RIG.midX, RIG.feetY) },
      uBodyScale: { value: new THREE.Vector2(1, 1) },
      uBodyT: { value: new THREE.Vector2(0, 0) },
      uLean: { value: 0 },
      uTail: { value: new THREE.Vector4(...RIG.tail.pivot, ...RIG.tail.c) },
      uTailR: { value: RIG.tail.r },
      uTailAng: { value: 0 },
      uHeadMask: { value: new THREE.Vector4(...RIG.head.mask) },
      uNeck: { value: new THREE.Vector2(...RIG.head.neck) },
      uHeadT: { value: new THREE.Vector2() },
      uYawPitch: { value: new THREE.Vector2() },
      uRoll: { value: 0 },
      uDHead: { value: new THREE.Vector4(...RIG.depth.head) },
      uDMuzzle: { value: new THREE.Vector4(...RIG.depth.muzzle) },
      uDNose: { value: new THREE.Vector4(...RIG.depth.nose) },
      uDepthZ: { value: new THREE.Vector3(...RIG.depth.z) },
      uEarL: { value: new THREE.Vector4(...RIG.earL.pivot, ...RIG.earL.c) },
      uEarR: { value: new THREE.Vector4(...RIG.earR.pivot, ...RIG.earR.c) },
      uEarRad: { value: RIG.earL.r },
      uEarAng: { value: new THREE.Vector2() },
      uBrowL: { value: new THREE.Vector4(...RIG.browL) },
      uBrowR: { value: new THREE.Vector4(...RIG.browR) },
      uBrowLift: { value: new THREE.Vector2() },
      uMaskRect: { value: new THREE.Vector4(...RIG.eyeMask.origin, ...RIG.eyeMask.size) },
      uEyeL: { value: new THREE.Vector4(...RIG.eyeL.c, RIG.eyeL.rx, RIG.eyeL.ry) },
      uEyeR: { value: new THREE.Vector4(...RIG.eyeR.c, RIG.eyeR.rx, RIG.eyeR.ry) },
      uEyePL: { value: new THREE.Vector4() },
      uEyePR: { value: new THREE.Vector4() },
      uGazeL: { value: new THREE.Vector4(0, 0, 1, RIG.pupil) },
      uGazeR: { value: new THREE.Vector4(0, 0, 1, RIG.pupil) },
      uCatchL: { value: new THREE.Vector4() },
      uCatchR: { value: new THREE.Vector4() },
      uBlink: { value: new THREE.Vector2() },
    };

    for (const [E, P, C, strength] of [
      [RIG.eyeL, U.uEyePL, U.uCatchL, 0.97],
      [RIG.eyeR, U.uEyePR, U.uCatchR, 0.9],
    ] as const) {
      const Rs = 1.24 * E.half;
      P.value.set(Rs, Math.asin(E.iris / Rs), E.gain, E.mirror);
      C.value.set(0.2, 0.16, strength, 0.32);
    }

    const otterMat = new THREE.ShaderMaterial({
      uniforms: U,
      vertexShader: VERT,
      fragmentShader: OTTER_FRAG,
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
    });

    const shadowU = {
      uQuad: { value: new THREE.Vector4(RIG.midX - 520, RIG.feetY - 110, 1040, 220) },
      uC: { value: new THREE.Vector2(RIG.midX + 6, RIG.feetY - 4) },
      uF1: { value: new THREE.Vector2(...RIG.feet[0]) },
      uF2: { value: new THREE.Vector2(...RIG.feet[1]) },
      uLift: { value: 0 },
      uSpread: { value: 1 },
    };

    const shadowMat = new THREE.ShaderMaterial({
      uniforms: shadowU,
      vertexShader: VERT,
      fragmentShader: SHADOW_FRAG,
      transparent: true,
      premultipliedAlpha: true,
      depthTest: false,
      depthWrite: false,
    });

    const quadGeom = new THREE.PlaneGeometry(1, 1);
    const otterMesh = new THREE.Mesh(quadGeom, otterMat);
    const shadowMesh = new THREE.Mesh(quadGeom, shadowMat);
    ovScene.add(shadowMesh);
    ovScene.add(otterMesh);

    const L = {
      vw: 1,
      vh: 1,
      k: 1,
      ox: 0,
      oy: 0,
      dpr: 1,
      ppu: 1,
      camD: 30,
      eyeL: [0, 0] as [number, number],
      eyeR: [0, 0] as [number, number],
      head: [0, 0] as [number, number],
      rectLeft: 0,
      rectTop: 0,
    };

    function layout() {
      const rect = fullViewport
        ? { width: window.innerWidth, height: window.innerHeight, left: 0, top: 0 }
        : container!.getBoundingClientRect();
      const vw = Math.max(1, rect.width);
      const vh = Math.max(1, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      L.vw = vw;
      L.vh = vh;
      L.dpr = dpr;
      L.rectLeft = rect.left;
      L.rectTop = rect.top;

      renderer.setPixelRatio(dpr);
      renderer.setSize(vw, vh, false);

      const visH = RIG.feetY - RIG.visTop;
      const heightRatio = Math.min(0.725, feetYFraction - 0.035);
      L.k = Math.min((heightRatio * vh) / visH, (0.9 * vw) / RIG.size[0]);
      const feetCss = vh * feetYFraction;

      const bEl = brandRef?.current;
      const sEl = actionRef?.current;
      if (bEl && sEl) {
        const bR = bEl.getBoundingClientRect();
        const sR = sEl.getBoundingClientRect();
        const bRight = bR.right - L.rectLeft;
        const sLeft = sR.left - L.rectLeft;
        const headerBottom = Math.max(bR.bottom, sR.bottom) - L.rectTop;
        if (vw / 2 - 386 * L.k < bRight + 12 || vw / 2 + 386 * L.k > sLeft - 12) {
          L.k = Math.min(L.k, Math.max(0.08, (feetCss - (headerBottom + 14)) / visH));
        }
      }

      L.ox = vw / 2 - RIG.midX * L.k;
      L.oy = feetCss - RIG.feetY * L.k;
      const toCss = (p: readonly [number, number]): [number, number] => [
        L.ox + p[0] * L.k,
        L.oy + p[1] * L.k,
      ];
      L.eyeL = toCss(RIG.eyeL.c);
      L.eyeR = toCss(RIG.eyeR.c);
      L.head = toCss([RIG.midX, 400]);

      ovCam.left = 0;
      ovCam.right = vw;
      ovCam.top = 0;
      ovCam.bottom = -vh;
      ovCam.updateProjectionMatrix();

      const place = (mesh: THREE.Mesh, quad: THREE.Vector4) => {
        mesh.scale.set(quad.z * L.k, quad.w * L.k, 1);
        mesh.position.set(L.ox + (quad.x + quad.z / 2) * L.k, -(L.oy + (quad.y + quad.w / 2) * L.k), 0);
      };
      place(otterMesh, U.uQuad.value);
      place(shadowMesh, shadowU.uQuad.value);
      U.uLod.value = Math.max(0, Math.log2(1 / Math.max(0.001, L.k * dpr)) - 0.35);

      const Hn = Math.min(vh * 0.5, ((vw * (vw < 600 ? 0.92 : 0.82)) / Math.max(codeSpanWidth, 16)) * 10);
      L.ppu = Hn / 10;
      numCam.aspect = vw / vh;
      numCam.updateProjectionMatrix();
      L.camD = vh / L.ppu / (2 * Math.tan(THREE.MathUtils.degToRad(numCam.fov / 2)));
      const baselineFraction = feetYFraction - 0.055;
      numGroup.position.set(0, (vh / 2 - vh * baselineFraction) / L.ppu, 0);
    }

    function newState(px: number, py: number): SimState {
      return {
        t: 0,
        ex: { x: px, v: 0 },
        ey: { x: py, v: 0 },
        hx: { x: px, v: 0 },
        hy: { x: py, v: 0 },
        cam: { x: 0, v: 0 },
        earL: { x: 0, v: 0 },
        earR: { x: 0, v: 0 },
        lean: { x: 0, v: 0 },
        brow: { x: 0, v: 0 },
        joy: { x: 0, v: 0 },
        pupil: { x: RIG.pupil, v: 0 },
        lastHead: null,
      };
    }

    function headYawNorm(S: SimState) {
      return Math.tanh((S.hx.x - L.head[0]) / 480) * (1 - S.cam.x * 0.85);
    }

    function step(S: SimState, inp: { px: number; py: number; cam: number; kick: KickInput | null }) {
      S.t += DT;
      spring(S.ex, inp.px, 280, 26);
      spring(S.ey, inp.py, 280, 26);
      spring(S.hx, inp.px, 110, 18);
      spring(S.hy, inp.py, 110, 18);
      spring(S.cam, inp.cam, 70, 16);
      const head = headYawNorm(S);
      const headVel = S.lastHead === null ? 0 : (head - S.lastHead) / DT;
      S.lastHead = head;
      S.earL.v += (-headVel * 1.6 + (inp.kick?.earL || 0)) * DT * 60;
      S.earR.v += (headVel * 1.6 + (inp.kick?.earR || 0)) * DT * 60;
      spring(S.earL, 0, 85, 9);
      spring(S.earR, 0, 85, 9);
      spring(
        S.lean,
        Math.max(-1, Math.min(1, (inp.px - L.vw / 2) / (L.vw * 0.5))) * 0.032 * (1 - S.cam.x * 0.6),
        40,
        12
      );
      if (inp.kick?.joy) S.joy.v += inp.kick.joy;
      spring(S.joy, 0, 60, 7.5);
      const up = Math.max(0, -(S.hy.x - L.head[1]) / 420);
      spring(S.brow, Math.min(1, up) * 0.6 + Math.max(0, S.joy.x) * 1.2 + S.cam.x * 0.25, 120, 16);
      spring(S.pupil, RIG.pupil + 0.07 * Math.min(1, Math.max(0, S.joy.x)) + 0.02 * S.cam.x, 90, 14);
    }

    function apply(S: SimState, blink: number, time: number) {
      const vw = L.vw;
      const hyN = headYawNorm(S);
      const hpN = Math.tanh((S.hy.x - L.head[1]) / 420) * (1 - S.cam.x * 0.85);
      const joy = S.joy.x;
      U.uHeadT.value.set(hyN * 12, hpN * 8 - Math.max(0, joy) * 3);
      U.uYawPitch.value.set(hyN * 20, hpN * 12);
      U.uRoll.value = hyN * 0.07 + Math.sin(time * 0.9) * 0.008 + joy * 0.02;
      U.uEarAng.value.set(
        S.earL.x * 0.09 - Math.max(0, joy) * 0.1,
        S.earR.x * 0.09 + Math.max(0, joy) * 0.1
      );
      U.uBrowLift.value.set(S.brow.x * 7.5, S.brow.x * 7.5);

      const breath = prefersReducedMotion ? 0 : Math.sin(time * Math.PI * 2 * 0.28);
      const hop = Math.max(0, joy);
      U.uLean.value = S.lean.x;
      U.uBodyScale.value.set(1 - 0.002 * breath - 0.006 * hop, 1 + 0.0055 * breath + 0.012 * hop);
      U.uBodyT.value.set(0, -hop * 14);
      U.uTailAng.value = (prefersReducedMotion ? 0 : 0.05 * Math.sin(time * Math.PI * 2 * 0.45 + 0.6)) + S.lean.x * 0.6;
      shadowU.uLift.value = Math.min(0.6, hop * 0.9);
      shadowU.uSpread.value = 1 + hop * 0.1;
      shadowU.uC.value.set(RIG.midX + 6 + S.lean.x * 260, RIG.feetY - 4);

      const headYaw = hyN * 0.22;
      const headPitch = hpN * 0.16;
      const Dz = 640;
      for (const [ec, G] of [
        [L.eyeL, U.uGazeL],
        [L.eyeR, U.uGazeR],
      ] as const) {
        let yaw = Math.atan2(S.ex.x - ec[0], Dz) - headYaw;
        let pitch = Math.atan2(S.ey.x - ec[1], Dz) - headPitch;
        yaw = 0.52 * Math.tanh(yaw / 0.52);
        pitch = 0.36 * Math.tanh(pitch / 0.36);
        yaw *= 1 - S.cam.x;
        pitch *= 1 - S.cam.x;
        G.value.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch), S.pupil.x);
      }

      const look = Math.atan2(S.ey.x - (L.eyeL[1] + L.eyeR[1]) / 2, Dz) - headPitch;
      const droop = 0.22 * smooth(0.06, 0.36, look * (1 - S.cam.x));
      const b = Math.max(blink, droop);
      U.uBlink.value.set(b, b);

      const camX = Math.tanh((S.hx.x - vw / 2) / (vw * 0.5)) * 2.2;
      const camY = Math.tanh((S.hy.x - L.vh * 0.45) / (L.vh * 0.5)) * 1.1;
      numCam.position.set(camX, -camY, L.camD);
      numCam.lookAt(0, 0, 9);
    }

    function render() {
      renderer.clear();
      renderer.render(numScene, numCam);
      renderer.render(ovScene, ovCam);
    }

    const live = {
      S: null as SimState | null,
      px: 0,
      py: 0,
      lastMove: -10,
      time: 0,
      acc: 0,
      last: 0,
      nextBlink: 2.2,
      blinkT: -10,
      camUntil: -1,
      kick: null as KickInput | null,
    };

    const triggerJoyHop = () => {
      live.kick = { joy: 9, earL: 1.5, earR: -1.5 };
      live.camUntil = live.time + 1.4;
      live.blinkT = live.time + 0.5;
    };
    const kickLeftEar = () => {
      live.kick = { earL: 2.6 };
    };
    const kickRightEar = () => {
      live.kick = { earR: -2.6 };
    };

    if (controllerRef) {
      controllerRef.current = { triggerJoyHop, kickLeftEar, kickRightEar };
    }

    const onPointerMove = (e: PointerEvent) => {
      live.px = e.clientX - L.rectLeft;
      live.py = e.clientY - L.rectTop;
      live.lastMove = live.time;
    };
    const onPointerDown = (e: PointerEvent) => {
      live.px = e.clientX - L.rectLeft;
      live.py = e.clientY - L.rectTop;
      live.lastMove = live.time;
    };
    const onPointerLeave = () => {
      live.lastMove = live.time - 3.5;
    };
    const onResize = () => {
      if (!U.uTex.value || disposed) return;
      layout();
      if (prefersReducedMotion && live.S) {
        apply(live.S, 0, 0);
        render();
      }
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave, { passive: true });
    window.addEventListener("resize", onResize);

    const ctaEl = ctaRef?.current;
    const onCtaClick = () => triggerJoyHop();
    ctaEl?.addEventListener("click", onCtaClick);

    const resizeObserver =
      !fullViewport && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => onResize())
        : null;
    if (resizeObserver) resizeObserver.observe(container);

    function liveInput() {
      const idle = live.time - live.lastMove > 4;
      let px = live.px;
      let py = live.py;
      let cam = live.time < live.camUntil ? 1 : 0;
      if (idle) {
        const ph = (live.time - live.lastMove - 4) % 7;
        if (ph < 2.6) {
          px = L.vw * 0.5 + Math.sin(live.time * 0.7) * 30;
          py = L.oy + 1980 * L.k * 0.5;
        } else {
          cam = 1;
        }
      }
      return { px, py, cam, kick: null as KickInput | null };
    }

    function tick(now: number) {
      if (disposed) return;
      if (live.S) {
        const dt = Math.min(0.1, (now - (live.last || now)) / 1000);
        live.last = now;
        live.acc += dt;
        while (live.acc >= DT) {
          live.acc -= DT;
          live.time += DT;
          const inp = liveInput();
          if (live.kick) {
            inp.kick = live.kick;
            live.kick = null;
          }
          step(live.S, inp);
        }
        if (live.time > live.nextBlink) {
          live.blinkT = live.time;
          live.nextBlink = live.time + 2.8 + Math.random() * 2.8;
        }
        apply(live.S, blinkAt(live.time, live.blinkT), live.time);
        render();
      }
      rafId = requestAnimationFrame(tick);
    }

    const loader = new THREE.TextureLoader();
    const loadedTextures: THREE.Texture[] = [];
    const loadTex = (
      url: string,
      opts: Partial<
        Pick<
          THREE.Texture,
          "premultiplyAlpha" | "generateMipmaps" | "minFilter" | "magFilter" | "anisotropy"
        >
      >
    ) =>
      new Promise<THREE.Texture>((resolve, reject) => {
        loader.load(
          url,
          (t) => {
            t.flipY = false;
            t.colorSpace = THREE.NoColorSpace;
            Object.assign(t, opts);
            t.needsUpdate = true;
            loadedTextures.push(t);
            resolve(t);
          },
          undefined,
          reject
        );
      });

    Promise.all([
      loadTex("/assets/error-otter/otter.webp", {
        premultiplyAlpha: true,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        anisotropy: 8,
      }),
      loadTex("/assets/error-otter/otter-iris.webp", {
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
      }),
      loadTex("/assets/error-otter/otter-eyes.png", {
        generateMipmaps: false,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      }),
    ])
      .then(([otter, iris, mask]) => {
        if (disposed) return;
        U.uTex.value = otter;
        U.uIris.value = iris;
        U.uMask.value = mask;
        layout();
        renderer.compile(numScene, numCam);
        renderer.compile(ovScene, ovCam);
        live.px = L.vw * 0.5;
        live.py = L.vh * 0.42;
        live.S = newState(live.px, live.py);
        live.lastMove = -2;
        if (prefersReducedMotion) {
          live.S.cam.x = 1;
          apply(live.S, 0, 0);
          render();
        } else {
          rafId = requestAnimationFrame(tick);
        }
      })
      .catch(() => {
        if (!disposed) setWebglFailed(true);
      });

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("resize", onResize);
      ctaEl?.removeEventListener("click", onCtaClick);
      resizeObserver?.disconnect();
      if (controllerRef) controllerRef.current = null;
      glyphGeoms.forEach((g) => g.dispose());
      floorGeom.dispose();
      floorMat.dispose();
      numMat.dispose();
      quadGeom.dispose();
      otterMat.dispose();
      shadowMat.dispose();
      loadedTextures.forEach((t) => t.dispose());
      envTarget.dispose();
      roomEnv.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [code, brandRef, actionRef, ctaRef, controllerRef, fullViewport, feetYFraction]);

  if (webglFailed) {
    return <CompassOtterDomFallback code={code} feetYFraction={feetYFraction} />;
  }

  return (
    <div
      ref={containerRef}
      className={
        fullViewport
          ? "pointer-events-none fixed inset-0 z-[1]"
          : "pointer-events-none absolute inset-0 z-[1]"
      }
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full pointer-events-none"
        aria-label={`Compass Otter explorer standing in front of ${code}, its eyes following your pointer`}
      />
    </div>
  );
}
