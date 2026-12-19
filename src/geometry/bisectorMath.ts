export type VertexKey = 'A' | 'B' | 'C';

export interface Point2D {
  x: number;
  y: number;
}

export interface Point3D extends Point2D {
  z: number;
}

export type TrianglePoints = Record<VertexKey, Point2D>;

export interface BisectorSpec {
  vertex: VertexKey;
  footLabel: 'D' | 'E' | 'F';
  movingKey: VertexKey;
  stationaryKey: VertexKey;
  V: Point2D;
  P: Point2D; // Moving flap corner (shorter or equal adjacent side)
  Q: Point2D; // Stationary corner
  D: Point2D; // Exact bisector intersection with segment PQ
  angleDeg: number;
  halfAngleDeg: number;
  lenVP: number;
  lenVQ: number;
  lenVD: number;
  axisDir: Point2D; // Unit vector along V -> D
  perpDir: Point2D; // Unit vector perpendicular to VD, pointing toward P
  reflectedP: Point2D; // Exact reflection of P across VD (lies on ray VQ)
  overlapEnd: Point2D; // End point of exact overlap segment on VQ
  overlapLength: number;
  isIsoscelesPair: boolean;
  color: string;
  softColor: string;
  darkColor: string;
}

export interface FoldedFlapGeometry {
  spec: BisectorSpec;
  thetaRad: number;
  progress: number; // 0..1
  /** Exact 2D coordinates on the crease line VD (guaranteed z = 0) */
  VProj: Point2D;
  DProj: Point2D;
  /** Projected 3D position of the moving corner P */
  PProj: Point2D;
  P3D: Point3D;
  /** Unprojected rotated 2D position of P (before perspective foreshortening) */
  PFlatRotated: Point2D;
  /** True when the underside of the paper is facing the viewer */
  isBackFace: boolean;
  /** Normalized facing cosine (1 = flat front, 0 = edge-on, -1 = flat back) */
  facingCos: number;
  /** Height of moving vertex P above the drafting mat */
  liftHeight: number;
  /** Dynamic cast shadow polygon on the base paper/mat */
  shadowPolygon: Point2D[];
  /** Midpoint along the crease for lighting gradients */
  creaseNormalEnd: Point2D;
  /** Distance from current rotated P to the stationary ray VQ in SVG units */
  distanceToOppositeRay: number;
  /** Projected overlap segment on the moving flap edge corresponding to overlapLength */
  movingOverlapEndProj: Point2D;
  /** Full projected path of moving corner P across theta = 0..pi */
  trajectoryPoints: Point2D[];
  /** Portion of trajectory completed so far */
  trajectoryCompleted: Point2D[];
  /** Perpendicular light-axis anchor for crease shading */
  flapCentroidProj: Point2D;
}

export interface IncenterInfo {
  center: Point2D;
  radius: number;
  tangents: Record<'BC' | 'CA' | 'AB', Point2D>;
}

export interface TrianglePreset {
  id: string;
  label: string;
  subtitle: string;
  points: TrianglePoints;
}

export const STAGE_WIDTH = 820;
export const STAGE_HEIGHT = 580;

export const VERTEX_STYLES: Record<
  VertexKey,
  {
    footLabel: 'D' | 'E' | 'F';
    color: string;
    softColor: string;
    darkColor: string;
    sideLabel: string;
  }
> = {
  A: {
    footLabel: 'D',
    color: '#DC2626',
    softColor: '#FEE2E2',
    darkColor: '#991B1B',
    sideLabel: 'BC',
  },
  B: {
    footLabel: 'E',
    color: '#0284C7',
    softColor: '#E0F2FE',
    darkColor: '#075985',
    sideLabel: 'AC',
  },
  C: {
    footLabel: 'F',
    color: '#059669',
    softColor: '#D1FAE5',
    darkColor: '#065F46',
    sideLabel: 'AB',
  },
};

export const TRIANGLE_PRESETS: TrianglePreset[] = [
  {
    id: 'acute',
    label: 'Tam giác nhọn',
    subtitle: 'Ba góc đều nhỏ hơn 90°',
    points: {
      A: { x: 356, y: 108 },
      B: { x: 158, y: 472 },
      C: { x: 668, y: 472 },
    },
  },
  {
    id: 'right',
    label: 'Tam giác vuông',
    subtitle: 'Vuông tại đỉnh B (90°)',
    points: {
      A: { x: 196, y: 122 },
      B: { x: 196, y: 474 },
      C: { x: 664, y: 474 },
    },
  },
  {
    id: 'obtuse',
    label: 'Tam giác tù',
    subtitle: 'Góc A lớn hơn 90°',
    points: {
      A: { x: 294, y: 204 },
      B: { x: 128, y: 474 },
      C: { x: 696, y: 474 },
    },
  },
  {
    id: 'isosceles',
    label: 'Tam giác cân',
    subtitle: 'Cân tại A (AB = AC)',
    points: {
      A: { x: 410, y: 98 },
      B: { x: 186, y: 476 },
      C: { x: 634, y: 476 },
    },
  },
];

export const DEFAULT_TRIANGLE: TrianglePoints = TRIANGLE_PRESETS[0].points;

export function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function dot(a: Point2D, b: Point2D): number {
  return a.x * b.x + a.y * b.y;
}

export function cross(a: Point2D, b: Point2D): number {
  return a.x * b.y - a.y * b.x;
}

export function sub(a: Point2D, b: Point2D): Point2D {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function add(a: Point2D, b: Point2D): Point2D {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function scale(a: Point2D, s: number): Point2D {
  return { x: a.x * s, y: a.y * s };
}

export function normalize(v: Point2D): Point2D {
  const len = Math.hypot(v.x, v.y);
  if (len < 1e-8) return { x: 1, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

export function polygonAreaSigned(pts: Point2D[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export function triangleCentroid(t: TrianglePoints): Point2D {
  return {
    x: (t.A.x + t.B.x + t.C.x) / 3,
    y: (t.A.y + t.B.y + t.C.y) / 3,
  };
}

export function triangleAreaAbs(t: TrianglePoints): number {
  return Math.abs(polygonAreaSigned([t.A, t.B, t.C]));
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function toPointsString(pts: Point2D[]): string {
  return pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
}

/**
 * Exact angle bisector specification for vertex `key` using the Angle Bisector Theorem.
 * D = (|VQ| * P + |VP| * Q) / (|VP| + |VQ|) ensures |PD|/|DQ| = |VP|/|VQ| exactly.
 * The shorter adjacent side is chosen as the moving flap so its corner lands directly
 * on the opposite segment VQ when folded to 180°.
 */
export function computeBisectorSpec(
  tri: TrianglePoints,
  vertex: VertexKey
): BisectorSpec {
  const style = VERTEX_STYLES[vertex];
  const others: Record<VertexKey, [VertexKey, VertexKey]> = {
    A: ['B', 'C'],
    B: ['C', 'A'],
    C: ['A', 'B'],
  };

  const [k1, k2] = others[vertex];
  const V = tri[vertex];
  const len1 = dist(V, tri[k1]);
  const len2 = dist(V, tri[k2]);

  // Always pick the shorter (or equal) side as the moving flap so vertex P folds onto segment VQ.
  const movingKey = len1 <= len2 ? k1 : k2;
  const stationaryKey = len1 <= len2 ? k2 : k1;
  const P = tri[movingKey];
  const Q = tri[stationaryKey];
  const lenVP = Math.min(len1, len2);
  const lenVQ = Math.max(len1, len2);

  // Exact foot D via Angle Bisector Theorem
  const tRatio = lenVP + lenVQ > 1e-8 ? lenVP / (lenVP + lenVQ) : 0.5;
  const D: Point2D = {
    x: P.x + tRatio * (Q.x - P.x),
    y: P.y + tRatio * (Q.y - P.y),
  };

  const vd = sub(D, V);
  const lenVD = Math.hypot(vd.x, vd.y);
  const axisDir = normalize(vd);

  // Unit vector perpendicular to VD oriented strictly toward moving vertex P
  let perpDir: Point2D = { x: -axisDir.y, y: axisDir.x };
  if (dot(sub(P, V), perpDir) < 0) {
    perpDir = { x: -perpDir.x, y: -perpDir.y };
  }

  const uP = normalize(sub(P, V));
  const uQ = normalize(sub(Q, V));
  const cosAngle = clamp(dot(uP, uQ), -1, 1);
  const angleDeg = (Math.acos(cosAngle) * 180) / Math.PI;
  const halfAngleDeg = angleDeg / 2;

  // Exact reflection of P across the bisector axis VD: must lie identically on ray VQ
  const rP = sub(P, V);
  const par = dot(rP, axisDir);
  const perp = dot(rP, perpDir);
  const reflectedP: Point2D = add(V, add(scale(axisDir, par), scale(perpDir, -perp)));

  const overlapLength = Math.min(lenVP, lenVQ);
  const overlapEnd: Point2D = add(V, scale(uQ, overlapLength));
  const isIsoscelesPair = Math.abs(lenVP - lenVQ) < 3.5;

  return {
    vertex,
    footLabel: style.footLabel,
    movingKey,
    stationaryKey,
    V,
    P,
    Q,
    D,
    angleDeg,
    halfAngleDeg,
    lenVP,
    lenVQ,
    lenVD,
    axisDir,
    perpDir,
    reflectedP,
    overlapEnd,
    overlapLength,
    isIsoscelesPair,
    color: style.color,
    softColor: style.softColor,
    darkColor: style.darkColor,
  };
}

/**
 * Rodrigues' 3D rotation of a 2D point around the exact bisector axis V -> D.
 * Any point lying on line VD has perp = 0 => z = 0 => zero perspective displacement.
 */
function rotatePointAroundAxis(
  point: Point2D,
  spec: BisectorSpec,
  thetaRad: number
): Point3D {
  const r = sub(point, spec.V);
  const par = dot(r, spec.axisDir);
  const perp = dot(r, spec.perpDir);

  const cosT = Math.cos(thetaRad);
  const sinT = Math.sin(thetaRad);

  const x =
    spec.V.x + par * spec.axisDir.x + perp * cosT * spec.perpDir.x;
  const y =
    spec.V.y + par * spec.axisDir.y + perp * cosT * spec.perpDir.y;
  const z = perp * sinT;

  return { x, y, z };
}

/**
 * Subtle perspective projection anchored to the camera center so lifted corners
 * gently enlarge while points on the paper plane (z = 0) stay 100% locked to SVG coords.
 */
function project3DTo2D(pt: Point3D, camCenter: Point2D, focal = 1280): Point2D {
  if (Math.abs(pt.z) < 1e-6) {
    return { x: pt.x, y: pt.y };
  }
  const factor = focal / Math.max(220, focal - pt.z);
  return {
    x: camCenter.x + (pt.x - camCenter.x) * factor,
    y: camCenter.y + (pt.y - camCenter.y) * factor,
  };
}

/**
 * Project a 3D point onto the z=0 plane cast by a directional studio light from upper-left.
 */
function castShadowPoint(pt: Point3D): Point2D {
  const lightOffsetX = 0.22;
  const lightOffsetY = 0.34;
  return {
    x: pt.x + pt.z * lightOffsetX,
    y: pt.y + pt.z * lightOffsetY,
  };
}

export function computeFoldedFlap(
  spec: BisectorSpec,
  progressRaw: number
): FoldedFlapGeometry {
  const progress = clamp(progressRaw, 0, 1);
  const thetaRad = progress * Math.PI;
  const camCenter: Point2D = {
    x: (spec.V.x + spec.D.x) / 2,
    y: (spec.V.y + spec.D.y) / 2,
  };

  // Hinge points V and D strictly satisfy z = 0, so their projections equal V and D identically.
  const VProj = spec.V;
  const DProj = spec.D;

  const P3D = rotatePointAroundAxis(spec.P, spec, thetaRad);
  const PProj = project3DTo2D(P3D, camCenter);
  const PFlatRotated: Point2D = { x: P3D.x, y: P3D.y };

  // Check signed area orientation relative to theta = 0 for physical back-face detection
  const baseAreaSign = Math.sign(
    polygonAreaSigned([spec.V, spec.P, spec.D])
  );
  const projAreaSign = Math.sign(polygonAreaSigned([VProj, PProj, DProj]));
  const isBackFace =
    Math.abs(thetaRad - Math.PI / 2) < 0.0005
      ? progress >= 0.5
      : baseAreaSign !== 0 && projAreaSign !== 0
        ? projAreaSign !== baseAreaSign
        : progress >= 0.5;

  // Distance from flat rotated P to the stationary ray VQ
  const distanceToOppositeRay = dist(PFlatRotated, spec.reflectedP);

  // Moving overlap point along edge V -> P
  const uVP = normalize(sub(spec.P, spec.V));
  const movingOverlapEnd = add(spec.V, scale(uVP, spec.overlapLength));
  const movingOverlapEnd3D = rotatePointAroundAxis(
    movingOverlapEnd,
    spec,
    thetaRad
  );
  const movingOverlapEndProj = project3DTo2D(movingOverlapEnd3D, camCenter);

  // Dynamic shadow polygon cast onto the stationary paper / table mat
  const shadowP = castShadowPoint(P3D);
  const shadowPolygon: Point2D[] = [spec.V, shadowP, spec.D];

  // Crease lighting normal endpoint
  const midCrease: Point2D = {
    x: (spec.V.x + spec.D.x) / 2,
    y: (spec.V.y + spec.D.y) / 2,
  };
  const creaseNormalEnd: Point2D = add(midCrease, scale(spec.perpDir, 120));

  // Centroid of projected flap for specular lighting gradient
  const flapCentroidProj: Point2D = {
    x: (VProj.x + PProj.x + DProj.x) / 3,
    y: (VProj.y + PProj.y + DProj.y) / 3,
  };

  // Sample exact 3D arc traced by moving corner P from theta = 0..pi
  const steps = 40;
  const trajectoryPoints: Point2D[] = [];
  const trajectoryCompleted: Point2D[] = [];
  for (let i = 0; i <= steps; i++) {
    const p = i / steps;
    const pt3 = rotatePointAroundAxis(spec.P, spec, p * Math.PI);
    const pt2 = project3DTo2D(pt3, camCenter);
    trajectoryPoints.push(pt2);
    if (p <= progress) {
      trajectoryCompleted.push(pt2);
    }
  }
  if (progress > 0 && progress < 1) {
    trajectoryCompleted.push(PProj);
  }

  return {
    spec,
    thetaRad,
    progress,
    VProj,
    DProj,
    PProj,
    P3D,
    PFlatRotated,
    isBackFace,
    facingCos: Math.cos(thetaRad),
    liftHeight: Math.max(0, P3D.z),
    shadowPolygon,
    creaseNormalEnd,
    distanceToOppositeRay,
    movingOverlapEndProj,
    trajectoryPoints,
    trajectoryCompleted,
    flapCentroidProj,
  };
}

/**
 * Exact incenter I and inradius r of triangle ABC, plus exact foot of perpendiculars on each side.
 */
export function computeIncenter(tri: TrianglePoints): IncenterInfo {
  const a = dist(tri.B, tri.C);
  const b = dist(tri.C, tri.A);
  const c = dist(tri.A, tri.B);
  const perimeter = a + b + c;

  if (perimeter < 1e-6) {
    return {
      center: tri.A,
      radius: 0,
      tangents: { BC: tri.A, CA: tri.A, AB: tri.A },
    };
  }

  const center: Point2D = {
    x: (a * tri.A.x + b * tri.B.x + c * tri.C.x) / perimeter,
    y: (a * tri.A.y + b * tri.B.y + c * tri.C.y) / perimeter,
  };

  const area = triangleAreaAbs(tri);
  const radius = (2 * area) / perimeter;

  const projectOntoSegment = (pt: Point2D, s1: Point2D, s2: Point2D): Point2D => {
    const seg = sub(s2, s1);
    const lenSq = dot(seg, seg);
    if (lenSq < 1e-8) return s1;
    const t = dot(sub(pt, s1), seg) / lenSq;
    return add(s1, scale(seg, t));
  };

  return {
    center,
    radius,
    tangents: {
      BC: projectOntoSegment(center, tri.B, tri.C),
      CA: projectOntoSegment(center, tri.C, tri.A),
      AB: projectOntoSegment(center, tri.A, tri.B),
    },
  };
}

/**
 * Builds an SVG arc path centered at V sweeping along the shortest direction between u1 and u2.
 */
export function buildAngleArcPath(
  V: Point2D,
  target1: Point2D,
  target2: Point2D,
  radius: number
): { path: string; midUnit: Point2D; midPoint: Point2D; sweepFlag: number } {
  const u1 = normalize(sub(target1, V));
  const u2 = normalize(sub(target2, V));

  const start = add(V, scale(u1, radius));
  const end = add(V, scale(u2, radius));

  const sweepFlag = cross(u1, u2) >= 0 ? 1 : 0;
  const path = `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 0 ${sweepFlag} ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
  const midUnit = normalize(add(u1, u2));
  const midPoint = add(V, scale(midUnit, radius));

  return { path, midUnit, midPoint, sweepFlag };
}

/**
 * Builds a small single or double congruence tick mark centered on an angle arc midpoint.
 */
export function buildAngleTickPaths(
  V: Point2D,
  target1: Point2D,
  target2: Point2D,
  radius: number,
  tickCount: 1 | 2 = 1
): string[] {
  const u1 = normalize(sub(target1, V));
  const u2 = normalize(sub(target2, V));
  const baseAngle = Math.atan2(u1.y + u2.y, u1.x + u2.x);
  const halfTick = 4.5;
  const offsets = tickCount === 1 ? [0] : [-0.055, 0.055];

  return offsets.map((off) => {
    const a = baseAngle + off;
    const dir = { x: Math.cos(a), y: Math.sin(a) };
    const p1 = add(V, scale(dir, radius - halfTick));
    const p2 = add(V, scale(dir, radius + halfTick));
    return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} L ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  });
}

/**
 * Computes an outward label position pushing away from the triangle centroid.
 */
export function getOutwardLabelPos(
  vertex: Point2D,
  centroid: Point2D,
  distance = 26
): Point2D {
  const dir = normalize(sub(vertex, centroid));
  return add(vertex, scale(dir, distance));
}

/**
 * Builds an SVG path for a smooth polyline.
 */
export function toPolylinePath(pts: Point2D[]): string {
  if (pts.length === 0) return '';
  return pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
    .join(' ');
}

/**
 * Format Vietnamese decimal angle nicely (1 decimal place, tabular).
 */
export function formatAngle(deg: number): string {
  return `${deg.toFixed(1)}°`;
}

/**
 * Check if triangle remains valid (non-degenerate and inside drafting bounds) while dragging.
 */
export function isValidTriangle(tri: TrianglePoints): boolean {
  const area = triangleAreaAbs(tri);
  if (area < 9000) return false;
  const minEdge = Math.min(
    dist(tri.A, tri.B),
    dist(tri.B, tri.C),
    dist(tri.C, tri.A)
  );
  if (minEdge < 95) return false;

  // Prevent excessively thin angles below 14°
  const keys: VertexKey[] = ['A', 'B', 'C'];
  for (const k of keys) {
    const spec = computeBisectorSpec(tri, k);
    if (spec.angleDeg < 14 || spec.angleDeg > 152) return false;
  }
  return true;
}

/**
 * Smooth origami easing curve: gentle lift, decisive mid-swing, cushioned press at the end.
 */
export function easeOrigamiFold(t: number): number {
  const x = clamp(t, 0, 1);
  if (x < 0.5) {
    return 4 * x * x * x;
  }
  return 1 - Math.pow(-2 * x + 2, 3) / 2;
}
