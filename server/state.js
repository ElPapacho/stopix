const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

const VOTING_SECONDS_PER_CAT = 15;
const RESULTS_SECONDS = 12;
const OFFICIAL_LOBBY_COUNTDOWN_SEC = 30;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

// In-memory store of all active rooms (official + user-created)
const rooms = new Map();

module.exports = {
  PORT,
  PUBLIC_DIR,
  VOTING_SECONDS_PER_CAT,
  RESULTS_SECONDS,
  OFFICIAL_LOBBY_COUNTDOWN_SEC,
  MIME_TYPES,
  rooms
};
