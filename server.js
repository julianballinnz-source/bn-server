const http = require('http');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('BattleNight Signaling Server OK');
});

const wss = new WebSocketServer({ server });

// rooms: { code: { host: ws, guest: ws } }
const rooms = {};

wss.on('connection', (ws) => {
  ws._room = null;
  ws._role = null;

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const { type, code } = msg;

    if (type === 'host') {
      // Host creates a room
      rooms[code] = { host: ws, guest: null };
      ws._room = code;
      ws._role = 'host';
      ws.send(JSON.stringify({ type: 'hosted', code }));
      console.log(`[+] Room ${code} created`);
    }
    else if (type === 'join') {
      const room = rooms[code];
      if (!room || !room.host) {
        ws.send(JSON.stringify({ type: 'error', msg: 'Room not found' }));
        return;
      }
      room.guest = ws;
      ws._room = code;
      ws._role = 'guest';
      ws.send(JSON.stringify({ type: 'joined', code }));
      // Tell host a guest arrived
      room.host.send(JSON.stringify({ type: 'guest-joined' }));
      console.log(`[+] Guest joined room ${code}`);
    }
    else if (type === 'signal') {
      // Relay offer/answer/ice between host and guest
      const room = rooms[ws._room];
      if (!room) return;
      const target = ws._role === 'host' ? room.guest : room.host;
      if (target && target.readyState === 1) {
        target.send(JSON.stringify({ type: 'signal', data: msg.data }));
      }
    }
  });

  ws.on('close', () => {
    const code = ws._room;
    if (!code || !rooms[code]) return;
    const room = rooms[code];
    // Notify the other peer
    const other = ws._role === 'host' ? room.guest : room.host;
    if (other && other.readyState === 1) {
      other.send(JSON.stringify({ type: 'peer-left' }));
    }
    // Clean up
    if (ws._role === 'host') delete rooms[code];
    else room.guest = null;
    console.log(`[-] ${ws._role} left room ${code}`);
  });
});

server.listen(PORT, () => console.log(`BattleNight server running on port ${PORT}`));
