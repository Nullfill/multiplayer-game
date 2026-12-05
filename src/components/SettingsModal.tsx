import { GameSettings } from '../game/FPSGameEngine';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

const CROSSHAIR_COLORS = [
  { label: 'Emerald', value: '#22c55e' },
  { label: 'Cyan', value: '#06b6d4' },
  { label: 'Amber', value: '#f59e0b' },
  { label: 'White', value: '#ffffff' },
];

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-xl bg-[#0F141D] border border-white/15 p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="font-display text-xl font-bold text-white">Game Settings</h2>
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
          >
            Done
          </button>
        </div>

        {/* Graphics */}
        <div className="space-y-3">
          <div className="text-xs font-semibold text-slate-400">Graphics &amp; Camera</div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-200">Rendering Quality</span>
            <div className="flex items-center gap-1 bg-[#0B0E14] p-1 border border-white/10">
              {(['low', 'medium', 'high'] as const).map((q) => (
                <button
                  key={q}
                  onClick={() => onChange({ ...settings, graphicsQuality: q })}
                  className={`px-3 py-1 text-xs font-medium capitalize cursor-pointer ${
                    settings.graphicsQuality === q
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-slate-200">Field of View ({settings.fov}°)</span>
            <input
              type="range"
              min={75}
              max={110}
              step={1}
              value={settings.fov}
              onChange={(e) => onChange({ ...settings, fov: Number(e.target.value) })}
              className="w-48 accent-amber-500"
            />
          </div>
        </div>

        {/* Controls */}
        <div className="space-y-3 border-t border-white/10 pt-4">
          <div className="text-xs font-semibold text-slate-400">Controls &amp; Crosshair</div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-slate-200">
              Mouse Sensitivity ({settings.mouseSensitivity.toFixed(2)})
            </span>
            <input
              type="range"
              min={0.2}
              max={3.0}
              step={0.05}
              value={settings.mouseSensitivity}
              onChange={(e) => onChange({ ...settings, mouseSensitivity: Number(e.target.value) })}
              className="w-48 accent-amber-500"
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-200">Crosshair Color</span>
            <div className="flex items-center gap-2">
              {CROSSHAIR_COLORS.map((c) => (
                <button
                  key={c.value}
                  onClick={() => onChange({ ...settings, crosshairColor: c.value })}
                  className={`px-3 py-1 text-xs border cursor-pointer ${
                    settings.crosshairColor === c.value
                      ? 'border-white text-white bg-white/10'
                      : 'border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Audio */}
        <div className="space-y-3 border-t border-white/10 pt-4">
          <div className="text-xs font-semibold text-slate-400">Spatial Audio</div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-slate-200">
              Master Volume ({Math.round(settings.masterVolume * 100)}%)
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={(e) => onChange({ ...settings, masterVolume: Number(e.target.value) })}
              className="w-48 accent-amber-500"
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-slate-200">
              Effects &amp; Gunfire ({Math.round(settings.sfxVolume * 100)}%)
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.sfxVolume}
              onChange={(e) => onChange({ ...settings, sfxVolume: Number(e.target.value) })}
              className="w-48 accent-amber-500"
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-slate-200">
              Environment Ambience ({Math.round(settings.ambientVolume * 100)}%)
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.ambientVolume}
              onChange={(e) => onChange({ ...settings, ambientVolume: Number(e.target.value) })}
              className="w-48 accent-amber-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
