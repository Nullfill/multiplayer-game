import { useEffect, useRef } from 'react';
import { MAPS } from '../../shared/maps';
import { MatchSnapshot, PlayerState } from '../../shared/types';

interface RadarMinimapProps {
  snapshot: MatchSnapshot;
  localPlayerId: string | null;
}

export function RadarMinimap({ snapshot, localPlayerId }: RadarMinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const map = MAPS[snapshot.mapId];
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Map bounds to canvas coordinates
    const minX = map.bounds.minX;
    const maxX = map.bounds.maxX;
    const minZ = map.bounds.minZ;
    const maxZ = map.bounds.maxZ;

    const toPx = (wx: number, wz: number): [number, number] => [
      ((wx - minX) / (maxX - minX)) * w,
      ((wz - minZ) / (maxZ - minZ)) * h,
    ];

    // Background
    ctx.fillStyle = 'rgba(11, 14, 20, 0.88)';
    ctx.fillRect(0, 0, w, h);

    // Draw walls & structures
    for (const c of map.colliders) {
      if (c.isFloor) continue;
      const [x1, y1] = toPx(c.x - c.w / 2, c.z - c.d / 2);
      const [x2, y2] = toPx(c.x + c.w / 2, c.z + c.d / 2);
      ctx.fillStyle = c.h > 2.5 ? 'rgba(148, 163, 184, 0.35)' : 'rgba(100, 116, 139, 0.25)';
      ctx.fillRect(x1, y1, Math.max(1.5, x2 - x1), Math.max(1.5, y2 - y1));
    }

    // Bomb sites A & B
    for (const site of [map.sites.A, map.sites.B]) {
      const [sx, sy] = toPx(site.x, site.z);
      ctx.strokeStyle = site.id === 'A' ? 'rgba(245, 158, 11, 0.7)' : 'rgba(6, 182, 212, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, sy, 10, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = site.id === 'A' ? '#fbbf24' : '#22d3ee';
      ctx.font = '700 10px Oxanium, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(site.id, sx, sy);
    }

    // Active smoke clouds
    const now = Date.now();
    for (const s of snapshot.smokes) {
      if (now > s.expiresAt) continue;
      const [sx, sy] = toPx(s.x, s.z);
      ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
      ctx.beginPath();
      ctx.arc(sx, sy, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bomb marker if dropped or planted
    if (snapshot.bomb.status === 'dropped' || snapshot.bomb.status === 'planted') {
      const [bx, by] = toPx(snapshot.bomb.x, snapshot.bomb.z);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(bx - 3, by - 3, 6, 6);
    }

    const me = snapshot.players.find((p) => p.id === localPlayerId);
    const myTeam = me?.team;

    // Players
    for (const p of snapshot.players) {
      if (!p.alive || p.team === 'spectator') continue;
      const isFriendly = myTeam === 'spectator' || p.team === myTeam || p.id === localPlayerId;
      // Only show enemies on radar if close or bomb carrier spotted, keep teammates always visible
      if (!isFriendly && me && Math.hypot(p.x - me.x, p.z - me.z) > 18) continue;

      const [px, py] = toPx(p.x, p.z);
      const color = p.id === localPlayerId ? '#ffffff' : p.team === 'syndicate' ? '#f59e0b' : '#06b6d4';

      if (p.id === localPlayerId) {
        // Draw FOV cone
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.beginPath();
        ctx.moveTo(px, py);
        const heading = -p.yaw - Math.PI / 2;
        ctx.arc(px, py, 20, heading - 0.55, heading + 0.55);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, p.id === localPlayerId ? 3.8 : 3.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [snapshot, localPlayerId]);

  return (
    <div className="border border-white/10 bg-[#0B0E14]/90 p-1.5">
      <canvas ref={canvasRef} width={156} height={172} className="block" />
    </div>
  );
}
