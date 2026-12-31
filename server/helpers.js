const crypto = require('crypto');
const {
  DEFAULT_CATEGORIES,
  ALL_LETTERS,
  DEFAULT_EXCLUDED_LETTERS
} = require('../data/presets');
const { VOTING_SECONDS_PER_CAT, RESULTS_SECONDS } = require('./state');

// Normalize text for letter matching & duplicate comparison
function normalizeText(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function startsWithLetter(word, letter) {
  const normWord = normalizeText(word);
  const normLetter = normalizeText(letter);
  if (!normWord || normWord.length < 2) return false;
  return normWord.startsWith(normLetter);
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function defaultRules() {
  return {
    categories: [...DEFAULT_CATEGORIES],
    minToStop: 'all', // '0' = libre, 'half' = mitad, 'all' = todas
    roundTime: 60, // seconds, 0 = sin límite
    totalRounds: 5,
    scoringMode: 'classic', // 'classic' | 'arcade' | 'strict' | 'custom'
    ptsUnique: 10,
    ptsDuplicate: 5,
    ptsStopBonus: 0,
    ptsEmpty: 0,
    validationMode: 'vote', // 'auto' | 'vote'
    excludedLetters: [...DEFAULT_EXCLUDED_LETTERS]
  };
}

function getReportThreshold(room) {
  const connectedHumans = room.players.filter((p) => !p.isBot && p.connected).length;
  if (connectedHumans < 4) return 99;
  return Math.max(2, Math.ceil((connectedHumans - 1) * 0.66));
}

function serializeReports(room) {
  const out = {};
  if (!room.reports) return out;
  for (const [targetId, set] of Object.entries(room.reports)) {
    out[targetId] = Array.from(set);
  }
  return out;
}

function sanitizeRoomState(room) {
  const maxPlayers = room.isPublic ? 10 : 20;
  return {
    code: room.code,
    hostId: room.hostId,
    isPublic: !!room.isPublic,
    isOfficial: !!room.isOfficial,
    lobbyCountdown: room.phase === 'lobby' ? (room.lobbyCountdown ?? null) : null,
    hasPin: !!room.pin,
    pin: room.pin || '',
    maxPlayers,
    roomName: room.roomName || '',
    phase: room.phase, // 'lobby' | 'playing' | 'voting' | 'results' | 'gameover'
    rules: room.rules,
    currentRound: room.currentRound,
    currentLetter: room.currentLetter,
    usedLetters: room.usedLetters,
    timeLeft: room.timeLeft,
    stoppedBy: room.stoppedBy,
    chat: (room.chat || []).slice(-30),
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatarId: p.avatarId,
      avatarVariant: p.avatarVariant || 'base',
      rank: p.rank || 'Nv. 1 · 🌱 Novato',
      // Stealth bots in public/official rooms never reveal themselves as bots!
      isBot: room.isPublic ? false : !!p.isBot,
      score: p.score,
      connected: p.isBot ? true : p.connected,
      filledCount: p.filledCount || 0
    })),
    roundAnswers: room.phase === 'voting' || room.phase === 'results' ? room.roundAnswers : undefined,
    votes: room.phase === 'voting' || room.phase === 'results' ? room.votes : undefined,
    votingIndex: room.phase === 'voting' ? (room.votingIndex || 0) : undefined,
    votingTimeLeft: room.phase === 'voting' ? (room.votingTimeLeft || 0) : undefined,
    votingDuration: room.phase === 'voting' ? VOTING_SECONDS_PER_CAT : undefined,
    votingReadyIds: room.phase === 'voting' ? Array.from(room.votingReady || []) : undefined,
    resultsTimeLeft: room.phase === 'results' ? (room.resultsTimeLeft || 0) : undefined,
    resultsDuration: room.phase === 'results' ? RESULTS_SECONDS : undefined,
    resultsReadyIds: room.phase === 'results' ? Array.from(room.resultsReady || []) : undefined,
    playerVotes: room.phase === 'voting' ? (room.playerVotes || {}) : undefined,
    reports: serializeReports(room),
    reportThreshold: getReportThreshold(room),
    roundScores: room.phase === 'results' || room.phase === 'gameover' ? room.roundScores : undefined
  };
}

function broadcastRoom(room, type, extra = {}) {
  const payload = JSON.stringify({
    type,
    room: sanitizeRoomState(room),
    ...extra
  });
  for (const p of room.players) {
    if (!p.isBot && p.ws && p.ws.readyState === 1) {
      p.ws.send(payload);
    }
  }
}

function cryptoShuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickLetter(room) {
  const excluded = new Set(room.rules.excludedLetters || []);
  const used = new Set(room.usedLetters || []);
  const prevMatch = new Set(room.previousMatchLetters || []);

  // 1st priority: letters not used in THIS match AND not used in the PREVIOUS match
  let pool = ALL_LETTERS.filter((l) => !excluded.has(l) && !used.has(l) && !prevMatch.has(l));
  // 2nd priority: any letter not yet used in THIS match
  if (pool.length === 0) {
    pool = ALL_LETTERS.filter((l) => !excluded.has(l) && !used.has(l));
  }
  // 3rd priority: all non-excluded letters (if >20 rounds played)
  if (pool.length === 0) {
    pool = ALL_LETTERS.filter((l) => !excluded.has(l));
  }
  const finalPool = cryptoShuffle(pool.length > 0 ? pool : ALL_LETTERS);
  const letter = finalPool[0];
  room.usedLetters.push(letter);
  return letter;
}

module.exports = {
  normalizeText,
  startsWithLetter,
  generateRoomCode,
  defaultRules,
  getReportThreshold,
  serializeReports,
  sanitizeRoomState,
  broadcastRoom,
  cryptoShuffle,
  pickLetter
};
