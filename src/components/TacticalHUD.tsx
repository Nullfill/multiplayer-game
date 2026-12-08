import { useState } from 'react';
import { MatchSnapshot, PlayerState } from '../../shared/types';
import { WEAPONS } from '../../shared/weapons';
import { LocalHudState } from '../game/FPSGameEngine';
import { RadarMinimap } from './RadarMinimap';

interface TacticalHUDProps {
  snapshot: MatchSnapshot;
  localPlayerId: string | null;
  hud: LocalHudState;
  crosshairColor: string;
  onRequestLock: () => void;
  onOpenBuy: () => void;
  onOpenPause: () => void;
  onSendChat: (text: string) => void;
}

export function TacticalHUD({
  snapshot,
  localPlayerId,
  hud,
  crosshairColor,
  onRequestLock,
  onOpenBuy,
  onOpenPause,
  onSendChat,
}: TacticalHUDProps) {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');

  const me = snapshot.players.find((p) => p.id === localPlayerId);
  const effectiveSlot = hud.activeSlot ?? me?.activeSlot ?? 1;
  const activeWeaponId =
    effectiveSlot === 1 && me?.primaryWeapon
      ? me.primaryWeapon
      : effectiveSlot === 3
      ? 'arc_knife'
      : effectiveSlot === 4 && me?.utilityWeapon
      ? me.utilityWeapon
      : me?.secondaryWeapon ?? 'kestrel9';

  const weaponSpec = WEAPONS[activeWeaponId];
  const mag = me?.ammoInMag[activeWeaponId] ?? 0;
  const reserve = me?.ammoReserve[activeWeaponId] ?? 0;
  const reloading = !!me && me.reloadingUntil > Date.now();

  const synAlive = snapshot.players.filter((p) => p.team === 'syndicate' && p.alive).length;
  const vanAlive = snapshot.players.filter((p) => p.team === 'vanguard' && p.alive).length;

  const formatTimer = (sec: number) => {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r.toString().padStart(2, '0')}`;
  };

  const nowPerf = performance.now();
  const showHitMarker = nowPerf < hud.hitMarkerUntil;
  const showDamageFlash = nowPerf < hud.damageFlashUntil;

  const spreadPx = Math.min(34, Math.max(4, Math.round(hud.spread * 380)));

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (chatDraft.trim()) {
      onSendChat(chatDraft.trim());
    }
    setChatDraft('');
    setChatOpen(false);
    onRequestLock();
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* Damage vignette & directional hit indicator */}
      {showDamageFlash && (
        <>
          <div
            className="fixed inset-0 border-[18px] border-red-600/45"
            style={{ boxShadow: 'inset 0 0 95px rgba(220, 38, 38, 0.58)' }}
          />
          <div
            className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{ transform: `translate(-50%, -50%) rotate(${hud.damageAngleRad}rad)` }}
          >
            <svg width="210" height="210" viewBox="0 0 210 210">
              <path
                d="M 72 22 A 92 92 0 0 1 138 22"
                fill="none"
                stroke="#ef4444"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <polygon points="105,6 97,18 113,18" fill="#fca5a5" />
            </svg>
          </div>
        </>
      )}

      {/* Helios-SR Optical Scope Overlay */}
      {hud.zoomed && activeWeaponId === 'helios_sr' && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/35">
          <div className="relative h-[86vh] w-[86vh] rounded-full border-4 border-black/95 shadow-[0_0_0_9999px_rgba(0,0,0,0.92)]">
            <div className="absolute inset-x-0 top-1/2 h-px bg-black/80" />
            <div className="absolute inset-y-0 left-1/2 w-px bg-black/80" />
            <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 bg-red-500" />
          </div>
        </div>
      )}

      {/* Top Left: Radar & Zone Name */}
      <div className="fixed left-4 top-4 flex flex-col gap-1.5">
        <RadarMinimap snapshot={snapshot} localPlayerId={localPlayerId} />
        <div className="bg-[#0B0E14]/88 px-2.5 py-1 text-xs font-medium tracking-wide text-slate-300 border border-white/10">
          {hud.zoneName}
        </div>
      </div>

      {/* Top Center: Competitive Match Scoreboard & Timer */}
      <div className="fixed left-1/2 top-4 -translate-x-1/2 flex items-stretch border border-white/10 bg-[#0B0E14]/92">
        <div className="flex items-center gap-3 px-4 py-1.5 border-r border-white/10">
          <div className="text-right">
            <div className="text-[11px] font-medium text-amber-400">Syndicate</div>
            <div className="text-[11px] text-slate-400 font-mono-num">{synAlive} alive</div>
          </div>
          <div className="font-display text-2xl font-bold text-amber-400 font-mono-num">
            {snapshot.syndicateScore}
          </div>
        </div>

        <div className="flex flex-col items-center justify-center px-5 py-1.5 min-w-[116px]">
          <div
            className={`font-mono-num text-xl font-bold leading-none ${
              snapshot.phase === 'planted' ? 'text-red-400' : 'text-white'
            }`}
          >
            {snapshot.phase === 'planted'
              ? formatTimer(snapshot.bomb.plantTimeRemaining)
              : formatTimer(snapshot.phaseTimeLeft)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400 font-mono-num">
            {snapshot.phase === 'buy'
              ? `Buy Phase · R${snapshot.roundNumber}`
              : snapshot.phase === 'planted'
              ? `Core Armed · Site ${snapshot.bomb.site}`
              : snapshot.phase === 'round_end'
              ? 'Round Complete'
              : `Round ${snapshot.roundNumber} / ${snapshot.maxRounds}`}
          </div>
        </div>

        <div className="flex items-center gap-3 px-4 py-1.5 border-l border-white/10">
          <div className="font-display text-2xl font-bold text-cyan-400 font-mono-num">
            {snapshot.vanguardScore}
          </div>
          <div className="text-left">
            <div className="text-[11px] font-medium text-cyan-400">Vanguard</div>
            <div className="text-[11px] text-slate-400 font-mono-num">{vanAlive} alive</div>
          </div>
        </div>
      </div>

      {/* Top Right: Kill Feed & Quick Controls */}
      <div className="fixed right-4 top-4 flex flex-col items-end gap-1.5 max-w-xs">
        <div className="pointer-events-auto flex items-center gap-2">
          {snapshot.phase === 'buy' && me?.alive && (
            <button
              onClick={onOpenBuy}
              className="px-3 py-1.5 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
            >
              Buy Menu (B)
            </button>
          )}
          <button
            onClick={onOpenPause}
            className="px-3 py-1.5 text-xs font-medium bg-[#0B0E14]/90 border border-white/15 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Menu (Esc)
          </button>
        </div>

        <div className="mt-1 flex flex-col items-end gap-1">
          {snapshot.killFeed.map((kf) => (
            <div
              key={kf.id}
              className="flex items-center gap-2 bg-[#0B0E14]/88 border border-white/10 px-2.5 py-1 text-xs"
            >
              <span className={kf.killerTeam === 'syndicate' ? 'text-amber-400 font-semibold' : 'text-cyan-400 font-semibold'}>
                {kf.killerName}
              </span>
              <span className="text-slate-400">
                {kf.headshot ? '[HS] ' : ''}
                {kf.weapon === 'bomb' ? 'Core' : WEAPONS[kf.weapon]?.name ?? kf.weapon}
              </span>
              <span className={kf.victimTeam === 'syndicate' ? 'text-amber-400 font-semibold' : 'text-cyan-400 font-semibold'}>
                {kf.victimName}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Center Dynamic Crosshair & Optical ADS Pinpoint Pip */}
      {me?.alive && !hud.zoomed && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="relative h-24 w-24">
            <div
              className="absolute left-1/2 w-[2px] h-2.5 -translate-x-1/2"
              style={{ bottom: `calc(50% + ${spreadPx}px)`, backgroundColor: crosshairColor }}
            />
            <div
              className="absolute left-1/2 w-[2px] h-2.5 -translate-x-1/2"
              style={{ top: `calc(50% + ${spreadPx}px)`, backgroundColor: crosshairColor }}
            />
            <div
              className="absolute top-1/2 h-[2px] w-2.5 -translate-y-1/2"
              style={{ right: `calc(50% + ${spreadPx}px)`, backgroundColor: crosshairColor }}
            />
            <div
              className="absolute top-1/2 h-[2px] w-2.5 -translate-y-1/2"
              style={{ left: `calc(50% + ${spreadPx}px)`, backgroundColor: crosshairColor }}
            />
            <div
              className="absolute left-1/2 top-1/2 h-[2px] w-[2px] -translate-x-1/2 -translate-y-1/2"
              style={{ backgroundColor: crosshairColor }}
            />
          </div>
        </div>
      )}
      {me?.alive && hud.zoomed && activeWeaponId !== 'helios_sr' && (
        <div
          className="fixed left-1/2 top-1/2 h-[3px] w-[3px] -translate-x-1/2 -translate-y-1/2"
          style={{ backgroundColor: crosshairColor, boxShadow: '0 0 4px rgba(0,0,0,0.85)' }}
        />
      )}

      {showHitMarker && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <svg width="26" height="26" viewBox="0 0 26 26">
            <path
              d="M4 4 L9 9 M22 4 L17 9 M4 22 L9 17 M22 22 L17 17"
              stroke={hud.hitMarkerHeadshot ? '#ef4444' : '#ffffff'}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </div>
      )}

      {/* Center Prompts: Plant / Defuse / Door / Click to Lock */}
      <div className="fixed left-1/2 top-[60%] -translate-x-1/2 flex flex-col items-center gap-2">
        {me && me.plantingProgress > 0 && (
          <div className="w-56 bg-[#0B0E14]/92 border border-amber-500/50 p-2">
            <div className="text-xs font-semibold text-amber-300 text-center mb-1">
              Planting Resonance Core...
            </div>
            <div className="h-1.5 bg-slate-800 w-full">
              <div className="h-full bg-amber-400" style={{ width: `${Math.round(me.plantingProgress * 100)}%` }} />
            </div>
          </div>
        )}
        {me && me.defusingProgress > 0 && (
          <div className="w-56 bg-[#0B0E14]/92 border border-cyan-500/50 p-2">
            <div className="text-xs font-semibold text-cyan-300 text-center mb-1">
              Defusing Resonance Core...
            </div>
            <div className="h-1.5 bg-slate-800 w-full">
              <div className="h-full bg-cyan-400" style={{ width: `${Math.round(me.defusingProgress * 100)}%` }} />
            </div>
          </div>
        )}
        {hud.canPlant && !me?.plantingProgress && (
          <div className="bg-[#0B0E14]/90 border border-amber-500/40 px-3 py-1 text-xs font-semibold text-amber-300">
            Hold [E] to Plant Resonance Core
          </div>
        )}
        {hud.canDefuse && !me?.defusingProgress && (
          <div className="bg-[#0B0E14]/90 border border-cyan-500/40 px-3 py-1 text-xs font-semibold text-cyan-300">
            Hold [E] to Defuse Resonance Core
          </div>
        )}
        {hud.nearbyDoorId && (
          <div className="bg-[#0B0E14]/90 border border-white/15 px-3 py-1 text-xs text-slate-200">
            Press [F] to Toggle Blast Door
          </div>
        )}
        {reloading && (
          <div className="bg-[#0B0E14]/90 border border-white/15 px-3 py-1 text-xs font-medium text-slate-200">
            Reloading...
          </div>
        )}
      </div>

      {/* Buy Phase Preparation Banner */}
      {snapshot.phase === 'buy' && me?.alive && (
        <div className="fixed left-1/2 top-20 -translate-x-1/2 bg-[#0B0E14]/90 border border-amber-500/40 px-4 py-1.5 text-center">
          <div className="text-xs font-semibold text-amber-300 font-mono-num">
            Round Starting in {Math.max(1, Math.ceil(snapshot.phaseTimeLeft))}s · Movement Locked
          </div>
          <div className="text-[11px] text-slate-300">
            Press [B] for Loadout · Keys [1-4] or Scroll Wheel to Switch Weapons
          </div>
        </div>
      )}

      {/* Round End Banner */}
      {snapshot.phase === 'round_end' && (
        <div className="fixed left-1/2 top-28 -translate-x-1/2 bg-[#0B0E14]/94 border border-white/15 px-8 py-4 text-center">
          <div
            className={`font-display text-2xl font-bold ${
              snapshot.lastRoundWinner === 'syndicate' ? 'text-amber-400' : 'text-cyan-400'
            }`}
          >
            {snapshot.lastRoundWinner === 'syndicate' ? 'Syndicate Wins the Round' : 'Vanguard Wins the Round'}
          </div>
          <div className="mt-1 text-sm text-slate-300">{snapshot.lastRoundReason}</div>
        </div>
      )}

      {/* Spectator Banner */}
      {(!me?.alive || me?.team === 'spectator') && hud.spectatingName && (
        <div className="fixed left-1/2 bottom-24 -translate-x-1/2 bg-[#0B0E14]/90 border border-white/15 px-5 py-2 text-center">
          <div className="text-xs text-slate-400">Spectating Operator</div>
          <div className="font-display text-base font-bold text-white">{hud.spectatingName}</div>
          <div className="text-[11px] text-slate-400">Press [Space] to cycle camera</div>
        </div>
      )}

      {/* Click to Lock Pointer Prompt */}
      {!hud.pointerLocked && me?.alive && (
        <div className="pointer-events-auto fixed left-1/2 top-1/2 -translate-x-1/2 translate-y-12">
          <button
            onClick={onRequestLock}
            className="px-5 py-2.5 bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors cursor-pointer"
          >
            Click Viewport to Aim &amp; Lock Mouse
          </button>
        </div>
      )}

      {/* Bottom Left: Health, Armor, Credits & Team Chat */}
      <div className="fixed left-4 bottom-4 flex flex-col gap-2 w-72">
        <div className="bg-[#0B0E14]/88 border border-white/10 p-2.5 text-xs space-y-1 max-h-28 overflow-hidden">
          {snapshot.chat.slice(-4).map((m) => (
            <div key={m.id} className="leading-snug truncate">
              <span
                className={
                  m.team === 'syndicate'
                    ? 'text-amber-400 font-semibold'
                    : m.team === 'vanguard'
                    ? 'text-cyan-400 font-semibold'
                    : 'text-slate-400 font-semibold'
                }
              >
                {m.sender}:{' '}
              </span>
              <span className="text-slate-200">{m.text}</span>
            </div>
          ))}
        </div>

        {chatOpen ? (
          <form onSubmit={handleChatSubmit} className="pointer-events-auto flex gap-1">
            <input
              autoFocus
              value={chatDraft}
              onChange={(e) => setChatDraft(e.target.value)}
              onBlur={() => setChatOpen(false)}
              placeholder="Team message..."
              className="flex-1 bg-[#0B0E14] border border-amber-500/60 px-2.5 py-1.5 text-xs text-white outline-none"
            />
          </form>
        ) : (
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              onClick={() => {
                document.exitPointerLock?.();
                setChatOpen(true);
              }}
              className="px-2 py-1 text-[11px] bg-[#0B0E14]/88 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
            >
              Chat
            </button>
            <button
              onClick={() => onSendChat('Push Site A!')}
              className="px-2 py-1 text-[11px] bg-[#0B0E14]/88 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
            >
              Go A
            </button>
            <button
              onClick={() => onSendChat('Push Site B!')}
              className="px-2 py-1 text-[11px] bg-[#0B0E14]/88 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
            >
              Go B
            </button>
            <button
              onClick={() => onSendChat('Rotate Mid!')}
              className="px-2 py-1 text-[11px] bg-[#0B0E14]/88 border border-white/10 text-slate-300 hover:text-white cursor-pointer"
            >
              Rotate
            </button>
          </div>
        )}

        {me && (
          <div className="flex items-center justify-between bg-[#0B0E14]/92 border border-white/10 px-4 py-2.5">
            <div className="flex items-baseline gap-4">
              <div>
                <div className="text-[11px] text-slate-400">Health</div>
                <div
                  className={`font-display text-2xl font-bold font-mono-num ${
                    me.hp <= 25 ? 'text-red-400' : 'text-white'
                  }`}
                >
                  {me.hp}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Armor{me.hasHelmet ? ' + Helm' : ''}</div>
                <div className="font-display text-xl font-semibold text-cyan-300 font-mono-num">{me.armor}</div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-400">Credits</div>
              <div className="font-mono-num text-base font-bold text-emerald-400">${me.credits}</div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Right: Loadout & Ammo */}
      {me && (
        <div className="fixed right-4 bottom-4 flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 text-xs">
            {me.hasBomb && (
              <span className="bg-amber-500/20 border border-amber-500/50 px-2.5 py-1 font-semibold text-amber-300">
                Core Carrier
              </span>
            )}
            <span
              className={`border px-2.5 py-1 ${
                effectiveSlot === 1
                  ? 'bg-amber-500/20 border-amber-400/70 text-amber-200 font-semibold'
                  : 'bg-[#0B0E14]/88 border-white/10 text-slate-300'
              }`}
            >
              1: {me.primaryWeapon ? WEAPONS[me.primaryWeapon].name : 'Empty'}
            </span>
            <span
              className={`border px-2.5 py-1 ${
                effectiveSlot === 2
                  ? 'bg-amber-500/20 border-amber-400/70 text-amber-200 font-semibold'
                  : 'bg-[#0B0E14]/88 border-white/10 text-slate-300'
              }`}
            >
              2: {WEAPONS[me.secondaryWeapon].name}
            </span>
            <span
              className={`border px-2.5 py-1 ${
                effectiveSlot === 3
                  ? 'bg-amber-500/20 border-amber-400/70 text-amber-200 font-semibold'
                  : 'bg-[#0B0E14]/88 border-white/10 text-slate-300'
              }`}
            >
              3: Arc-Blade
            </span>
            {me.utilityWeapon && me.utilityCount > 0 && (
              <span
                className={`border px-2.5 py-1 ${
                  effectiveSlot === 4
                    ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-200 font-semibold'
                    : 'bg-[#0B0E14]/88 border-white/10 text-cyan-300'
                }`}
              >
                4: {WEAPONS[me.utilityWeapon].name}
              </span>
            )}
          </div>

          <div className="flex items-baseline gap-4 bg-[#0B0E14]/92 border border-white/10 px-5 py-2.5">
            <div className="text-right">
              <div className="text-[11px] text-slate-400">{weaponSpec?.category.toUpperCase()}</div>
              <div className="font-display text-lg font-bold text-white">{weaponSpec?.name}</div>
            </div>
            {weaponSpec && weaponSpec.category !== 'melee' && weaponSpec.category !== 'utility' && (
              <div className="font-mono-num text-2xl font-bold text-white border-l border-white/10 pl-4">
                {mag} <span className="text-sm font-normal text-slate-400">/ {reserve}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
