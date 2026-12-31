// =========================================================
// STOPIX — MAIN Backend Entry Point
// Connects HTTP routes, WebSocket handlers, Game Engine & Official Rooms
// =========================================================
const http = require('http');
const os = require('os');
const { WebSocketServer } = require('ws');

const { PORT } = require('./server/state');
const { handleHttpRequest } = require('./server/routes');
const {
  bindEngineHooks,
  resetOfficialRoomToLobby,
  initOfficialRooms
} = require('./server/officialRooms');
const {
  setOfficialResetHook,
  clearVotingTimers,
  startRound
} = require('./server/gameEngine');
const { attachWebSocketHandlers } = require('./server/wsHandlers');

// Wire cross-module hooks cleanly (zero circular dependency issues)
bindEngineHooks({ startRound, clearVotingTimers });
setOfficialResetHook(resetOfficialRoomToLobby);

// Create HTTP + WebSocket servers
const server = http.createServer(handleHttpRequest);
const wss = new WebSocketServer({ server });
attachWebSocketHandlers(wss);

// Initialize the 5 always-ready official public server rooms
initOfficialRooms();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🕹️  STOPIX corriendo en:`);
  console.log(`   Local:   http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`   Red Wi-Fi: http://${net.address}:${PORT}`);
      }
    }
  }
  console.log('');
});
