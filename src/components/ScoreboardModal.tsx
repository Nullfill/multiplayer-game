import { MAPS } from '../../shared/maps';
import { MatchSnapshot, PlayerState, TeamId } from '../../shared/types';

interface ScoreboardModalProps {
  snapshot: MatchSnapshot;
  localPlayerId: string | null;
  isMatchEnd: boolean;
  onSwitchTeam: (team: TeamId) => void;
  onRestartMatch: () => void;
  onLeaveMatch: () => void;
}

export function ScoreboardModal({
  snapshot,
  localPlayerId,
  isMatchEnd,
  onSwitchTeam,
  onRestartMatch,
  onLeaveMatch,
}: ScoreboardModalProps) {
  const syn = snapshot.players
    .filter((p) => p.team === 'syndicate')
    .sort((a, b) => b.score - a.score);
  const van = snapshot.players
    .filter((p) => p.team === 'vanguard')
    .sort((a, b) => b.score - a.score);

  const winner =
    snapshot.syndicateScore > snapshot.vanguardScore
      ? 'Syndicate Victory'
      : snapshot.vanguardScore > snapshot.syndicateScore
      ? 'Vanguard Victory'
      : 'Match Draw';

  const renderTable = (title: string, colorClass: string, list: PlayerState[], teamId: TeamId) => (
    <div className="border border-white/10 bg-[#121722]">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/10">
        <span className={`font-display text-sm font-bold ${colorClass}`}>{title}</span>
        {!isMatchEnd && (
          <button
            onClick={() => onSwitchTeam(teamId)}
            className="text-xs text-slate-300 hover:text-white underline cursor-pointer"
          >
            Join Team
          </button>
        )}
      </div>
      <table className="w-full text-xs text-left">
        <thead>
          <tr className="text-slate-400 border-b border-white/5">
            <th className="py-2 px-4 font-medium">Operator</th>
            <th className="py-2 px-2 font-medium text-right">K</th>
            <th className="py-2 px-2 font-medium text-right">D</th>
            <th className="py-2 px-2 font-medium text-right">DMG</th>
            <th className="py-2 px-2 font-medium text-right">Score</th>
            <th className="py-2 px-4 font-medium text-right">Ping</th>
          </tr>
        </thead>
        <tbody>
          {list.map((p) => (
            <tr
              key={p.id}
              className={`border-b border-white/5 ${
                p.id === localPlayerId ? 'bg-white/5 text-white font-semibold' : 'text-slate-300'
              }`}
            >
              <td className="py-2 px-4">
                <span>{p.name}</span>
                {p.isBot && <span className="ml-2 text-[11px] text-slate-500">AI</span>}
                {!p.alive && <span className="ml-2 text-[11px] text-red-400">KO</span>}
              </td>
              <td className="py-2 px-2 text-right font-mono-num">{p.kills}</td>
              <td className="py-2 px-2 text-right font-mono-num">{p.deaths}</td>
              <td className="py-2 px-2 text-right font-mono-num">{p.damageDealt}</td>
              <td className="py-2 px-2 text-right font-mono-num">{p.score}</td>
              <td className="py-2 px-4 text-right font-mono-num text-slate-400">
                {p.isBot ? 'BOT' : `${p.ping}ms`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-4xl bg-[#0B0E14] border border-white/15 p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <div className="text-xs text-slate-400">
              {MAPS[snapshot.mapId].name} · Round {snapshot.roundNumber} of {snapshot.maxRounds} · Difficulty:{' '}
              {snapshot.botDifficulty}
            </div>
            <h2 className="font-display text-2xl font-bold text-white mt-0.5">
              {isMatchEnd ? winner : snapshot.roomName}
            </h2>
          </div>
          <div className="flex items-center gap-5 font-display text-3xl font-bold font-mono-num">
            <span className="text-amber-400">{snapshot.syndicateScore}</span>
            <span className="text-slate-600 text-xl">:</span>
            <span className="text-cyan-400">{snapshot.vanguardScore}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderTable('Syndicate (Attackers)', 'text-amber-400', syn, 'syndicate')}
          {renderTable('Vanguard (Defenders)', 'text-cyan-400', van, 'vanguard')}
        </div>

        <div className="flex items-center justify-between pt-2">
          {!isMatchEnd ? (
            <button
              onClick={() => onSwitchTeam('spectator')}
              className="px-4 py-2 text-xs font-medium bg-slate-800 text-slate-300 hover:bg-slate-700 cursor-pointer"
            >
              Move to Spectator
            </button>
          ) : (
            <div />
          )}

          {isMatchEnd && (
            <div className="flex items-center gap-3">
              <button
                onClick={onLeaveMatch}
                className="px-4 py-2 text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                Main Menu
              </button>
              <button
                onClick={onRestartMatch}
                className="px-5 py-2 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                Play Rematch
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
