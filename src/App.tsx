import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BotDifficulty,
  ClientMessage,
  MapId,
  MatchSnapshot,
  RoomSummary,
  ServerMessage,
  TeamId,
} from '../shared/types';
import { BuyMenuModal } from './components/BuyMenuModal';
import { MainMenu } from './components/MainMenu';
import { ScoreboardModal } from './components/ScoreboardModal';
import { SettingsModal } from './components/SettingsModal';
import { TacticalHUD } from './components/TacticalHUD';
import { FPSGameEngine, GameSettings, LocalHudState } from './game/FPSGameEngine';

const DEFAULT_SETTINGS: GameSettings = {
  graphicsQuality: 'high',
  fov: 88,
  mouseSensitivity: 1.0,
  masterVolume: 0.75,
  sfxVolume: 0.85,
  ambientVolume: 0.35,
  crosshairColor: '#22c55e',
};

const DEFAULT_HUD: LocalHudState = {
  pointerLocked: false,
  spread: 0.01,
  zoomed: false,
  activeSlot: 2,
  nearbyDoorId: null,
  canPlant: false,
  canDefuse: false,
  spectatingName: null,
  hitMarkerUntil: 0,
  hitMarkerHeadshot: false,
  damageFlashUntil: 0,
  damageAngleRad: 0,
  zoneName: 'Ironworks Foundry',
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FPSGameEngine | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const [loadingPct, setLoadingPct] = useState(0);
  const [loadingLabel, setLoadingLabel] = useState('Initializing WebGL2...');
  const [engineReady, setEngineReady] = useState(false);

  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [selectedMap, setSelectedMap] = useState<MapId>('foundry');
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [inMatch, setInMatch] = useState(false);
  const [snapshot, setSnapshot] = useState<MatchSnapshot | null>(null);
  const [hud, setHud] = useState<LocalHudState>(DEFAULT_HUD);

  const [buyOpen, setBuyOpen] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tabDown, setTabDown] = useState(false);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);

  const sendNet = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  // WebSocket Connection & Auto-Reconnect
  useEffect(() => {
    let alive = true;
    let reconnectTimer: number | undefined;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onmessage = (ev) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        if (msg.type === 'welcome') {
          setPlayerId(msg.playerId);
        } else if (msg.type === 'rooms_list') {
          setRooms(msg.rooms);
        } else if (msg.type === 'joined_room') {
          setPlayerId(msg.playerId);
          setInMatch(true);
          setPauseOpen(false);
          setBuyOpen(false);
          engineRef.current?.setMatchMode(true, false, msg.playerId);
        } else if (msg.type === 'snapshot') {
          setSnapshot(msg.snapshot);
          engineRef.current?.applySnapshot(msg.snapshot);
        } else if (msg.type === 'hit_confirm') {
          engineRef.current?.onHitConfirm(msg.headshot);
        } else if (msg.type === 'damaged') {
          engineRef.current?.onDamaged(msg.dir, msg.damage);
        } else if (msg.type === 'shot_event') {
          engineRef.current?.onShotEvent(msg.shooterId, msg.weapon, msg.origin, msg.hitPoint, msg.surface, msg.normal);
        } else if (msg.type === 'explosion_event') {
          engineRef.current?.onExplosionEvent(msg.kind, msg.pos);
        }
      };

      ws.onclose = () => {
        if (alive) {
          reconnectTimer = window.setTimeout(connect, 1500);
        }
      };
    };

    connect();
    return () => {
      alive = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, []);

  // Mount Three.js Engine once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const engine = new FPSGameEngine(mount, settings, sendNet, (nextHud) => setHud(nextHud));
    engineRef.current = engine;

    engine.initialize((pct, label) => {
      setLoadingPct(pct);
      setLoadingLabel(label);
    }).then(() => {
      setEngineReady(true);
    });

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sendNet]);

  // Sync settings to engine
  useEffect(() => {
    engineRef.current?.setSettings(settings);
  }, [settings]);

  // Sync modal menu lock state to engine
  const isAnyMenuOpen = !inMatch || buyOpen || pauseOpen || settingsOpen || snapshot?.phase === 'match_end';
  useEffect(() => {
    engineRef.current?.setMenuOpen(isAnyMenuOpen);
  }, [isAnyMenuOpen]);

  // Global Match Hotkeys (B, Tab, Escape)
  useEffect(() => {
    if (!inMatch) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;

      if (e.code === 'KeyB') {
        e.preventDefault();
        setBuyOpen((prev) => {
          const next = !prev;
          if (!next) engineRef.current?.requestPointerLock();
          return next;
        });
      } else if (e.code === 'Tab') {
        e.preventDefault();
        setTabDown(true);
      } else if (e.code === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false);
        } else if (buyOpen) {
          setBuyOpen(false);
        } else {
          setPauseOpen((prev) => !prev);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setTabDown(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [inMatch, buyOpen, settingsOpen]);

  const handleSelectMap = (mapId: MapId) => {
    setSelectedMap(mapId);
    engineRef.current?.loadMap(mapId);
  };

  const handleCreateMatch = (
    playerName: string,
    mapId: MapId,
    botDifficulty: BotDifficulty,
    roomName: string
  ) => {
    engineRef.current?.sound.unlock();
    engineRef.current?.sound.playUIClick();
    sendNet({ type: 'create_room', roomName, mapId, botDifficulty, playerName });
  };

  const handleJoinMatch = (roomId: string, playerName: string, team?: TeamId) => {
    engineRef.current?.sound.unlock();
    engineRef.current?.sound.playUIClick();
    sendNet({ type: 'join_room', roomId, playerName, team });
  };

  const handleLeaveMatch = () => {
    sendNet({ type: 'leave_room' });
    setInMatch(false);
    setSnapshot(null);
    setPauseOpen(false);
    setBuyOpen(false);
    engineRef.current?.setMatchMode(false, true, null);
  };

  const me = snapshot?.players.find((p) => p.id === playerId);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0B0E14]">
      {/* Dedicated WebGL Mount Container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {/* Main Menu Overlay */}
      {!inMatch && (
        <MainMenu
          loadingPct={loadingPct}
          loadingLabel={loadingLabel}
          ready={engineReady}
          rooms={rooms}
          selectedMap={selectedMap}
          onSelectMap={handleSelectMap}
          onCreateMatch={handleCreateMatch}
          onJoinMatch={handleJoinMatch}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {/* Active Match HUD */}
      {inMatch && snapshot && (
        <TacticalHUD
          snapshot={snapshot}
          localPlayerId={playerId}
          hud={hud}
          crosshairColor={settings.crosshairColor}
          onRequestLock={() => engineRef.current?.requestPointerLock()}
          onOpenBuy={() => setBuyOpen(true)}
          onOpenPause={() => setPauseOpen(true)}
          onSendChat={(text) => sendNet({ type: 'chat', text })}
        />
      )}

      {/* Buy Menu Modal */}
      {inMatch && buyOpen && me && snapshot && (
        <BuyMenuModal
          player={me}
          buyPhaseActive={snapshot.phase === 'buy'}
          onBuy={(item) => {
            engineRef.current?.sound.playUIClick();
            sendNet({ type: 'buy', item });
          }}
          onClose={() => {
            setBuyOpen(false);
            engineRef.current?.requestPointerLock();
          }}
        />
      )}

      {/* Live Tab Scoreboard OR Match Results */}
      {inMatch && snapshot && (tabDown || snapshot.phase === 'match_end') && (
        <ScoreboardModal
          snapshot={snapshot}
          localPlayerId={playerId}
          isMatchEnd={snapshot.phase === 'match_end'}
          onSwitchTeam={(team) => sendNet({ type: 'switch_team', team })}
          onRestartMatch={() => sendNet({ type: 'restart_match' })}
          onLeaveMatch={handleLeaveMatch}
        />
      )}

      {/* Pause Menu */}
      {inMatch && pauseOpen && snapshot && snapshot.phase !== 'match_end' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70">
          <div className="w-full max-w-sm bg-[#0F141D] border border-white/15 p-6 space-y-3">
            <div className="border-b border-white/10 pb-3">
              <div className="text-xs text-slate-400">{snapshot.roomName}</div>
              <h2 className="font-display text-xl font-bold text-white">Match Paused</h2>
            </div>

            <button
              onClick={() => {
                setPauseOpen(false);
                engineRef.current?.requestPointerLock();
              }}
              className="w-full py-2.5 bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 cursor-pointer"
            >
              Resume Match
            </button>
            <button
              onClick={() => {
                setPauseOpen(false);
                setBuyOpen(true);
              }}
              className="w-full py-2.5 bg-[#161D2B] border border-white/10 text-slate-200 text-sm hover:bg-slate-800 cursor-pointer"
            >
              Open Buy Menu (B)
            </button>
            <button
              onClick={() => setSettingsOpen(true)}
              className="w-full py-2.5 bg-[#161D2B] border border-white/10 text-slate-200 text-sm hover:bg-slate-800 cursor-pointer"
            >
              Settings
            </button>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => {
                  sendNet({ type: 'switch_team', team: 'syndicate' });
                  setPauseOpen(false);
                }}
                className="py-2 text-xs font-medium bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 cursor-pointer"
              >
                Join Syndicate
              </button>
              <button
                onClick={() => {
                  sendNet({ type: 'switch_team', team: 'vanguard' });
                  setPauseOpen(false);
                }}
                className="py-2 text-xs font-medium bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/25 cursor-pointer"
              >
                Join Vanguard
              </button>
            </div>
            <button
              onClick={() => {
                sendNet({ type: 'restart_match' });
                setPauseOpen(false);
              }}
              className="w-full py-2.5 bg-[#161D2B] border border-white/10 text-slate-300 text-xs hover:bg-slate-800 cursor-pointer"
            >
              Restart Match
            </button>
            <button
              onClick={handleLeaveMatch}
              className="w-full py-2.5 bg-red-950/50 border border-red-500/30 text-red-300 text-sm hover:bg-red-900/50 cursor-pointer"
            >
              Leave to Main Menu
            </button>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={setSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
