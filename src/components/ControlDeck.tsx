import React from 'react';
import {
  Check,
  FoldHorizontal,
  RotateCcw,
  UnfoldHorizontal,
} from 'lucide-react';
import {
  BisectorSpec,
  TRIANGLE_PRESETS,
  TrianglePoints,
  VERTEX_STYLES,
  VertexKey,
  formatAngle,
} from '../geometry/bisectorMath';

interface ControlDeckProps {
  triangle: TrianglePoints;
  activeVertex: VertexKey;
  specs: Record<VertexKey, BisectorSpec>;
  foldProgress: number;
  savedCreases: Record<VertexKey, number>;
  speedMode: 'slow' | 'normal';
  isAnimating: boolean;
  showEqualAngles: boolean;
  showBisectorLabels: boolean;
  showIncenter: boolean;
  showIncircle: boolean;
  activePresetId: string | null;
  onSelectVertex: (vertex: VertexKey) => void;
  onFold: () => void;
  onUnfold: () => void;
  onScrubFold: (progress: number) => void;
  onChangeSpeed: (mode: 'slow' | 'normal') => void;
  onToggleEqualAngles: () => void;
  onToggleBisectorLabels: () => void;
  onToggleIncenter: () => void;
  onToggleIncircle: () => void;
  onSelectPreset: (presetId: string) => void;
  onClearCreases: () => void;
}

const VERTEX_KEYS: VertexKey[] = ['A', 'B', 'C'];

export const ControlDeck: React.FC<ControlDeckProps> = ({
  activeVertex,
  specs,
  foldProgress,
  savedCreases,
  speedMode,
  isAnimating,
  showEqualAngles,
  showBisectorLabels,
  showIncenter,
  showIncircle,
  activePresetId,
  onSelectVertex,
  onFold,
  onUnfold,
  onScrubFold,
  onChangeSpeed,
  onToggleEqualAngles,
  onToggleBisectorLabels,
  onToggleIncenter,
  onToggleIncircle,
  onSelectPreset,
  onClearCreases,
}) => {
  const activeSpec = specs[activeVertex];
  const angleDegFold = Math.round(foldProgress * 180);
  const isFlat = foldProgress <= 0.005;
  const isAligned = foldProgress >= 0.955;
  const activeCreased = savedCreases[activeVertex] >= 0.85;
  const creasedCount = VERTEX_KEYS.filter((k) => savedCreases[k] >= 0.85).length;

  return (
    <aside className="flex flex-col gap-5 rounded-xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
      {/* 1. Chọn góc cần khám phá */}
      <section aria-labelledby="select-angle-heading">
        <div className="mb-2.5 flex items-baseline justify-between gap-2">
          <h2
            id="select-angle-heading"
            className="text-sm font-semibold text-slate-900"
          >
            Chọn góc cần gấp
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            Đã gấp {creasedCount}/3 góc
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-slate-100 p-1">
          {VERTEX_KEYS.map((key) => {
            const selected = key === activeVertex;
            const done = savedCreases[key] >= 0.85;
            const style = VERTEX_STYLES[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectVertex(key)}
                className={`flex flex-col items-center justify-center rounded-md px-2 py-2 text-center transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                  selected
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-1 text-xs font-semibold whitespace-nowrap">
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ backgroundColor: style.color }}
                    aria-hidden="true"
                  />
                  Góc {key}
                  {done && (
                    <Check
                      className="h-3.5 w-3.5 text-emerald-600"
                      strokeWidth={2.5}
                      aria-label="Đã tạo nếp gấp"
                    />
                  )}
                </span>
                <span className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                  {formatAngle(specs[key].angleDeg)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="h-px bg-slate-100" />

      {/* 2. Điều khiển gấp giấy */}
      <section aria-labelledby="fold-controls-heading" className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="fold-controls-heading"
            className="text-sm font-semibold text-slate-900"
          >
            Mô phỏng gấp giấy
          </h2>
          <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => onChangeSpeed('slow')}
              className={`rounded px-2 py-1 font-medium whitespace-nowrap transition-colors ${
                speedMode === 'slow'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Chậm
            </button>
            <button
              type="button"
              onClick={() => onChangeSpeed('normal')}
              className={`rounded px-2 py-1 font-medium whitespace-nowrap transition-colors ${
                speedMode === 'normal'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Vừa
            </button>
          </div>
        </div>

        {/* Primary fold & unfold action buttons */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onFold}
            disabled={isAnimating && foldProgress > 0.99}
            className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
              foldProgress < 0.99
                ? 'bg-slate-900 text-white hover:bg-slate-800 active:scale-[0.98]'
                : 'border border-slate-200 bg-slate-50 text-slate-400'
            }`}
          >
            <FoldHorizontal className="h-4 w-4 shrink-0" />
            <span>{activeCreased && isFlat ? 'Gấp lại' : 'Gấp giấy'}</span>
          </button>

          <button
            type="button"
            onClick={onUnfold}
            disabled={isFlat}
            className={`flex min-h-[42px] items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
              !isFlat
                ? 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50 active:scale-[0.98]'
                : 'border-slate-200 bg-slate-50 text-slate-400'
            }`}
          >
            <UnfoldHorizontal className="h-4 w-4 shrink-0" />
            <span>Mở giấy</span>
          </button>
        </div>

        {/* Live manual fold angle scrubber */}
        <div className="pt-1">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <label
              htmlFor="fold-angle-slider"
              className="font-medium text-slate-700"
            >
              Điều chỉnh góc gập thủ công
            </label>
            <span className="font-mono font-semibold tabular-nums text-slate-900">
              {angleDegFold}°
            </span>
          </div>
          <input
            id="fold-angle-slider"
            type="range"
            min={0}
            max={180}
            step={1}
            value={angleDegFold}
            onChange={(e) => onScrubFold(Number(e.target.value) / 180)}
            className="fold-slider"
          />
          <div className="mt-1 flex justify-between font-mono text-[10.5px] tabular-nums text-slate-400">
            <span>0° Mở phẳng</span>
            <span>90° Đứng</span>
            <span>180° Chồng khít</span>
          </div>
        </div>
      </section>

      <div className="h-px bg-slate-100" />

      {/* 3. Quan sát & kiểm chứng trực tiếp */}
      <section aria-labelledby="verify-heading" className="flex flex-col gap-2">
        <h2 id="verify-heading" className="text-sm font-semibold text-slate-900">
          Kết quả gấp góc {activeVertex}
        </h2>

        <div className="space-y-1.5 text-[13px] leading-relaxed text-slate-600">
          <div className="flex items-center justify-between gap-2">
            <span>Trạng thái tờ giấy</span>
            <span className="font-medium text-slate-900">
              {isAligned
                ? 'Hai cạnh chồng khít'
                : foldProgress > 0.02
                  ? foldProgress < 0.5
                    ? 'Đang gập lên'
                    : 'Đang ép xuống'
                  : activeCreased
                    ? 'Đã mở (giữ nếp gấp)'
                    : 'Chưa gấp'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span>Số đo góc ban đầu</span>
            <span className="font-mono font-medium tabular-nums text-slate-900">
              ∠{activeVertex} = {formatAngle(activeSpec.angleDeg)}
            </span>
          </div>

          {activeCreased ? (
            <div className="flex items-center justify-between gap-2">
              <span>Hai góc chia bởi nếp gấp</span>
              <span
                className="font-mono font-semibold tabular-nums"
                style={{ color: activeSpec.darkColor }}
              >
                {formatAngle(activeSpec.halfAngleDeg)} ={' '}
                {formatAngle(activeSpec.halfAngleDeg)}
              </span>
            </div>
          ) : (
            <p className="pt-1 text-xs text-slate-500">
              Nhấn <strong>Gấp giấy</strong> hoặc kéo thanh góc gập tới 180° để tạo
              nếp gấp và quan sát hai cạnh {activeVertex}
              {activeSpec.movingKey}, {activeVertex}
              {activeSpec.stationaryKey} chồng lên nhau.
            </p>
          )}
        </div>
      </section>

      <div className="h-px bg-slate-100" />

      {/* 4. Tùy chọn hiển thị */}
      <section aria-labelledby="display-options-heading" className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2
            id="display-options-heading"
            className="text-sm font-semibold text-slate-900"
          >
            Tùy chọn hiển thị
          </h2>
          {creasedCount > 0 && (
            <button
              type="button"
              onClick={onClearCreases}
              className="flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Xóa nếp gấp</span>
            </button>
          )}
        </div>

        <div className="flex flex-col gap-1.5 text-[13px] text-slate-700">
          <label className="flex cursor-pointer items-center justify-between rounded-md px-1 py-1 hover:bg-slate-50">
            <span>Hiện ký hiệu hai góc bằng nhau</span>
            <input
              type="checkbox"
              checked={showEqualAngles}
              onChange={onToggleEqualAngles}
              className="h-4 w-4 rounded border-slate-300 accent-slate-900"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-md px-1 py-1 hover:bg-slate-50">
            <span>Hiện nhãn đường phân giác</span>
            <input
              type="checkbox"
              checked={showBisectorLabels}
              onChange={onToggleBisectorLabels}
              className="h-4 w-4 rounded border-slate-300 accent-slate-900"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-md px-1 py-1 hover:bg-slate-50">
            <span>Hiện tâm nội tiếp I</span>
            <input
              type="checkbox"
              checked={showIncenter}
              onChange={onToggleIncenter}
              className="h-4 w-4 rounded border-slate-300 accent-slate-900"
            />
          </label>
          <label className="flex cursor-pointer items-center justify-between rounded-md px-1 py-1 hover:bg-slate-50">
            <span>Hiện đường tròn nội tiếp</span>
            <input
              type="checkbox"
              checked={showIncircle}
              onChange={onToggleIncircle}
              className="h-4 w-4 rounded border-slate-300 accent-slate-900"
            />
          </label>
        </div>
      </section>

      <div className="h-px bg-slate-100" />

      {/* 5. Mẫu tam giác */}
      <section aria-labelledby="presets-heading">
        <h2
          id="presets-heading"
          className="mb-2 text-sm font-semibold text-slate-900"
        >
          Mẫu tam giác
        </h2>
        <div className="grid grid-cols-2 gap-1.5">
          {TRIANGLE_PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onSelectPreset(preset.id)}
                className={`rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white font-semibold'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 font-medium'
                }`}
              >
                <span className="block whitespace-nowrap">{preset.label}</span>
              </button>
            );
          })}
        </div>
      </section>
    </aside>
  );
};
