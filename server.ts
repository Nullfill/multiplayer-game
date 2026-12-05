import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { ClientMessage } from './shared/types';
import { MatchRoom } from './server/MatchRoom';

const PORT = 3000;

async function start() {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  const rooms = new Map<string, MatchRoom>();
  // Default public lobby room always visible in browser
  const defaultRoom = new MatchRoom('alpha-1', 'Competitive 5v5 · Ironworks', 'foundry', 'tactical');
  rooms.set(defaultRoom.roomId, defaultRoom);

  const clientRoom = new Map<string, string>();

  const broadcastRoomsList = (ws?: WebSocket) => {
    const list = [...rooms.values()].map((r) => r.getSummary());
    const payload = JSON.stringify({ type: 'rooms_list', rooms: list });
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    } else {
      for (const client of wss.clients) {
        if (client.readyState === WebSocket.OPEN) client.send(payload);
      }
    }
  };

  wss.on('connection', (ws) => {
    const playerId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    ws.send(JSON.stringify({ type: 'welcome', playerId }));
    broadcastRoomsList(ws);

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.type === 'list_rooms') {
        broadcastRoomsList(ws);
        return;
      }

      if (msg.type === 'create_room') {
        // Leave existing room first
        const prevId = clientRoom.get(playerId);
        if (prevId) rooms.get(prevId)?.removeHuman(playerId);

        const roomId = `room_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
        const room = new MatchRoom(roomId, msg.roomName || 'Tactical Match', msg.mapId, msg.botDifficulty);
        rooms.set(roomId, room);
        room.startLoop();
        room.addHuman(playerId, msg.playerName, ws);
        room.startMatch();
        clientRoom.set(playerId, roomId);
        broadcastRoomsList();
        return;
      }

      if (msg.type === 'join_room') {
        const prevId = clientRoom.get(playerId);
        if (prevId) rooms.get(prevId)?.removeHuman(playerId);

        const room = rooms.get(msg.roomId);
        if (!room) {
          ws.send(JSON.stringify({ type: 'error', message: 'Match room not found.' }));
          return;
        }
        room.startLoop();
        room.addHuman(playerId, msg.playerName, ws, msg.team);
        if (room.getSummary().phase === 'lobby') {
          room.startMatch();
        }
        clientRoom.set(playerId, room.roomId);
        broadcastRoomsList();
        return;
      }

      const activeRoomId = clientRoom.get(playerId);
      if (!activeRoomId) return;
      const room = rooms.get(activeRoomId);
      if (!room) return;

      switch (msg.type) {
        case 'leave_room':
          room.removeHuman(playerId);
          clientRoom.delete(playerId);
          if (!room.hasHumans() && room.roomId !== 'alpha-1') {
            rooms.delete(room.roomId);
          }
          broadcastRoomsList();
          break;
        case 'switch_team':
          room.switchTeam(playerId, msg.team);
          break;
        case 'start_match':
          room.startMatch();
          break;
        case 'restart_match':
          room.restartMatch(msg.mapId, msg.botDifficulty);
          break;
        case 'input':
          room.handleInput(playerId, msg);
          break;
        case 'shoot':
          room.handleShoot(playerId, msg.weapon, msg.origin, msg.dir);
          break;
        case 'reload':
          room.handleReload(playerId);
          break;
        case 'buy':
          room.handleBuy(playerId, msg.item);
          break;
        case 'toggle_door':
          room.handleToggleDoor(msg.doorId);
          break;
        case 'throw_utility':
          room.handleThrowUtility(playerId, msg.weapon, msg.origin, msg.dir);
          break;
        case 'bump_prop':
          room.handleBumpProp(msg.propId, msg.impulse);
          break;
        case 'chat':
          room.handleChat(playerId, msg.text);
          break;
      }
    });

    ws.on('close', () => {
      const activeRoomId = clientRoom.get(playerId);
      if (activeRoomId) {
        const room = rooms.get(activeRoomId);
        room?.removeHuman(playerId);
        clientRoom.delete(playerId);
        if (room && !room.hasHumans() && room.roomId !== 'alpha-1') {
          rooms.delete(room.roomId);
        }
        broadcastRoomsList();
      }
    });
  });

  app.get('/api/manifest', (_req, res) => {
    const p = path.resolve(process.cwd(), 'public/assets/manifest.json');
    if (fs.existsSync(p)) {
      res.sendFile(p);
    } else {
      res.json([]);
    }
  });

  // Explicitly serve public/assets
  app.use('/assets', express.static(path.resolve(process.cwd(), 'public/assets')));

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server, path: '/__vite_ws' },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server, path: '/__vite_ws' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Sector Zero server listening on http://0.0.0.0:${PORT}`);
  });
}

start();
