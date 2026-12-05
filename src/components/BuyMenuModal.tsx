import { PlayerState, WeaponId } from '../../shared/types';
import { ARMOR_COST, ARMOR_HELMET_COST, WEAPONS } from '../../shared/weapons';

interface BuyMenuModalProps {
  player: PlayerState;
  buyPhaseActive: boolean;
  onBuy: (item: WeaponId | 'armor' | 'armor_helmet') => void;
  onClose: () => void;
}

const BUY_WEAPONS: WeaponId[] = ['viper45', 'aegis47', 'helios_sr', 'pulse_frag', 'cryo_smoke'];

export function BuyMenuModal({ player, buyPhaseActive, onBuy, onClose }: BuyMenuModalProps) {
  const helmetCost = player.armor >= 100 && !player.hasHelmet ? 350 : ARMOR_HELMET_COST;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70">
      <div className="w-full max-w-3xl bg-[#0F141D] border border-white/15 p-6">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Tactical Armory</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {buyPhaseActive
                ? 'Purchase primary weapons, tactical armor, and utility before round start.'
                : 'Buy phase has ended. Gear can only be purchased during the buy window.'}
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-[11px] text-slate-400">Available Credits</div>
              <div className="font-mono-num text-xl font-bold text-emerald-400">${player.credits}</div>
            </div>
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              Close (B)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
          {/* Firearms & Utility */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-400">Weapons &amp; Utility</div>
            {BUY_WEAPONS.map((wId) => {
              const spec = WEAPONS[wId];
              const owned = player.primaryWeapon === wId || (player.utilityWeapon === wId && player.utilityCount > 0);
              const affordable = buyPhaseActive && player.credits >= spec.cost && !owned;
              return (
                <button
                  key={wId}
                  disabled={!affordable}
                  onClick={() => onBuy(wId)}
                  className={`w-full text-left p-3 border transition-colors ${
                    owned
                      ? 'bg-amber-500/10 border-amber-500/40'
                      : affordable
                      ? 'bg-[#161D2B] border-white/10 hover:border-amber-400 cursor-pointer'
                      : 'bg-[#121722]/60 border-white/5 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold text-white">{spec.name}</span>
                    <span className="font-mono-num text-sm font-bold text-emerald-400">
                      {owned ? 'Equipped' : `$${spec.cost}`}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-slate-400">{spec.description}</div>
                  <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-400 font-mono-num">
                    <span>DMG {spec.damage}</span>
                    <span>·</span>
                    <span>MAG {spec.magSize}</span>
                    <span>·</span>
                    <span>{spec.category}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Armor & Current Loadout */}
          <div className="space-y-3">
            <div className="text-xs font-semibold text-slate-400">Ballistic Protection</div>
            <button
              disabled={!buyPhaseActive || player.credits < ARMOR_COST || player.armor >= 100}
              onClick={() => onBuy('armor')}
              className={`w-full text-left p-3.5 border transition-colors ${
                player.armor >= 100
                  ? 'bg-cyan-500/10 border-cyan-500/40'
                  : buyPhaseActive && player.credits >= ARMOR_COST
                  ? 'bg-[#161D2B] border-white/10 hover:border-cyan-400 cursor-pointer'
                  : 'bg-[#121722]/60 border-white/5 opacity-50 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold text-white">Kevlar Vest (100 Armor)</span>
                <span className="font-mono-num text-sm font-bold text-emerald-400">
                  {player.armor >= 100 ? 'Equipped' : `$${ARMOR_COST}`}
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-400">Absorbs torso ballistic trauma and shrapnel.</div>
            </button>

            <button
              disabled={!buyPhaseActive || player.credits < helmetCost || (player.armor >= 100 && player.hasHelmet)}
              onClick={() => onBuy('armor_helmet')}
              className={`w-full text-left p-3.5 border transition-colors ${
                player.hasHelmet && player.armor >= 100
                  ? 'bg-cyan-500/10 border-cyan-500/40'
                  : buyPhaseActive && player.credits >= helmetCost
                  ? 'bg-[#161D2B] border-white/10 hover:border-cyan-400 cursor-pointer'
                  : 'bg-[#121722]/60 border-white/5 opacity-50 cursor-not-allowed'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-sm font-bold text-white">Kevlar Vest + Tactical Helmet</span>
                <span className="font-mono-num text-sm font-bold text-emerald-400">
                  {player.hasHelmet && player.armor >= 100 ? 'Equipped' : `$${helmetCost}`}
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-400">Reduces lethal headshot multipliers against rifles and SMGs.</div>
            </button>

            <div className="border border-white/10 bg-[#121722] p-4 mt-4">
              <div className="text-xs font-semibold text-slate-400 mb-2">Active Loadout</div>
              <div className="space-y-1.5 text-xs text-slate-200">
                <div className="flex justify-between">
                  <span className="text-slate-400">Primary</span>
                  <span className="font-semibold">{player.primaryWeapon ? WEAPONS[player.primaryWeapon].name : 'None'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Sidearm</span>
                  <span className="font-semibold">{WEAPONS[player.secondaryWeapon].name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Utility</span>
                  <span className="font-semibold">
                    {player.utilityWeapon && player.utilityCount > 0 ? WEAPONS[player.utilityWeapon].name : 'None'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Protection</span>
                  <span className="font-mono-num font-semibold text-cyan-300">
                    {player.armor} {player.hasHelmet ? '(+Helmet)' : ''}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
