import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ControlDeck } from './components/ControlDeck';
import { PaperFoldStage } from './components/PaperFoldStage';
import {
  DEFAULT_TRIANGLE,
  TRIANGLE_PRESETS,
  TrianglePoints,
  VertexKey,
  computeBisectorSpec,
  computeIncenter,
  easeOrigamiFold,
  formatAngle,
} from './geometry/bisectorMath';

const VERTEX_KEYS: VertexKey[] = ['A', 'B', 'C'];

export default function App() {
  const [triangle, setTriangle] = useState<TrianglePoints>(DEFAULT_TRIANGLE);
  const [activePresetId, setActivePresetId] = useState<string | null>('acute');
  const [activeVertex, setActiveVertex] = useState<VertexKey>('A');
  const [foldProgress, setFoldProgress] = useState<number>(0);
  const [savedCreases, setSavedCreases] = useState<Record<VertexKey, number>>({
    A: 0,
    B: 0,
    C: 0,
  });
  const [speedMode, setSpeedMode] = useState<'slow' | 'normal'>('slow');
  const [isAnimating, setIsAnimating] = useState(false);

  const [showEqualAngles, setShowEqualAngles] = useState(true);
  const [showBisectorLabels, setShowBisectorLabels] = useState(true);
  const [showIncenter, setShowIncenter] = useState(false);
  const [showIncircle, setShowIncircle] = useState(false);

  const rafRef = useRef<number | null>(null);
  const progressRef = useRef<number>(0);

  useEffect(() => {
    progressRef.current = foldProgress;
  }, [foldProgress]);

  const stopAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsAnimating(false);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const animateFoldTo = useCallback(
    (target: number, vertexToRecord: VertexKey) => {
      stopAnimation();
      const start = progressRef.current;
      const delta = target - start;
      if (Math.abs(delta) < 0.002) {
        setFoldProgress(target);
        if (target >= 0.85) {
          setSavedCreases((prev) => ({
            ...prev,
            [vertexToRecord]: Math.max(prev[vertexToRecord], target),
          }));
        }
        return;
      }

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (prefersReduced) {
        setFoldProgress(target);
        if (target >= 0.85) {
          setSavedCreases((prev) => ({
            ...prev,
            [vertexToRecord]: Math.max(prev[vertexToRecord], target),
          }));
        }
        return;
      }

      const baseDuration = speedMode === 'slow' ? 2400 : 1350;
      const duration = Math.max(380, Math.abs(delta) * baseDuration);
      const startTime = performance.now();
      setIsAnimating(true);

      const step = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / duration);
        const eased = easeOrigamiFold(rawT);
        const current = start + delta * eased;
        setFoldProgress(current);

        if (current >= 0.85) {
          setSavedCreases((prev) =>
            prev[vertexToRecord] >= current
              ? prev
              : { ...prev, [vertexToRecord]: current }
          );
        }

        if (rawT < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          setFoldProgress(target);
          setIsAnimating(false);
          rafRef.current = null;
        }
      };

      rafRef.current = requestAnimationFrame(step);
    },
    [speedMode, stopAnimation]
  );

  const handleFold = () => {
    animateFoldTo(1, activeVertex);
  };

  const handleUnfold = () => {
    animateFoldTo(0, activeVertex);
  };

  const handleScrubFold = (val: number) => {
    stopAnimation();
    setFoldProgress(val);
    if (val >= 0.85) {
      setSavedCreases((prev) => ({
        ...prev,
        [activeVertex]: Math.max(prev[activeVertex], val),
      }));
    }
  };

  const handleSelectVertex = (key: VertexKey) => {
    if (key === activeVertex) return;
    stopAnimation();
    setFoldProgress(0);
    setActiveVertex(key);
  };

  const handleTriangleChange = (next: TrianglePoints) => {
    setActivePresetId(null);
    setTriangle(next);
  };

  const handleSelectPreset = (presetId: string) => {
    const found = TRIANGLE_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    stopAnimation();
    setFoldProgress(0);
    setActivePresetId(presetId);
    setTriangle(found.points);
  };

  const handleClearCreases = () => {
    stopAnimation();
    setFoldProgress(0);
    setSavedCreases({ A: 0, B: 0, C: 0 });
    setShowIncenter(false);
    setShowIncircle(false);
  };

  const handleResetAll = () => {
    stopAnimation();
    setFoldProgress(0);
    setActiveVertex('A');
    setActivePresetId('acute');
    setTriangle(DEFAULT_TRIANGLE);
    setSavedCreases({ A: 0, B: 0, C: 0 });
    setShowIncenter(false);
    setShowIncircle(false);
  };

  const specs = useMemo(
    () => ({
      A: computeBisectorSpec(triangle, 'A'),
      B: computeBisectorSpec(triangle, 'B'),
      C: computeBisectorSpec(triangle, 'C'),
    }),
    [triangle]
  );

  const incenter = useMemo(() => computeIncenter(triangle), [triangle]);
  const activeSpec = specs[activeVertex];
  const creasedCount = VERTEX_KEYS.filter((k) => savedCreases[k] >= 0.85).length;

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900">
      {/* Clean 3-zone top bar */}
      <header className="border-b border-slate-200/90 bg-white">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <a
            href="#mo-phong"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Gấp giấy Phân giác
          </a>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <a
              href="#mo-phong"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              Mô phỏng
            </a>
            <a
              href="#kham-pha"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              Khám phá
            </a>
            <a
              href="#ghi-nho"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              Ghi nhớ
            </a>
          </nav>

          <button
            type="button"
            onClick={handleResetAll}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-slate-800"
          >
            Đặt lại
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {/* Main Interactive Two-Zone Sandbox */}
        <section id="mo-phong" className="scroll-mt-20">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 text-balance sm:text-[28px]">
                Khám phá đường phân giác bằng cách gấp giấy
              </h1>
              <p className="mt-1 text-sm text-slate-600 max-w-2xl">
                Gấp đôi một góc của tam giác sao cho hai cạnh góc chồng khít lên nhau. Nếp
                gấp hiện dần khi gấp và vẫn được giữ lại khi mở phẳng tờ giấy.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Tam giác ABC</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                ∠A {formatAngle(specs.A.angleDeg)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                ∠B {formatAngle(specs.B.angleDeg)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                ∠C {formatAngle(specs.C.angleDeg)}
              </span>
            </div>
          </div>

          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_364px]">
            <PaperFoldStage
              triangle={triangle}
              activeVertex={activeVertex}
              foldProgress={foldProgress}
              savedCreases={savedCreases}
              showEqualAngles={showEqualAngles}
              showBisectorLabels={showBisectorLabels}
              showIncenter={showIncenter}
              showIncircle={showIncircle}
              incenter={incenter}
              isAnimating={isAnimating}
              onTriangleChange={handleTriangleChange}
              onSelectVertex={handleSelectVertex}
            />

            <ControlDeck
              triangle={triangle}
              activeVertex={activeVertex}
              specs={specs}
              foldProgress={foldProgress}
              savedCreases={savedCreases}
              speedMode={speedMode}
              isAnimating={isAnimating}
              showEqualAngles={showEqualAngles}
              showBisectorLabels={showBisectorLabels}
              showIncenter={showIncenter}
              showIncircle={showIncircle}
              activePresetId={activePresetId}
              onSelectVertex={handleSelectVertex}
              onFold={handleFold}
              onUnfold={handleUnfold}
              onScrubFold={handleScrubFold}
              onChangeSpeed={setSpeedMode}
              onToggleEqualAngles={() => setShowEqualAngles((v) => !v)}
              onToggleBisectorLabels={() => setShowBisectorLabels((v) => !v)}
              onToggleIncenter={() => setShowIncenter((v) => !v)}
              onToggleIncircle={() => {
                setShowIncircle((v) => {
                  if (!v) setShowIncenter(true);
                  return !v;
                });
              }}
              onSelectPreset={handleSelectPreset}
              onClearCreases={handleClearCreases}
            />
          </div>
        </section>

        {/* Progressive discovery notes */}
        <section
          id="kham-pha"
          className="mt-10 scroll-mt-20 border-t border-slate-200/90 pt-8"
        >
          <div className="grid gap-8 md:grid-cols-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                01. Gấp để hai cạnh trùng nhau
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Khi xoay nửa tam giác quanh nếp gấp từ 0° đến 180°, cạnh{' '}
                <span className="font-mono text-slate-800">
                  {activeVertex}
                  {activeSpec.movingKey}
                </span>{' '}
                nằm chồng khít lên tia{' '}
                <span className="font-mono text-slate-800">
                  {activeVertex}
                  {activeSpec.stationaryKey}
                </span>
                . Trong tam giác cân, hai đỉnh đáy còn trùng khít nhau.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                02. Nếp gấp là đường phân giác
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Mở phẳng tờ giấy ra, nếp gấp{' '}
                <span className="font-mono text-slate-800">
                  {activeVertex}
                  {activeSpec.footLabel}
                </span>{' '}
                vẫn lưu lại và chia góc {activeVertex} thành hai góc bằng nhau, mỗi góc
                bằng{' '}
                <span className="font-mono font-medium tabular-nums text-slate-900">
                  {formatAngle(activeSpec.halfAngleDeg)}
                </span>
                .
              </p>
            </div>

            <div id="ghi-nho">
              <h3 className="text-sm font-semibold text-slate-900">
                03. Giao điểm ba đường phân giác
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {creasedCount === 3
                  ? `Cả 3 nếp gấp đều cắt nhau tại tâm nội tiếp I, cách đều ba cạnh một khoảng r ≈ ${Math.round(incenter.radius)} đơn vị. Hãy bật “Đường tròn nội tiếp” để kiểm chứng.`
                  : `Bạn đã gấp ${creasedCount}/3 góc. Hãy lần lượt gấp cả 3 góc A, B, C để thấy ba nếp gấp luôn đồng quy tại một điểm I duy nhất.`}
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
