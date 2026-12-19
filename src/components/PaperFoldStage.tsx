import React, { useMemo, useRef, useState } from 'react';
import {
  BisectorSpec,
  IncenterInfo,
  Point2D,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  TrianglePoints,
  VERTEX_STYLES,
  VertexKey,
  add,
  buildAngleArcPath,
  buildAngleTickPaths,
  clamp,
  computeBisectorSpec,
  computeFoldedFlap,
  dot,
  formatAngle,
  getOutwardLabelPos,
  isValidTriangle,
  normalize,
  scale,
  sub,
  toPointsString,
  toPolylinePath,
  triangleCentroid,
} from '../geometry/bisectorMath';

interface PaperFoldStageProps {
  triangle: TrianglePoints;
  activeVertex: VertexKey;
  foldProgress: number; // 0..1 live fold angle
  savedCreases: Record<VertexKey, number>; // max fold progress reached (0..1)
  showEqualAngles: boolean;
  showBisectorLabels: boolean;
  showIncenter: boolean;
  showIncircle: boolean;
  incenter: IncenterInfo;
  isAnimating: boolean;
  onTriangleChange: (next: TrianglePoints) => void;
  onSelectVertex: (vertex: VertexKey) => void;
}

const VERTEX_KEYS: VertexKey[] = ['A', 'B', 'C'];

/**
 * Splits a 2D line segment (s1, s2) against the active bisector plane VD so that
 * previously saved creases bend physically with the moving flap in 3D space.
 */
function splitSegmentByCrease(
  s1: Point2D,
  s2: Point2D,
  spec: BisectorSpec
): {
  stationary: [Point2D, Point2D] | null;
  moving: [Point2D, Point2D] | null;
} {
  const d1 = dot(sub(s1, spec.V), spec.perpDir);
  const d2 = dot(sub(s2, spec.V), spec.perpDir);
  const eps = 1e-4;

  if (d1 <= eps && d2 <= eps) {
    return { stationary: [s1, s2], moving: null };
  }
  if (d1 >= -eps && d2 >= -eps) {
    return { stationary: null, moving: [s1, s2] };
  }

  const t = d1 / (d1 - d2);
  const inter: Point2D = {
    x: s1.x + t * (s2.x - s1.x),
    y: s1.y + t * (s2.y - s1.y),
  };

  if (d1 > 0) {
    return { moving: [s1, inter], stationary: [inter, s2] };
  }
  return { stationary: [s1, inter], moving: [inter, s2] };
}

function projectPointWithFlap(
  pt: Point2D,
  spec: BisectorSpec,
  thetaRad: number
): Point2D {
  const r = sub(pt, spec.V);
  const par = dot(r, spec.axisDir);
  const perp = dot(r, spec.perpDir);
  const cosT = Math.cos(thetaRad);
  const sinT = Math.sin(thetaRad);
  const x = spec.V.x + par * spec.axisDir.x + perp * cosT * spec.perpDir.x;
  const y = spec.V.y + par * spec.axisDir.y + perp * cosT * spec.perpDir.y;
  const z = perp * sinT;

  if (Math.abs(z) < 1e-6) return { x, y };
  const camCenter: Point2D = {
    x: (spec.V.x + spec.D.x) / 2,
    y: (spec.V.y + spec.D.y) / 2,
  };
  const focal = 1280;
  const factor = focal / Math.max(220, focal - z);
  return {
    x: camCenter.x + (x - camCenter.x) * factor,
    y: camCenter.y + (y - camCenter.y) * factor,
  };
}

export const PaperFoldStage: React.FC<PaperFoldStageProps> = ({
  triangle,
  activeVertex,
  foldProgress,
  savedCreases,
  showEqualAngles,
  showBisectorLabels,
  showIncenter,
  showIncircle,
  incenter,
  isAnimating,
  onTriangleChange,
  onSelectVertex,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingKey, setDraggingKey] = useState<VertexKey | null>(null);

  const specs = useMemo(
    () => ({
      A: computeBisectorSpec(triangle, 'A'),
      B: computeBisectorSpec(triangle, 'B'),
      C: computeBisectorSpec(triangle, 'C'),
    }),
    [triangle]
  );

  const activeSpec = specs[activeVertex];
  const flap = useMemo(
    () => computeFoldedFlap(activeSpec, foldProgress),
    [activeSpec, foldProgress]
  );
  const centroid = useMemo(() => triangleCentroid(triangle), [triangle]);

  const isFlat = foldProgress <= 0.002;
  const isFullyFolded = foldProgress >= 0.992;
  const isAligned = foldProgress >= 0.955;
  const canDrag = isFlat && !isAnimating;

  const activeSavedProgress = savedCreases[activeVertex];
  const activeCreaseHasBeenMade = activeSavedProgress >= 0.85;
  // Visible crease progress grows dynamically during folding, and remains 100% once saved.
  const activeCreaseDisplayProgress = activeCreaseHasBeenMade
    ? 1
    : clamp(foldProgress * 1.12, 0, 1);

  const creaseBlurStd = useMemo(() => {
    const liftFactor = Math.sin(flap.thetaRad);
    return 1.5 + liftFactor * 14;
  }, [flap.thetaRad]);

  const shadowOpacity = useMemo(() => {
    if (foldProgress <= 0.005) return 0;
    const liftFactor = Math.sin(flap.thetaRad);
    // Peaks in mid-air, settles to crisp subtle contact shadow under folded paper at 180°
    return 0.08 + liftFactor * 0.16 + (foldProgress > 0.7 ? (foldProgress - 0.7) * 0.2 : 0);
  }, [foldProgress, flap.thetaRad]);

  // Lighting intensity for front & back faces based on fold angle
  const flapGradientStops = useMemo(() => {
    const sinT = Math.sin(flap.thetaRad);
    if (!flap.isBackFace) {
      // Front warm ivory vellum: slightly brighter as it tilts toward upper-left light
      const shadeStrength = 0.04 + sinT * 0.11;
      return {
        base: '#FFFDF7',
        edge: '#F7F3E7',
        creaseTint: `rgba(15, 23, 42, ${shadeStrength.toFixed(3)})`,
        midTint: `rgba(255, 253, 247, 0)`,
        rimTint: `rgba(255, 255, 255, ${(0.25 + sinT * 0.35).toFixed(3)})`,
      };
    }
    // Reverse origami face: calm slate-azure reverse side so layering is immediately unmistakable
    const backShade = 0.06 + sinT * 0.13;
    return {
      base: '#DFECF2',
      edge: '#D1E2EA',
      creaseTint: `rgba(15, 23, 42, ${backShade.toFixed(3)})`,
      midTint: `rgba(223, 236, 242, 0)`,
      rimTint: `rgba(255, 255, 255, ${(0.18 + sinT * 0.22).toFixed(3)})`,
    };
  }, [flap.thetaRad, flap.isBackFace]);

  // Stationary half crease valley shading grows as paper folds
  const stationaryCreaseShade = useMemo(() => {
    if (foldProgress <= 0.01 && !activeCreaseHasBeenMade) return 0;
    const base = activeCreaseHasBeenMade ? 0.06 : 0;
    return Math.min(0.22, base + Math.sin(flap.thetaRad) * 0.14 + foldProgress * 0.05);
  }, [foldProgress, flap.thetaRad, activeCreaseHasBeenMade]);

  // Coordinates conversion for vertex dragging
  const getSvgPoint = (clientX: number, clientY: number): Point2D | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * STAGE_WIDTH,
      y: ((clientY - rect.top) / rect.height) * STAGE_HEIGHT,
    };
  };

  const handlePointerDownVertex = (
    e: React.PointerEvent<SVGGElement>,
    key: VertexKey
  ) => {
    if (!canDrag) return;
    e.stopPropagation();
    (e.currentTarget as SVGGElement).setPointerCapture(e.pointerId);
    setDraggingKey(key);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingKey) return;
    const pt = getSvgPoint(e.clientX, e.clientY);
    if (!pt) return;
    const clamped: Point2D = {
      x: clamp(pt.x, 56, STAGE_WIDTH - 56),
      y: clamp(pt.y, 56, STAGE_HEIGHT - 56),
    };
    const next: TrianglePoints = { ...triangle, [draggingKey]: clamped };
    if (isValidTriangle(next)) {
      onTriangleChange(next);
    }
  };

  const handlePointerUp = () => {
    if (draggingKey) setDraggingKey(null);
  };

  // Gradient vector perpendicular to crease VD for realistic trough shading
  const perpNegEnd = add(
    {
      x: (activeSpec.V.x + activeSpec.D.x) / 2,
      y: (activeSpec.V.y + activeSpec.D.y) / 2,
    },
    scale(activeSpec.perpDir, -96)
  );
  const perpPosEnd = add(
    {
      x: (activeSpec.V.x + activeSpec.D.x) / 2,
      y: (activeSpec.V.y + activeSpec.D.y) / 2,
    },
    scale(activeSpec.perpDir, 150)
  );
  const creaseMid: Point2D = {
    x: (activeSpec.V.x + activeSpec.D.x) / 2,
    y: (activeSpec.V.y + activeSpec.D.y) / 2,
  };

  // Side overlap tick marks to prove VP and VQ overlap identically
  const stationaryTick = useMemo(() => {
    const uQ = normalize(sub(activeSpec.Q, activeSpec.V));
    const nQ = { x: -uQ.y, y: uQ.x };
    const distMark = Math.min(activeSpec.overlapLength * 0.52, activeSpec.lenVP * 0.56);
    const c1 = add(activeSpec.V, scale(uQ, distMark - 3.5));
    const c2 = add(activeSpec.V, scale(uQ, distMark + 3.5));
    return [
      { a: add(c1, scale(nQ, -7)), b: add(c1, scale(nQ, 7)) },
      { a: add(c2, scale(nQ, -7)), b: add(c2, scale(nQ, 7)) },
    ];
  }, [activeSpec]);

  const movingTickProj = useMemo(() => {
    const uP = normalize(sub(activeSpec.P, activeSpec.V));
    const nP = { x: -uP.y, y: uP.x };
    const distMark = Math.min(activeSpec.overlapLength * 0.52, activeSpec.lenVP * 0.56);
    const c1 = add(activeSpec.V, scale(uP, distMark - 3.5));
    const c2 = add(activeSpec.V, scale(uP, distMark + 3.5));
    return [
      {
        a: projectPointWithFlap(add(c1, scale(nP, -7)), activeSpec, flap.thetaRad),
        b: projectPointWithFlap(add(c1, scale(nP, 7)), activeSpec, flap.thetaRad),
      },
      {
        a: projectPointWithFlap(add(c2, scale(nP, -7)), activeSpec, flap.thetaRad),
        b: projectPointWithFlap(add(c2, scale(nP, 7)), activeSpec, flap.thetaRad),
      },
    ];
  }, [activeSpec, flap.thetaRad]);

  // Alignment label position placed cleanly near the midpoint of the overlap edge
  const overlapLabelPos = useMemo(() => {
    const mid = {
      x: (activeSpec.V.x + activeSpec.overlapEnd.x) / 2,
      y: (activeSpec.V.y + activeSpec.overlapEnd.y) / 2,
    };
    const outDir = normalize(sub(mid, centroid));
    return add(mid, scale(outDir, 28));
  }, [activeSpec, centroid]);

  // Bisector label position anchored strictly along VD midpoint, nudged slightly sideways
  const getBisectorLabelPos = (spec: BisectorSpec) => {
    const t = 0.56;
    const base = {
      x: spec.V.x + (spec.D.x - spec.V.x) * t,
      y: spec.V.y + (spec.D.y - spec.V.y) * t,
    };
    return add(base, scale(spec.perpDir, -16));
  };

  // Equal-angle arcs for any creased & unfolded vertex
  const renderEqualAngleMarks = (spec: BisectorSpec) => {
    const radius = clamp(
      Math.min(spec.lenVP, spec.lenVQ, spec.lenVD) * 0.28,
      26,
      46
    );
    const arc1 = buildAngleArcPath(spec.V, spec.P, spec.D, radius);
    const arc2 = buildAngleArcPath(spec.V, spec.D, spec.Q, radius + 3);
    const ticks1 = buildAngleTickPaths(
      spec.V,
      spec.P,
      spec.D,
      radius,
      spec.vertex === 'A' ? 1 : spec.vertex === 'B' ? 2 : 1
    );
    const ticks2 = buildAngleTickPaths(
      spec.V,
      spec.D,
      spec.Q,
      radius + 3,
      spec.vertex === 'A' ? 1 : spec.vertex === 'B' ? 2 : 1
    );
    const label1Pos = add(spec.V, scale(arc1.midUnit, radius + 19));
    const label2Pos = add(spec.V, scale(arc2.midUnit, radius + 22));

    return (
      <g key={`angle-${spec.vertex}`} className="pointer-events-none select-none">
        <path
          d={arc1.path}
          fill={spec.softColor}
          fillOpacity={0.55}
          stroke={spec.color}
          strokeWidth={1.6}
        />
        <path
          d={arc2.path}
          fill={spec.softColor}
          fillOpacity={0.55}
          stroke={spec.color}
          strokeWidth={1.6}
        />
        {[...ticks1, ...ticks2].map((d, idx) => (
          <path
            key={idx}
            d={d}
            stroke={spec.darkColor}
            strokeWidth={1.5}
            strokeLinecap="round"
          />
        ))}
        <text
          x={label1Pos.x}
          y={label1Pos.y}
          textAnchor="middle"
          dominantBaseline="central"
          className="font-mono text-[10.5px] font-semibold"
          fill={spec.darkColor}
        >
          {formatAngle(spec.halfAngleDeg)}
        </text>
        <text
          x={label2Pos.x}
          y={label2Pos.y}
          textAnchor="middle"
          dominantBaseline="central"
          className="font-mono text-[10.5px] font-semibold"
          fill={spec.darkColor}
        >
          {formatAngle(spec.halfAngleDeg)}
        </text>
      </g>
    );
  };

  // Other retained creases split across the active hinge so they physically fold too!
  const otherRetainedCreases = VERTEX_KEYS.filter(
    (k) => k !== activeVertex && savedCreases[k] >= 0.85
  );

  // Full uncreased angle arc hint for active vertex when completely flat and never creased
  const activeHintArc = useMemo(() => {
    const radius = clamp(
      Math.min(activeSpec.lenVP, activeSpec.lenVQ) * 0.24,
      28,
      44
    );
    return buildAngleArcPath(activeSpec.V, activeSpec.P, activeSpec.Q, radius);
  }, [activeSpec]);

  // Crease angle degree readout for subtle inline fold-angle arc along hinge? Keep uncluttered: just clean bottom readout!
  const movingCornerLabel = useMemo(() => {
    if (foldProgress <= 0.04) {
      return getOutwardLabelPos(activeSpec.P, centroid, 26);
    }
    const awayFromV = normalize(sub(flap.PProj, activeSpec.V));
    return add(flap.PProj, scale(awayFromV, 24));
  }, [foldProgress, activeSpec, flap.PProj, centroid]);

  const creasePathLen = Math.max(activeSpec.lenVD, 1);
  const creaseDashOffset = creasePathLen * (1 - activeCreaseDisplayProgress);

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-slate-200/90 drafting-mat shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      {/* Subtle top-left context caption inside drafting canvas */}
      <div className="pointer-events-none absolute top-3.5 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <div className="flex items-center gap-2 bg-white/85 backdrop-blur-sm px-2.5 py-1 rounded-md border border-slate-200/80">
          <span className="font-semibold text-slate-900">
            Góc {activeVertex} ({formatAngle(activeSpec.angleDeg)})
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span>
            Gấp cạnh{' '}
            <span className="font-mono font-medium text-slate-900">
              {activeVertex}
              {activeSpec.movingKey}
            </span>{' '}
            chồng lên{' '}
            <span className="font-mono font-medium text-slate-900">
              {activeVertex}
              {activeSpec.stationaryKey}
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2 bg-white/85 backdrop-blur-sm px-2.5 py-1 rounded-md border border-slate-200/80 font-mono text-[11.5px] tabular-nums text-slate-700">
          <span>Góc gập: {Math.round(foldProgress * 180)}°</span>
          {!isFlat && !isFullyFolded && (
            <>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="font-sans text-slate-600">
                {flap.isBackFace ? 'Mặt sau' : 'Mặt trước'}
              </span>
            </>
          )}
          {isAligned && (
            <>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="font-sans font-semibold text-emerald-700">
                Hai cạnh chồng khít
              </span>
            </>
          )}
          {isFlat && activeCreaseHasBeenMade && (
            <>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span
                className="font-sans font-semibold"
                style={{ color: activeSpec.darkColor }}
              >
                Đã giữ nếp gấp {activeVertex}
                {activeSpec.footLabel}
              </span>
            </>
          )}
        </div>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`}
        className={`block w-full h-auto touch-none select-none ${
          draggingKey ? 'cursor-grabbing' : canDrag ? 'cursor-default' : 'cursor-default'
        }`}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        role="img"
        aria-label="Mô phỏng gấp giấy tam giác ABC để khám phá đường phân giác"
      >
        <defs>
          {/* Lightweight cached paper fiber pattern for smooth 60fps folding */}
          <pattern
            id="paper-texture"
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="3" cy="5" r="0.6" fill="#928673" opacity="0.09" />
            <circle cx="15" cy="2" r="0.5" fill="#78716C" opacity="0.07" />
            <circle cx="9" cy="14" r="0.65" fill="#928673" opacity="0.08" />
            <circle cx="21" cy="11" r="0.55" fill="#78716C" opacity="0.06" />
            <circle cx="6" cy="21" r="0.5" fill="#78716C" opacity="0.08" />
            <circle cx="18" cy="20" r="0.6" fill="#928673" opacity="0.07" />
          </pattern>

          {/* Soft sheet grounding shadow */}
          <filter id="sheet-shadow" x="-15%" y="-15%" width="130%" height="135%">
            <feDropShadow
              dx="0"
              dy="8"
              stdDeviation="10"
              floodColor="#0F172A"
              floodOpacity="0.11"
            />
          </filter>

          {/* Dynamic moving flap cast shadow */}
          <filter id="flap-shadow-blur" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation={creaseBlurStd} />
          </filter>

          {/* Exact geometric clip paths synchronized to triangle coordinates */}
          <clipPath id="clip-full-triangle">
            <polygon points={toPointsString([triangle.A, triangle.B, triangle.C])} />
          </clipPath>
          <clipPath id="clip-stationary-half">
            <polygon
              points={toPointsString([activeSpec.V, activeSpec.D, activeSpec.Q])}
            />
          </clipPath>
          <clipPath id="clip-moving-half-flat">
            <polygon
              points={toPointsString([activeSpec.V, activeSpec.P, activeSpec.D])}
            />
          </clipPath>
          <clipPath id="clip-moving-flap-current">
            <polygon
              points={toPointsString([flap.VProj, flap.PProj, flap.DProj])}
            />
          </clipPath>

          {/* Dynamic valley shading gradient on stationary half perpendicular to VD */}
          <linearGradient
            id="stationary-valley-grad"
            gradientUnits="userSpaceOnUse"
            x1={creaseMid.x}
            y1={creaseMid.y}
            x2={perpNegEnd.x}
            y2={perpNegEnd.y}
          >
            <stop
              offset="0%"
              stopColor="#0F172A"
              stopOpacity={stationaryCreaseShade}
            />
            <stop offset="48%" stopColor="#0F172A" stopOpacity={0} />
            <stop offset="100%" stopColor="#0F172A" stopOpacity={0} />
          </linearGradient>

          {/* Moving flap surface shading gradient perpendicular to VD */}
          <linearGradient
            id="moving-flap-grad"
            gradientUnits="userSpaceOnUse"
            x1={creaseMid.x}
            y1={creaseMid.y}
            x2={perpPosEnd.x}
            y2={perpPosEnd.y}
          >
            <stop offset="0%" stopColor={flapGradientStops.creaseTint} />
            <stop offset="45%" stopColor={flapGradientStops.midTint} />
            <stop offset="100%" stopColor={flapGradientStops.rimTint} />
          </linearGradient>

          {/* Highlight glow gradient for retained crease */}
          <filter id="crease-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Subtle drafting table corner crosshairs */}
        <g stroke="#CBD5E1" strokeWidth="1" opacity="0.65" className="pointer-events-none">
          <path d="M 32 548 L 48 548 M 40 540 L 40 556" />
          <path d="M 772 548 L 788 548 M 780 540 L 780 556" />
          <path d="M 32 58 L 48 58 M 40 50 L 40 66" />
          <path d="M 772 58 L 788 58 M 780 50 L 780 66" />
        </g>

        {/* Ghost footprint of lifted moving half when paper leaves the drafting mat */}
        {foldProgress > 0.01 && (
          <g className="pointer-events-none">
            <polygon
              points={toPointsString([activeSpec.V, activeSpec.P, activeSpec.D])}
              fill="#FFFFFF"
              fillOpacity={0.32}
              stroke="#94A3B8"
              strokeWidth={1.2}
              strokeDasharray="5 5"
            />
            <text
              x={(activeSpec.V.x + activeSpec.P.x + activeSpec.D.x) / 3}
              y={(activeSpec.V.y + activeSpec.P.y + activeSpec.D.y) / 3}
              textAnchor="middle"
              dominantBaseline="central"
              className="text-[11px] font-medium fill-slate-400"
            >
              Vị trí ban đầu
            </text>
          </g>
        )}

        {/* Base shadow under the stationary sheet (and full sheet when flat) */}
        <polygon
          points={toPointsString(
            isFlat
              ? [triangle.A, triangle.B, triangle.C]
              : [activeSpec.V, activeSpec.D, activeSpec.Q]
          )}
          fill="#0F172A"
          fillOpacity={0.08}
          transform="translate(0, 8)"
          filter="url(#sheet-shadow)"
          className="pointer-events-none"
        />

        {/* Seamless full-triangle backing when flat prevents any sub-pixel hairline along VD */}
        {isFlat && (
          <polygon
            points={toPointsString([triangle.A, triangle.B, triangle.C])}
            fill="#FFFDF7"
            stroke="none"
            className="pointer-events-none"
          />
        )}

        {/* STATIONARY PAPER SHEET (ΔVDQ) */}
        <g>
          <polygon
            points={toPointsString([activeSpec.V, activeSpec.D, activeSpec.Q])}
            fill="#FFFDF7"
            stroke={isFlat ? 'none' : '#CBD5E1'}
            strokeWidth={1}
          />
          <polygon
            points={toPointsString([activeSpec.V, activeSpec.D, activeSpec.Q])}
            fill="url(#paper-texture)"
            className="pointer-events-none"
          />
          {/* Subtle valley occlusion next to crease */}
          {stationaryCreaseShade > 0.005 && (
            <polygon
              points={toPointsString([activeSpec.V, activeSpec.D, activeSpec.Q])}
              fill="url(#stationary-valley-grad)"
              clipPath="url(#clip-stationary-half)"
              className="pointer-events-none"
            />
          )}
          {/* Stationary outer paper edges */}
          <line
            x1={activeSpec.D.x}
            y1={activeSpec.D.y}
            x2={activeSpec.Q.x}
            y2={activeSpec.Q.y}
            stroke="#475569"
            strokeWidth={1.6}
            strokeLinecap="round"
          />
          <line
            x1={activeSpec.V.x}
            y1={activeSpec.V.y}
            x2={activeSpec.Q.x}
            y2={activeSpec.Q.y}
            stroke="#1E293B"
            strokeWidth={2.4}
            strokeLinecap="round"
          />
        </g>

        {/* Inscribed circle (rendered on base sheet when enabled) */}
        {showIncircle && (
          <g clipPath="url(#clip-stationary-half)" className="pointer-events-none">
            <circle
              cx={incenter.center.x}
              cy={incenter.center.y}
              r={incenter.radius}
              fill="rgba(2, 132, 199, 0.06)"
              stroke="#0284C7"
              strokeWidth={1.75}
              strokeDasharray="6 4"
            />
          </g>
        )}

        {/* Stationary segments of OTHER previously saved creases */}
        {otherRetainedCreases.map((key) => {
          const sp = specs[key];
          const { stationary } = splitSegmentByCrease(sp.V, sp.D, activeSpec);
          if (!stationary) return null;
          return (
            <g key={`other-stat-${key}`} className="pointer-events-none">
              <line
                x1={stationary[0].x}
                y1={stationary[0].y}
                x2={stationary[1].x}
                y2={stationary[1].y}
                stroke={sp.softColor}
                strokeWidth={7}
                strokeLinecap="round"
              />
              <line
                x1={stationary[0].x}
                y1={stationary[0].y}
                x2={stationary[1].x}
                y2={stationary[1].y}
                stroke={sp.color}
                strokeWidth={2.4}
                strokeLinecap="round"
                strokeDasharray="7 3.5"
              />
            </g>
          );
        })}

        {/* Dynamic Cast Shadow of the Moving Flap onto Mat & Stationary Paper */}
        {foldProgress > 0.008 && (
          <g className="pointer-events-none">
            <polygon
              points={toPointsString(flap.shadowPolygon)}
              fill="#0F172A"
              fillOpacity={shadowOpacity}
              filter="url(#flap-shadow-blur)"
            />
          </g>
        )}

        {/* Stationary angle edge emphasis + target alignment ticks */}
        <g className="pointer-events-none">
          <line
            x1={activeSpec.V.x}
            y1={activeSpec.V.y}
            x2={activeSpec.overlapEnd.x}
            y2={activeSpec.overlapEnd.y}
            stroke={isAligned ? '#059669' : activeSpec.color}
            strokeWidth={isAligned ? 5 : 3.2}
            strokeLinecap="round"
            opacity={isFlat && !activeCreaseHasBeenMade ? 0.55 : 0.92}
          />
          {!isFlat &&
            stationaryTick.map((tk, i) => (
              <line
                key={`st-tk-${i}`}
                x1={tk.a.x}
                y1={tk.a.y}
                x2={tk.b.x}
                y2={tk.b.y}
                stroke={isAligned ? '#047857' : activeSpec.darkColor}
                strokeWidth={2}
                strokeLinecap="round"
              />
            ))}
        </g>

        {/* Active bisector line (stationary side backing) — ONLY emerges as paper folds or after saving */}
        {(activeCreaseDisplayProgress > 0.015 || activeCreaseHasBeenMade) && (
          <g className="pointer-events-none">
            {/* Soft ridge highlight to make retained crease stand out unmistakably */}
            {activeCreaseHasBeenMade && isFlat && (
              <line
                x1={activeSpec.V.x}
                y1={activeSpec.V.y}
                x2={activeSpec.D.x}
                y2={activeSpec.D.y}
                stroke={activeSpec.softColor}
                strokeWidth={11}
                strokeLinecap="round"
                opacity={0.95}
              />
            )}
            {/* Subtle valley highlight edge */}
            <line
              x1={activeSpec.V.x + activeSpec.perpDir.x * 1.4}
              y1={activeSpec.V.y + activeSpec.perpDir.y * 1.4}
              x2={activeSpec.D.x + activeSpec.perpDir.x * 1.4}
              y2={activeSpec.D.y + activeSpec.perpDir.y * 1.4}
              stroke="#FFFFFF"
              strokeWidth={1.6}
              strokeLinecap="round"
              opacity={activeCreaseDisplayProgress * 0.85}
            />
            {/* Progressive ink crease line locked to exact bisector V -> D */}
            <line
              x1={activeSpec.V.x}
              y1={activeSpec.V.y}
              x2={activeSpec.D.x}
              y2={activeSpec.D.y}
              stroke={activeSpec.color}
              strokeWidth={activeCreaseHasBeenMade && isFlat ? 3.4 : 2.6}
              strokeLinecap="round"
              strokeDasharray={
                activeCreaseHasBeenMade && isFlat
                  ? 'none'
                  : `${creasePathLen.toFixed(2)}`
              }
              strokeDashoffset={
                activeCreaseHasBeenMade && isFlat ? 0 : creaseDashOffset
              }
              opacity={clamp(0.28 + activeCreaseDisplayProgress * 0.72, 0, 1)}
              filter={activeCreaseHasBeenMade && isFlat ? 'url(#crease-glow)' : undefined}
            />
          </g>
        )}

        {/* MOVING PAPER FLAP (ΔV P' D) — exact Rodrigues 3D projection around VD */}
        <g>
          <polygon
            points={toPointsString([flap.VProj, flap.PProj, flap.DProj])}
            fill={flapGradientStops.base}
            stroke="none"
          />
          <polygon
            points={toPointsString([flap.VProj, flap.PProj, flap.DProj])}
            fill="url(#paper-texture)"
            className="pointer-events-none"
          />
          {/* Subtle diagonal shading texture on reverse side so underside feels distinct */}
          {flap.isBackFace && (
            <g clipPath="url(#clip-moving-flap-current)" opacity="0.18">
              <polygon
                points={toPointsString([flap.VProj, flap.PProj, flap.DProj])}
                fill="#0284C7"
                opacity="0.12"
              />
            </g>
          )}
          {/* Specular & crease trough lighting gradient */}
          <polygon
            points={toPointsString([flap.VProj, flap.PProj, flap.DProj])}
            fill="url(#moving-flap-grad)"
            clipPath="url(#clip-moving-flap-current)"
            className="pointer-events-none"
          />

          {/* Inscribed circle portion on moving flap (rotates cleanly with paper when flat) */}
          {isFlat && showIncircle && (
            <g clipPath="url(#clip-moving-half-flat)" className="pointer-events-none">
              <circle
                cx={incenter.center.x}
                cy={incenter.center.y}
                r={incenter.radius}
                fill="rgba(2, 132, 199, 0.06)"
                stroke="#0284C7"
                strokeWidth={1.75}
                strokeDasharray="6 4"
              />
            </g>
          )}

          {/* Moving segments of OTHER previously saved creases — they physically fold with the flap! */}
          {otherRetainedCreases.map((key) => {
            const sp = specs[key];
            const { moving } = splitSegmentByCrease(sp.V, sp.D, activeSpec);
            if (!moving) return null;
            const m1 = projectPointWithFlap(moving[0], activeSpec, flap.thetaRad);
            const m2 = projectPointWithFlap(moving[1], activeSpec, flap.thetaRad);
            return (
              <g key={`other-mov-${key}`} className="pointer-events-none">
                <line
                  x1={m1.x}
                  y1={m1.y}
                  x2={m2.x}
                  y2={m2.y}
                  stroke={sp.softColor}
                  strokeWidth={7}
                  strokeLinecap="round"
                  opacity={flap.isBackFace ? 0.55 : 0.95}
                />
                <line
                  x1={m1.x}
                  y1={m1.y}
                  x2={m2.x}
                  y2={m2.y}
                  stroke={sp.color}
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  strokeDasharray="7 3.5"
                  opacity={flap.isBackFace ? 0.65 : 1}
                />
              </g>
            );
          })}

          {/* Crisp flap outer edge P'D */}
          <line
            x1={flap.PProj.x}
            y1={flap.PProj.y}
            x2={flap.DProj.x}
            y2={flap.DProj.y}
            stroke={flap.isBackFace ? '#334155' : '#475569'}
            strokeWidth={flap.isBackFace ? 1.8 : 1.6}
            strokeLinecap="round"
          />
          {/* Moving side edge VP' (matches stationary edge VQ when folded to 180°) */}
          <line
            x1={flap.VProj.x}
            y1={flap.VProj.y}
            x2={flap.PProj.x}
            y2={flap.PProj.y}
            stroke={isAligned ? '#059669' : activeSpec.color}
            strokeWidth={isAligned ? 4.4 : isFlat && !activeCreaseHasBeenMade ? 2.6 : 3.4}
            strokeLinecap="round"
          />
          {/* Subtle congruence double-tick marks moving along edge VP' */}
          {!isFlat &&
            movingTickProj.map((tk, i) => (
              <line
                key={`mv-tk-${i}`}
                x1={tk.a.x}
                y1={tk.a.y}
                x2={tk.b.x}
                y2={tk.b.y}
                stroke={isAligned ? '#047857' : activeSpec.darkColor}
                strokeWidth={2}
                strokeLinecap="round"
              />
            ))}

          {/* Thin crisp fold-hinge seam so crease stays pinned rock-solid */}
          {(activeCreaseDisplayProgress > 0.015 || activeCreaseHasBeenMade) && (
            <line
              x1={flap.VProj.x}
              y1={flap.VProj.y}
              x2={flap.DProj.x}
              y2={flap.DProj.y}
              stroke={activeSpec.color}
              strokeWidth={activeCreaseHasBeenMade && isFlat ? 3.2 : 2.6}
              strokeLinecap="round"
              strokeDasharray={
                activeCreaseHasBeenMade && isFlat
                  ? 'none'
                  : `${creasePathLen.toFixed(2)}`
              }
              strokeDashoffset={
                activeCreaseHasBeenMade && isFlat ? 0 : creaseDashOffset
              }
            />
          )}
        </g>

        {/* Active angle hint arc before first fold (drawn above flat paper, never reveals bisector!) */}
        {isFlat && !activeCreaseHasBeenMade && (
          <g className="pointer-events-none">
            <path
              d={activeHintArc.path}
              fill={activeSpec.softColor}
              fillOpacity={0.38}
              stroke={activeSpec.color}
              strokeWidth={1.6}
              strokeDasharray="4 3"
            />
          </g>
        )}

        {/* Equal-angle marks for retained creases (drawn above flat paper so both halves are crisp) */}
        {isFlat &&
          showEqualAngles &&
          otherRetainedCreases.map((key) => renderEqualAngleMarks(specs[key]))}
        {isFlat &&
          showEqualAngles &&
          activeCreaseHasBeenMade &&
          renderEqualAngleMarks(activeSpec)}

        {/* Exact landing guide + overlap confirmation when approaching 180° */}
        {foldProgress > 0.08 && !isAligned && (
          <g className="pointer-events-none">
            <circle
              cx={activeSpec.reflectedP.x}
              cy={activeSpec.reflectedP.y}
              r={5.5}
              fill="none"
              stroke="#059669"
              strokeWidth={1.6}
              strokeDasharray="2.5 2.5"
              opacity={clamp((foldProgress - 0.08) * 1.4, 0, 0.85)}
            />
            <text
              x={activeSpec.reflectedP.x}
              y={activeSpec.reflectedP.y + 18}
              textAnchor="middle"
              className="text-[11px] font-medium fill-emerald-700"
              opacity={clamp((foldProgress - 0.2) * 1.6, 0, 0.9)}
            >
              {activeSpec.isIsoscelesPair ? activeSpec.stationaryKey : `${activeSpec.movingKey}'`}
            </text>
          </g>
        )}

        {/* Exact 3D arc trajectory traced by moving vertex P as paper flips */}
        {foldProgress > 0.02 && foldProgress < 0.985 && (
          <g className="pointer-events-none">
            <path
              d={toPolylinePath(flap.trajectoryPoints)}
              fill="none"
              stroke="#64748B"
              strokeWidth={1.25}
              strokeDasharray="4 4"
              opacity={0.55}
            />
            <path
              d={toPolylinePath(flap.trajectoryCompleted)}
              fill="none"
              stroke={activeSpec.color}
              strokeWidth={2}
              strokeLinecap="round"
              opacity={0.8}
            />
          </g>
        )}

        {/* Overlap confirmation emphasis at 180° */}
        {isAligned && (
          <g className="pointer-events-none">
            <line
              x1={activeSpec.V.x}
              y1={activeSpec.V.y}
              x2={activeSpec.overlapEnd.x}
              y2={activeSpec.overlapEnd.y}
              stroke="#10B981"
              strokeWidth={9}
              strokeLinecap="round"
              opacity={0.28}
            />
            <line
              x1={activeSpec.V.x}
              y1={activeSpec.V.y}
              x2={activeSpec.overlapEnd.x}
              y2={activeSpec.overlapEnd.y}
              stroke="#047857"
              strokeWidth={2.8}
              strokeLinecap="round"
            />
            <rect
              x={overlapLabelPos.x - 66}
              y={overlapLabelPos.y - 12}
              width={132}
              height={24}
              rx={6}
              fill="#ECFDF5"
              stroke="#059669"
              strokeWidth={1}
            />
            <text
              x={overlapLabelPos.x}
              y={overlapLabelPos.y}
              textAnchor="middle"
              dominantBaseline="central"
              className="text-[11.5px] font-semibold fill-emerald-800"
            >
              Hai cạnh chồng khít
            </text>
          </g>
        )}

        {/* Foot point markers D, E, F for all saved creases + active emerging crease */}
        {VERTEX_KEYS.map((key) => {
          const sp = specs[key];
          const isSaved = savedCreases[key] >= 0.85;
          const isEmerging = key === activeVertex && activeCreaseDisplayProgress >= 0.92;
          if (!isSaved && !isEmerging) return null;

          // When another angle is actively folding, project foot point if it lies on the moving flap
          let footPt = sp.D;
          if (key !== activeVertex && !isFlat) {
            const sideVal = dot(sub(sp.D, activeSpec.V), activeSpec.perpDir);
            if (sideVal > 0) {
              footPt = projectPointWithFlap(sp.D, activeSpec, flap.thetaRad);
            }
          }

          const outPos = getOutwardLabelPos(footPt, centroid, 19);
          return (
            <g key={`foot-${key}`} className="pointer-events-none">
              <circle
                cx={footPt.x}
                cy={footPt.y}
                r={4.2}
                fill="#FFFFFF"
                stroke={sp.color}
                strokeWidth={2.2}
              />
              <text
                x={outPos.x}
                y={outPos.y}
                textAnchor="middle"
                dominantBaseline="central"
                className="text-[12px] font-bold"
                fill={sp.darkColor}
              >
                {sp.footLabel}
              </text>
            </g>
          );
        })}

        {/* Highlighted bisector label along retained creases (when unfolded & enabled) */}
        {isFlat &&
          showBisectorLabels &&
          VERTEX_KEYS.map((key) => {
            if (savedCreases[key] < 0.85) return null;
            const sp = specs[key];
            const pos = getBisectorLabelPos(sp);
            const label =
              key === activeVertex
                ? `Phân giác ∠${key}`
                : `${key}${sp.footLabel}`;
            const width = key === activeVertex ? 92 : 34;
            return (
              <g key={`blabel-${key}`} className="pointer-events-none">
                <rect
                  x={pos.x - width / 2}
                  y={pos.y - 11}
                  width={width}
                  height={22}
                  rx={5}
                  fill="#FFFFFF"
                  fillOpacity={0.94}
                  stroke={sp.color}
                  strokeWidth={1.15}
                />
                <text
                  x={pos.x}
                  y={pos.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="text-[11px] font-semibold"
                  fill={sp.darkColor}
                >
                  {label}
                </text>
              </g>
            );
          })}

        {/* Incenter I & perpendicular distance segments when enabled */}
        {isFlat && showIncenter && (
          <g className="pointer-events-none">
            {(['BC', 'CA', 'AB'] as const).map((side) => {
              const tPt = incenter.tangents[side];
              return (
                <g key={`tan-${side}`}>
                  <line
                    x1={incenter.center.x}
                    y1={incenter.center.y}
                    x2={tPt.x}
                    y2={tPt.y}
                    stroke="#0F172A"
                    strokeWidth={1.2}
                    strokeDasharray="3 3"
                    opacity={0.55}
                  />
                  <circle cx={tPt.x} cy={tPt.y} r={3} fill="#0284C7" />
                </g>
              );
            })}
            <circle
              cx={incenter.center.x}
              cy={incenter.center.y}
              r={5.8}
              fill="#0F172A"
              stroke="#FFFFFF"
              strokeWidth={2}
            />
            <text
              x={incenter.center.x + 13}
              y={incenter.center.y - 11}
              className="text-[13px] font-bold fill-slate-900"
            >
              I
            </text>
          </g>
        )}

        {/* Stationary vertex handles & labels (A, B, C) */}
        {VERTEX_KEYS.map((key) => {
          const isMovingCorner = !isFlat && key === activeSpec.movingKey;
          const pt = isMovingCorner ? flap.PProj : triangle[key];
          const isActive = key === activeVertex;
          const isSaved = savedCreases[key] >= 0.85;
          const labelPos = isMovingCorner
            ? movingCornerLabel
            : getOutwardLabelPos(triangle[key], centroid, 26);

          return (
            <g
              key={`vertex-${key}`}
              onPointerDown={(e) => handlePointerDownVertex(e, key)}
              onClick={() => {
                if (canDrag) onSelectVertex(key);
              }}
              className={canDrag ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'}
            >
              {/* Larger invisible hit target for easy dragging */}
              {canDrag && <circle cx={pt.x} cy={pt.y} r={20} fill="transparent" />}
              {isActive && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={11.5}
                  fill={VERTEX_STYLES[key].softColor}
                  stroke={VERTEX_STYLES[key].color}
                  strokeWidth={1.2}
                  opacity={0.85}
                />
              )}
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isActive ? 6.2 : 5}
                fill={isActive ? VERTEX_STYLES[key].color : isSaved ? '#FFFFFF' : '#FFFFFF'}
                stroke={isActive ? '#FFFFFF' : isSaved ? VERTEX_STYLES[key].color : '#0F172A'}
                strokeWidth={2.2}
              />
              <text
                x={labelPos.x}
                y={labelPos.y}
                textAnchor="middle"
                dominantBaseline="central"
                className="text-[15px] font-bold"
                fill={isActive ? VERTEX_STYLES[key].darkColor : '#0F172A'}
              >
                {isMovingCorner ? `${key}'` : key}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Quiet inline bottom guidance bar (zero pills, zero telemetry clutter) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-white/80 px-4 py-2.5 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          {canDrag ? (
            <span>
              Kéo các đỉnh <strong className="font-semibold text-slate-800">A, B, C</strong> để
              đổi hình dạng tam giác
            </span>
          ) : (
            <span>
              {isAligned
                ? `Cạnh ${activeVertex}${activeSpec.movingKey} trùng khít lên cạnh ${activeVertex}${activeSpec.stationaryKey}. Nhấn “Mở giấy” để giữ lại nếp gấp.`
                : 'Đang mô phỏng chuyển động gập quanh trục phân giác.'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 font-mono text-[11.5px] tabular-nums text-slate-500">
          <span>
            {activeVertex}
            {activeSpec.movingKey} = {Math.round(activeSpec.lenVP)}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {activeVertex}
            {activeSpec.stationaryKey} = {Math.round(activeSpec.lenVQ)}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {activeVertex}
            {activeSpec.footLabel} = {Math.round(activeSpec.lenVD)}
          </span>
        </div>
      </div>
    </div>
  );
};
