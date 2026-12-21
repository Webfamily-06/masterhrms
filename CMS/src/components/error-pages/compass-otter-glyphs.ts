import * as THREE from "three";

export const COMPASS_OTTER_EXTRUDE: THREE.ExtrudeGeometryOptions = {
  depth: 2.2,
  bevelEnabled: true,
  bevelThickness: 0.8,
  bevelSize: 0.36,
  bevelSegments: 12,
  curveSegments: 28,
  steps: 1,
};

type Point2D = [number, number];

function roundedPoly<T extends THREE.Path>(
  Cls: new () => T,
  pts: Point2D[],
  rad: number | number[]
): T {
  const p = new Cls();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a0 = pts[(i - 1 + n) % n];
    const a1 = pts[i];
    const a2 = pts[(i + 1) % n];
    const r = Array.isArray(rad) ? rad[i] : rad;
    const d1 = Math.hypot(a0[0] - a1[0], a0[1] - a1[1]);
    const d2 = Math.hypot(a2[0] - a1[0], a2[1] - a1[1]);
    const t1 = Math.min(r / (d1 || 1), 0.45);
    const t2 = Math.min(r / (d2 || 1), 0.45);
    const A: Point2D = [a1[0] + (a0[0] - a1[0]) * t1, a1[1] + (a0[1] - a1[1]) * t1];
    const B: Point2D = [a1[0] + (a2[0] - a1[0]) * t2, a1[1] + (a2[1] - a1[1]) * t2];
    if (i === 0) p.moveTo(A[0], A[1]);
    else p.lineTo(A[0], A[1]);
    p.quadraticCurveTo(a1[0], a1[1], B[0], B[1]);
  }
  p.closePath();
  return p;
}

function superellipse<T extends THREE.Path>(
  Cls: new () => T,
  cx: number,
  cy: number,
  a: number,
  b: number,
  n: number,
  seg: number
): T {
  const p = new Cls();
  for (let i = 0; i <= seg; i++) {
    const t = (i / seg) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const x = cx + a * Math.sign(c) * Math.pow(Math.abs(c), 2 / n);
    const y = cy + b * Math.sign(s) * Math.pow(Math.abs(s), 2 / n);
    if (i === 0) p.moveTo(x, y);
    else p.lineTo(x, y);
  }
  p.closePath();
  return p;
}

function glyphZero(): THREE.Shape[] {
  const s = superellipse(THREE.Shape, 3.85, 5, 3.85, 5, 2.55, 200);
  s.holes.push(superellipse(THREE.Path, 3.85, 5, 1.55, 2.85, 2.35, 160));
  return [s];
}

function glyphOne(): THREE.Shape[] {
  const s = roundedPoly(
    THREE.Shape,
    [
      [1.0, 0],
      [6.7, 0],
      [6.7, 2.1],
      [5.05, 2.1],
      [5.05, 10],
      [2.85, 10],
      [0.9, 7.6],
      [2.2, 6.0],
      [2.8, 6.7],
      [2.8, 2.1],
      [1.0, 2.1],
    ],
    [0.55, 0.55, 0.55, 0.35, 0.65, 0.75, 0.55, 0.55, 0.35, 0.35, 0.55]
  );
  return [s];
}

function glyphTwo(): THREE.Shape[] {
  const s = roundedPoly(
    THREE.Shape,
    [
      [0.4, 0],
      [7.5, 0],
      [7.5, 2.15],
      [3.7, 2.15],
      [7.4, 5.75],
      [7.4, 10],
      [0.5, 10],
      [0.5, 6.7],
      [2.75, 6.7],
      [2.75, 7.85],
      [5.1, 7.85],
      [5.1, 6.1],
      [0.4, 1.95],
    ],
    [0.55, 0.55, 0.55, 0.35, 1.5, 2.3, 2.1, 0.55, 0.55, 0.55, 0.85, 0.85, 0.55]
  );
  return [s];
}

function glyphThree(): THREE.Shape[] {
  const s = roundedPoly(
    THREE.Shape,
    [
      [0.5, 0],
      [7.5, 0],
      [7.5, 4.4],
      [6.1, 5.0],
      [7.4, 5.65],
      [7.4, 10],
      [0.6, 10],
      [0.6, 7.85],
      [5.0, 7.85],
      [5.0, 5.95],
      [2.15, 5.95],
      [2.15, 4.05],
      [5.05, 4.05],
      [5.05, 2.15],
      [0.5, 2.15],
    ],
    [1.4, 2.1, 1.7, 0.35, 1.65, 2.1, 1.2, 0.55, 0.75, 0.75, 0.55, 0.55, 0.75, 0.75, 0.55]
  );
  return [s];
}

function glyphFour(): THREE.Shape[] {
  const s = roundedPoly(
    THREE.Shape,
    [
      [0.1, 2.0],
      [4.8, 2.0],
      [4.8, 0],
      [7.1, 0],
      [7.1, 2.0],
      [7.7, 2.0],
      [7.7, 4.2],
      [7.1, 4.2],
      [7.1, 10],
      [4.5, 10],
      [0.1, 4.2],
    ],
    [0.55, 0.3, 0.55, 0.55, 0.3, 0.45, 0.45, 0.3, 0.6, 0.9, 0.6]
  );
  s.holes.push(
    roundedPoly(
      THREE.Path,
      [
        [2.736, 4.2],
        [4.8, 4.2],
        [4.8, 6.922],
      ],
      0.32
    )
  );
  return [s];
}

function glyphFive(): THREE.Shape[] {
  const s = roundedPoly(
    THREE.Shape,
    [
      [0.4, 0],
      [7.5, 0],
      [7.5, 6.15],
      [2.9, 6.15],
      [2.9, 7.9],
      [7.1, 7.9],
      [7.1, 10],
      [0.65, 10],
      [0.65, 4.15],
      [5.15, 4.15],
      [5.15, 2.15],
      [0.4, 2.15],
    ],
    [1.5, 2.35, 2.25, 0.35, 0.35, 0.5, 0.55, 0.65, 0.55, 0.85, 0.85, 0.55]
  );
  return [s];
}

function glyphSix(): THREE.Shape[] {
  const s = roundedPoly(
    THREE.Shape,
    [
      [0.3, 0],
      [7.4, 0],
      [7.4, 6.15],
      [2.6, 6.15],
      [2.6, 7.85],
      [7.1, 7.85],
      [7.1, 10],
      [0.3, 10],
    ],
    [2.4, 2.4, 2.1, 0.35, 0.8, 0.55, 0.55, 2.2]
  );
  s.holes.push(superellipse(THREE.Path, 3.85, 3.1, 1.3, 1.05, 2.2, 96));
  return [s];
}

function glyphSeven(): THREE.Shape[] {
  const s = roundedPoly(
    THREE.Shape,
    [
      [0.5, 7.85],
      [4.55, 7.85],
      [1.55, 0],
      [4.1, 0],
      [7.45, 8.25],
      [7.45, 10],
      [0.5, 10],
    ],
    [0.55, 0.35, 0.55, 0.55, 0.8, 0.6, 0.6]
  );
  return [s];
}

function glyphEight(): THREE.Shape[] {
  const s = roundedPoly(
    THREE.Shape,
    [
      [0.2, 0],
      [7.5, 0],
      [7.5, 4.45],
      [6.45, 5.05],
      [7.35, 5.65],
      [7.35, 10],
      [0.35, 10],
      [0.35, 5.65],
      [1.25, 5.05],
      [0.2, 4.45],
    ],
    [2.2, 2.2, 1.65, 0.35, 1.65, 2.1, 2.1, 1.65, 0.35, 1.65]
  );
  s.holes.push(superellipse(THREE.Path, 3.85, 7.25, 1.25, 0.9, 2.2, 80));
  s.holes.push(superellipse(THREE.Path, 3.85, 2.75, 1.35, 1.0, 2.2, 80));
  return [s];
}

function glyphNine(): THREE.Shape[] {
  const s = roundedPoly(
    THREE.Shape,
    [
      [0.6, 0],
      [7.4, 0],
      [7.4, 10],
      [0.3, 10],
      [0.3, 3.85],
      [5.1, 3.85],
      [5.1, 2.15],
      [0.6, 2.15],
    ],
    [0.55, 2.2, 2.4, 2.4, 2.1, 0.35, 0.8, 0.55]
  );
  s.holes.push(superellipse(THREE.Path, 3.85, 6.9, 1.3, 1.05, 2.2, 96));
  return [s];
}

function glyphF(): THREE.Shape[] {
  const s = roundedPoly(
    THREE.Shape,
    [
      [0.6, 0],
      [2.9, 0],
      [2.9, 4.05],
      [6.3, 4.05],
      [6.3, 6.15],
      [2.9, 6.15],
      [2.9, 7.85],
      [7.2, 7.85],
      [7.2, 10],
      [0.6, 10],
    ],
    [0.55, 0.55, 0.35, 0.55, 0.55, 0.35, 0.35, 0.55, 0.6, 0.65]
  );
  return [s];
}

function glyphBang(): THREE.Shape[] {
  const stem = roundedPoly(
    THREE.Shape,
    [
      [2.65, 3.3],
      [5.05, 3.3],
      [5.05, 10],
      [2.65, 10],
    ],
    0.7
  );
  const dot = superellipse(THREE.Shape, 3.85, 1.2, 1.25, 1.2, 2.2, 80);
  return [stem, dot];
}

function shapesForChar(ch: string): THREE.Shape[] {
  switch (ch.toUpperCase()) {
    case "0":
    case "O":
      return glyphZero();
    case "1":
    case "I":
      return glyphOne();
    case "2":
      return glyphTwo();
    case "3":
      return glyphThree();
    case "4":
      return glyphFour();
    case "5":
    case "S":
      return glyphFive();
    case "6":
      return glyphSix();
    case "7":
      return glyphSeven();
    case "8":
      return glyphEight();
    case "9":
      return glyphNine();
    case "F":
      return glyphF();
    default:
      return glyphBang();
  }
}

export interface GlyphLayoutResult {
  geometries: THREE.ExtrudeGeometry[];
  totalWidth: number;
}

/**
 * Builds centered 3D pillow-bevel numeral geometries for any 1–4 character error code
 * (e.g. "404", "403", "500", "503", "401", "OFF", "429").
 * Cap height is 10 units; each character pitch is 8.6 units with 7.7 nominal width
 * (preserving the exact 24.9 unit span of "404").
 */
export function buildCompassOtterCodeGeometries(rawCode: string): GlyphLayoutResult {
  const cleaned = (rawCode || "404").trim().slice(0, 4).toUpperCase();
  const chars = cleaned.length > 0 ? Array.from(cleaned) : ["4", "0", "4"];
  const pitch = 8.6;
  const glyphWidth = 7.7;
  const totalWidth = (chars.length - 1) * pitch + glyphWidth;
  const halfWidth = totalWidth / 2;
  const geometries: THREE.ExtrudeGeometry[] = [];

  chars.forEach((ch, idx) => {
    const xOffset = idx * pitch - halfWidth;
    const shapes = shapesForChar(ch);
    for (const shape of shapes) {
      const geom = new THREE.ExtrudeGeometry(shape, COMPASS_OTTER_EXTRUDE);
      geom.translate(xOffset, 0, -(COMPASS_OTTER_EXTRUDE.depth ?? 2.2) / 2);
      geometries.push(geom);
    }
  });

  return { geometries, totalWidth };
}
