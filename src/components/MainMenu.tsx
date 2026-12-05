import { useEffect, useState } from 'react';
import { MAPS } from '../../shared/maps';
import { BotDifficulty, MapId, RoomSummary, TeamId } from '../../shared/types';
import { WEAPONS } from '../../shared/weapons';

interface ManifestItem {
  name: string;
  source: string;
  license: string;
  url: string;
  bytes: number;
}

interface MainMenuProps {
  loadingPct: number;
  loadingLabel: string;
  ready: boolean;
  rooms: RoomSummary[];
  selectedMap: MapId;
  onSelectMap: (mapId: MapId) => void;
  onCreateMatch: (playerName: string, mapId: MapId, difficulty: BotDifficulty, roomName: string) => void;
  onJoinMatch: (roomId: string, playerName: string, team?: TeamId) => void;
  onOpenSettings: () => void;
}

export function MainMenu({
  loadingPct,
  loadingLabel,
  ready,
  rooms,
  selectedMap,
  onSelectMap,
  onCreateMatch,
  onJoinMatch,
  onOpenSettings,
}: MainMenuProps) {
  const [tab, setTab] = useState<'play' | 'lobby' | 'arsenal' | 'assets'>('play');
  const [playerName, setPlayerName] = useState('Striker');
  const [roomName, setRoomName] = useState('Competitive 5v5 Match');
  const [difficulty, setDifficulty] = useState<BotDifficulty>('tactical');
  const [manifest, setManifest] = useState<ManifestItem[]>([]);

  useEffect(() => {
    fetch('/api/manifest')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setManifest(data);
      })
      .catch(() => null);
  }, []);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between bg-gradient-to-r from-[#0B0E14]/95 via-[#0B0E14]/75 to-transparent p-6 md:p-10">
      {/* Top 3-Zone Navigation Bar */}
      <header className="flex items-center justify-between gap-8 border-b border-white/10 pb-4">
        <div className="font-display text-2xl font-bold tracking-wider text-white whitespace-nowrap shrink-0">
          SECTOR ZERO
        </div>

        <nav className="flex items-center gap-6 text-sm font-medium">
          {(
            [
              ['play', 'Play Match'],
              ['lobby', 'Multiplayer Lobby'],
              ['arsenal', 'Arsenal & Controls'],
              ['assets', 'Asset Manifest'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`whitespace-nowrap shrink-0 pb-1 transition-colors cursor-pointer ${
                tab === id
                  ? 'text-amber-400 border-b-2 border-amber-400'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <button
          onClick={onOpenSettings}
          className="px-4 py-2 text-xs font-semibold bg-[#161D2B] border border-white/15 text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Settings
        </button>
      </header>

      {/* Main Content Area */}
      <main className="my-auto max-w-4xl py-6">
        {!ready && (
          <div className="mb-6 bg-[#121722]/95 border border-amber-500/40 p-4 max-w-md">
            <div className="flex justify-between text-xs text-slate-300 mb-2">
              <span>Loading 3D Assets &amp; PBR Shaders ({loadingLabel})</span>
              <span className="font-mono-num text-amber-400">{loadingPct}%</span>
            </div>
            <div className="h-1.5 bg-slate-800 w-full">
              <div className="h-full bg-amber-500 transition-all" style={{ width: `${loadingPct}%` }} />
            </div>
          </div>
        )}

        {tab === 'play' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div>
                <h1 className="font-display text-4xl md:text-5xl font-bold text-white leading-tight text-balance">
                  Tactical 5v5 Competitive Combat
                </h1>
                <p className="mt-2.5 text-sm text-slate-300 max-w-xl leading-relaxed">
                  Plant or defuse the Resonance Core across multi-lane 3D arenas built with physically based materials, hinged blast doors, skeletal operators, and server-authoritative WebSocket multiplayer.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {(['foundry', 'bastion'] as MapId[]).map((mId) => {
                  const m = MAPS[mId];
                  const active = selectedMap === mId;
                  return (
                    <button
                      key={mId}
                      onClick={() => onSelectMap(mId)}
                      className={`text-left p-4 border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#161D2B] border-amber-500'
                          : 'bg-[#121722]/90 border-white/10 hover:border-white/30'
                      }`}
                    >
                      <div className="font-display text-base font-bold text-white">{m.name}</div>
                      <div className="mt-1 text-xs text-slate-400">{m.subtitle}</div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Operator Callsign</label>
                  <input
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    maxLength={18}
                    className="w-full bg-[#121722] border border-white/15 px-3 py-2 text-sm text-white outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">AI Bot Difficulty</label>
                  <div className="grid grid-cols-4 gap-1 bg-[#121722] p-1 border border-white/15">
                    {(['recruit', 'tactical', 'veteran', 'elite'] as BotDifficulty[]).map((d) => (
                      <button
                        key={d}
                        onClick={() => setDifficulty(d)}
                        className={`py-1.5 text-[11px] font-medium capitalize cursor-pointer ${
                          difficulty === d ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  disabled={!ready}
                  onClick={() => onCreateMatch(playerName, selectedMap, difficulty, `${MAPS[selectedMap].name} 5v5`)}
                  className="px-7 py-3 bg-amber-500 text-slate-950 font-display text-sm font-bold tracking-wide hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  Deploy 5v5 Match
                </button>
                {rooms[0] && (
                  <button
                    disabled={!ready}
                    onClick={() => onJoinMatch(rooms[0].roomId, playerName)}
                    className="px-5 py-3 bg-[#161D2B] border border-white/15 text-slate-200 text-sm font-semibold hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    Quick Join Live Server
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#0F141D]/92 border border-white/10 p-5 space-y-3">
              <div className="font-display text-sm font-bold text-white">Key Bindings</div>
              <div className="grid grid-cols-2 gap-y-2 text-xs">
                <span className="text-slate-400">Move / Jump / Crouch</span>
                <span className="text-slate-200 font-mono-num text-right">WASD · Space · C/Ctrl</span>
                <span className="text-slate-400">Walk Silently</span>
                <span className="text-slate-200 font-mono-num text-right">Left Shift</span>
                <span className="text-slate-400">Fire / Scope Zoom</span>
                <span className="text-slate-200 font-mono-num text-right">LMB · RMB</span>
                <span className="text-slate-400">Reload / Weapons</span>
                <span className="text-slate-200 font-mono-num text-right">R · 1–4</span>
                <span className="text-slate-400">Plant or Defuse Core</span>
                <span className="text-slate-200 font-mono-num text-right">Hold E</span>
                <span className="text-slate-400">Toggle Blast Door</span>
                <span className="text-slate-200 font-mono-num text-right">F</span>
                <span className="text-slate-400">Buy Menu / Scoreboard</span>
                <span className="text-slate-200 font-mono-num text-right">B · Tab</span>
              </div>
            </div>
          </div>
        )}

        {tab === 'lobby' && (
          <div className="bg-[#0F141D]/95 border border-white/10 p-6 space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-white">Multiplayer Lobby Browser</h2>
                <p className="text-xs text-slate-400 mt-1">
                  Join an active server-authoritative WebSocket match or host a new room. Empty slots automatically backfill with AI bots.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="Room Name"
                  className="bg-[#121722] border border-white/15 px-3 py-2 text-xs text-white outline-none"
                />
                <button
                  disabled={!ready}
                  onClick={() => onCreateMatch(playerName, selectedMap, difficulty, roomName)}
                  className="px-4 py-2 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
                >
                  Create Room
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {rooms.map((r) => (
                <div
                  key={r.roomId}
                  className="flex flex-wrap items-center justify-between gap-4 bg-[#121722] border border-white/10 px-4 py-3"
                >
                  <div>
                    <div className="font-display text-sm font-bold text-white">{r.roomName}</div>
                    <div className="text-xs text-slate-400 mt-0.5 font-mono-num">
                      {MAPS[r.mapId].name} · Round {r.roundNumber} · Score {r.syndicateScore}:{r.vanguardScore} · {r.humanCount} human(s) · {r.botDifficulty} AI
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={!ready}
                      onClick={() => onJoinMatch(r.roomId, playerName, 'spectator')}
                      className="px-3 py-1.5 text-xs bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
                    >
                      Spectate
                    </button>
                    <button
                      disabled={!ready}
                      onClick={() => onJoinMatch(r.roomId, playerName)}
                      className="px-4 py-1.5 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
                    >
                      Join Match
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'arsenal' && (
          <div className="bg-[#0F141D]/95 border border-white/10 p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-white">Fictional Tactical Arsenal</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {Object.values(WEAPONS).map((w) => (
                <div key={w.id} className="bg-[#121722] border border-white/10 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-white">{w.name}</span>
                    <span className="font-mono-num text-xs font-semibold text-emerald-400">
                      {w.cost === 0 ? 'Standard' : `$${w.cost}`}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{w.description}</p>
                  <div className="mt-2 text-[11px] text-slate-400 font-mono-num">
                    Damage {w.damage} · HS ×{w.headMultiplier} · Armor Pen {Math.round(w.armorPenetration * 100)}%
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'assets' && (
          <div className="bg-[#0F141D]/95 border border-white/10 p-6 space-y-4 max-h-[65vh] overflow-y-auto">
            <div>
              <h2 className="font-display text-xl font-bold text-white">Verified 3D Asset &amp; PBR Manifest</h2>
              <p className="text-xs text-slate-400 mt-1">
                All models, PBR textures, and HDRI skyboxes downloaded locally into public/assets/ with verified licenses. Audio is 100% procedural Web Audio synthesis.
              </p>
            </div>
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="text-slate-400 border-b border-white/10">
                  <th className="py-2">Asset</th>
                  <th className="py-2">Source</th>
                  <th className="py-2">License</th>
                  <th className="py-2 text-right">Size</th>
                </tr>
              </thead>
              <tbody>
                {manifest.map((item) => (
                  <tr key={item.name} className="border-b border-white/5 text-slate-300">
                    <td className="py-2 font-medium text-white">{item.name}</td>
                    <td className="py-2">{item.source}</td>
                    <td className="py-2 text-emerald-400">{item.license}</td>
                    <td className="py-2 text-right font-mono-num">
                      {(item.bytes / 1048576).toFixed(2)} MB
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <footer className="text-xs text-slate-400 flex items-center justify-between border-t border-white/10 pt-3">
        <span>Sector Zero · WebGL2 PBR Engine · Server-Authoritative WebSocket 5v5</span>
        <span>Best of 12 Rounds · First to 7 Wins</span>
      </footer>
    </div>
  );
}
