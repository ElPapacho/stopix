const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const {
  SUGGESTED_CATEGORIES,
  DEFAULT_CATEGORIES,
  AVATARS,
  AVATAR_PACKS,
  AVATAR_VARIANTS,
  ALL_LETTERS,
  DEFAULT_EXCLUDED_LETTERS,
  BOT_WORDS
} = require('./data/presets');
const analytics = require('./data/analytics');
const { getPoolForCategory } = require('./data/bot_dictionary');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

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

const rooms = new Map();

const VOTING_SECONDS_PER_CAT = 15;
const RESULTS_SECONDS = 12;
const OFFICIAL_LOBBY_COUNTDOWN_SEC = 30;

const STEALTH_BOT_NAMES = [
  'Sofi_G', 'Mateo98', 'CamilaV', 'el_tomas', 'Nico_07', 'Valen_R',
  'AndresK', 'Lau_23', 'SebasM', 'Dani_P', 'Kev_11', 'Majo_R',
  'Lucho_9', 'Fer_C', 'Alejo24', 'Pau_M', 'Javi_S', 'Cata_L',
  'Santi04', 'Isa_M', 'Tati_B', 'pipe_g', 'Gabo_X', 'Meli_V',
  'Rodri_7', 'Caro_N', 'Dieguito', 'Vicky_99', 'Beto_R', 'Luisa_F',
  'Cris_21', 'Nata_H'
];

const OFFICIAL_ROOM_CONFIGS = [
  {
    code: 'PUB01',
    roomName: '⚡ Sala Clásica #1',
    categories: [...DEFAULT_CATEGORIES]
  },
  {
    code: 'PUB02',
    roomName: '⚡ Sala Clásica #2',
    categories: [...DEFAULT_CATEGORIES]
  },
  {
    code: 'PUB03',
    roomName: '⚡ Sala Clásica #3',
    categories: [...DEFAULT_CATEGORIES]
  },
  {
    code: 'PUB04',
    roomName: '🎬 Clásica + TV y Música',
    categories: [...DEFAULT_CATEGORIES, 'Comida', 'Película o Serie', 'Cantante o Banda']
  },
  {
    code: 'PUB05',
    roomName: '🌟 Sala Variada Pop',
    categories: ['Nombre', 'Animal', 'Ciudad o País', 'Profesión', 'Marca', 'Videojuego', 'Personaje', 'Deporte']
  }
];

function createStealthBot(existingPlayers = []) {
  const usedNames = new Set(existingPlayers.map((p) => normalizeText(p.name)));
  const availableNames = STEALTH_BOT_NAMES.filter((n) => !usedNames.has(normalizeText(n)));
  const namePool = availableNames.length ? availableNames : STEALTH_BOT_NAMES;
  const name = namePool[crypto.randomInt(0, namePool.length)];
  const av = AVATARS[crypto.randomInt(0, AVATARS.length)];
  const variant = AVATAR_VARIANTS[crypto.randomInt(0, AVATAR_VARIANTS.length)];
  const botRanks = ['Nv. 1 · 🌱 Novato', 'Nv. 2 · 🌱 Novato', 'Nv. 3 · ⚡ Aprendiz', 'Nv. 5 · ⚡ Aprendiz', 'Nv. 7 · 🔥 Guerrero', 'Nv. 9 · 🔥 Guerrero'];
  return {
    id: 'b_' + Math.random().toString(36).slice(2, 9),
    name,
    avatarId: av.id,
    avatarVariant: variant.id,
    rank: botRanks[crypto.randomInt(0, botRanks.length)],
    isBot: true,
    score: 0,
    connected: true,
    ws: null
  };
}

// User's exact stealth bot scaling formula:
// 0 humans -> 1 bot | 1-2 humans -> 2 bots | 3-9 humans -> 1 bot | 10 humans -> 0 bots
function getTargetOfficialBots(humanCount) {
  if (humanCount === 0) return 1;
  if (humanCount === 1 || humanCount === 2) return 2;
  if (humanCount >= 3 && humanCount <= 9) return 1;
  return 0;
}

function clearOfficialLobbyTimers(room) {
  if (room.lobbyCountdownInterval) {
    clearInterval(room.lobbyCountdownInterval);
    room.lobbyCountdownInterval = null;
  }
  if (room.officialResetTimeout) {
    clearTimeout(room.officialResetTimeout);
    room.officialResetTimeout = null;
  }
}

function resetOfficialRoomToLobby(room) {
  if (!room || !room.isOfficial) return;
  if (room.timerInterval) {
    clearInterval(room.timerInterval);
    room.timerInterval = null;
  }
  if (room.startDelayTimeout) {
    clearTimeout(room.startDelayTimeout);
    room.startDelayTimeout = null;
  }
  clearVotingTimers(room);
  clearOfficialLobbyTimers(room);

  if (room.usedLetters && room.usedLetters.length > 0) {
    room.previousMatchLetters = [...room.usedLetters];
  }
  room.usedLetters = [];
  room.currentRound = 0;
  room.currentLetter = null;
  room.phase = 'lobby';
  room.stoppingRound = false;
  room.resolvingVoteStep = false;
  room.roundAnswers = {};
  room.roundScores = null;
  room.lobbyCountdown = null;
  room.extraBotJoinAt = null;

  // Keep connected humans; ensure exactly 1 initial stealth bot is present
  const connectedHumans = room.players.filter((p) => !p.isBot && p.connected);
  connectedHumans.forEach((p) => {
    p.score = 0;
    p.filledCount = 0;
  });
  const initialBot = createStealthBot(connectedHumans);
  room.players = [initialBot, ...connectedHumans];
  room.hostId = initialBot.id;

  if (connectedHumans.length > 0) {
    startOfficialLobbyCountdown(room);
  }
  broadcastRoom(room, 'room_updated');
}

function reconcileOfficialBotsBeforeStart(room) {
  if (!room || !room.isOfficial) return;
  const connectedHumans = room.players.filter((p) => !p.isBot && p.connected);
  const targetBots = getTargetOfficialBots(connectedHumans.length);
  let bots = room.players.filter((p) => p.isBot);

  if (bots.length < targetBots) {
    const needed = targetBots - bots.length;
    for (let i = 0; i < needed; i++) {
      if (room.players.length < 10) {
        room.players.push(createStealthBot(room.players));
      }
    }
  } else if (bots.length > targetBots) {
    // Remove extra non-initial bots quietly
    let toRemove = bots.length - targetBots;
    for (let i = room.players.length - 1; i >= 0 && toRemove > 0; i--) {
      if (room.players[i].isBot && room.players[i].id !== room.hostId) {
        room.players.splice(i, 1);
        toRemove--;
      }
    }
    // If 10 humans joined and targetBots === 0, remove the initial bot too
    for (let i = room.players.length - 1; i >= 0 && toRemove > 0; i--) {
      if (room.players[i].isBot) {
        room.players.splice(i, 1);
        toRemove--;
      }
    }
  }
}

function startOfficialLobbyCountdown(room) {
  if (!room || !room.isOfficial || room.phase !== 'lobby') return;
  if (room.lobbyCountdownInterval) return; // already counting down

  room.lobbyCountdown = OFFICIAL_LOBBY_COUNTDOWN_SEC;
  // Subtle extra bot joins randomly between 2 and 5 seconds before start!
  room.extraBotJoinAt = crypto.randomInt(2, 6);

  room.lobbyCountdownInterval = setInterval(() => {
    if (room.phase !== 'lobby') {
      clearOfficialLobbyTimers(room);
      return;
    }
    const connectedHumans = room.players.filter((p) => !p.isBot && p.connected);
    if (connectedHumans.length === 0) {
      resetOfficialRoomToLobby(room);
      return;
    }

    room.lobbyCountdown -= 1;

    // Subtle arrival of extra bot when 2–5 seconds remain
    if (room.extraBotJoinAt !== null && room.lobbyCountdown <= room.extraBotJoinAt && room.lobbyCountdown > 0) {
      const targetBots = getTargetOfficialBots(connectedHumans.length);
      const currentBots = room.players.filter((p) => p.isBot).length;
      if (currentBots < targetBots && room.players.length < 10) {
        room.players.push(createStealthBot(room.players));
        room.extraBotJoinAt = null;
      } else if (currentBots > targetBots) {
        reconcileOfficialBotsBeforeStart(room);
      }
    }

    if (room.lobbyCountdown <= 0) {
      clearOfficialLobbyTimers(room);
      room.lobbyCountdown = null;
      reconcileOfficialBotsBeforeStart(room);
      room.currentRound = 0;
      room.usedLetters = [];
      for (const p of room.players) p.score = 0;
      startRound(room);
      return;
    }

    broadcastRoom(room, 'room_updated');
  }, 1000);
}

function initOfficialRooms() {
  OFFICIAL_ROOM_CONFIGS.forEach((cfg) => {
    if (rooms.has(cfg.code)) return;
    const rules = defaultRules();
    rules.categories = [...cfg.categories];
    const initialBot = createStealthBot([]);
    const room = {
      code: cfg.code,
      hostId: initialBot.id,
      isPublic: true,
      isOfficial: true,
      pin: '',
      roomName: cfg.roomName,
      phase: 'lobby',
      rules,
      currentRound: 0,
      currentLetter: null,
      usedLetters: [],
      previousMatchLetters: [],
      timeLeft: rules.roundTime,
      stoppedBy: null,
      chat: [],
      players: [initialBot],
      roundAnswers: {},
      votes: {},
      playerVotes: {},
      votingIndex: 0,
      votingTimeLeft: 0,
      votingReady: new Set(),
      resultsTimeLeft: 0,
      resultsReady: new Set(),
      reports: {},
      roundScores: null,
      timerInterval: null,
      startDelayTimeout: null,
      votingInterval: null,
      votingAdvanceTimeout: null,
      resultsInterval: null,
      lobbyCountdown: null,
      lobbyCountdownInterval: null,
      extraBotJoinAt: null,
      officialResetTimeout: null,
      stoppingRound: false,
      resolvingVoteStep: false,
      cleanupTimeout: null
    };
    rooms.set(cfg.code, room);
  });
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

function generateBotAnswers(letter, categories) {
  // Human-like fill rate per bot per round (52%–72%), leaving some categories blank so bots don't always win
  const fillChance = 0.52 + (crypto.randomInt(0, 21) / 100);
  const answers = {};
  for (const cat of categories) {
    const pool = getPoolForCategory(letter, cat);
    if (pool.length > 0 && Math.random() < fillChance) {
      answers[cat] = pool[crypto.randomInt(0, pool.length)];
    } else {
      answers[cat] = '';
    }
  }
  return answers;
}

function computeScores(room) {
  const categories = room.rules.categories;
  const letter = room.currentLetter;
  const ptsUnique = Number.isFinite(Number(room.rules.ptsUnique)) ? Number(room.rules.ptsUnique) : 10;
  const ptsDuplicate = Number.isFinite(Number(room.rules.ptsDuplicate)) ? Number(room.rules.ptsDuplicate) : 5;
  const ptsStopBonus = Number.isFinite(Number(room.rules.ptsStopBonus)) ? Number(room.rules.ptsStopBonus) : 0;
  const ptsEmpty = Number.isFinite(Number(room.rules.ptsEmpty)) ? Number(room.rules.ptsEmpty) : 0;
  const roundScores = {};

  for (const p of room.players) {
    roundScores[p.id] = { total: 0, byCategory: {} };
  }

  for (const cat of categories) {
    const wordCounts = {};
    const validByPlayer = {};

    for (const p of room.players) {
      const raw = (room.roundAnswers[p.id] && room.roundAnswers[p.id][cat]) || '';
      const voteKey = `${p.id}::${cat}`;
      const isVoteValid =
        room.rules.validationMode === 'vote'
          ? room.votes[voteKey] !== false
          : true;

      const isValid = startsWithLetter(raw, letter) && isVoteValid;
      validByPlayer[p.id] = { raw: raw.trim(), isValid };

      if (isValid) {
        const norm = normalizeText(raw);
        wordCounts[norm] = (wordCounts[norm] || 0) + 1;
      }
    }

    for (const p of room.players) {
      const entry = validByPlayer[p.id];
      let pts = 0;
      let status = 'invalid';

      if (!entry.raw) {
        status = 'empty';
        pts = ptsEmpty;
      } else if (!entry.isValid) {
        status = 'invalid';
        pts = 0;
      } else {
        const norm = normalizeText(entry.raw);
        const count = wordCounts[norm] || 1;
        if (count > 1) {
          status = 'duplicate';
          pts = ptsDuplicate;
        } else {
          status = 'unique';
          pts = ptsUnique;
        }
      }

      roundScores[p.id].byCategory[cat] = { word: entry.raw, pts, status };
      roundScores[p.id].total += pts;
    }
  }

  if (ptsStopBonus !== 0 && room.stoppedBy && roundScores[room.stoppedBy]) {
    roundScores[room.stoppedBy].stopBonus = ptsStopBonus;
    roundScores[room.stoppedBy].total += ptsStopBonus;
  }

  for (const p of room.players) {
    p.score += roundScores[p.id].total;
  }

  room.roundScores = roundScores;
  analytics.recordRoundCompleted(room.currentLetter, roundScores, normalizeText);

  // Subtle natural bot emote reaction on round results (35% chance per bot)
  const botEmotes = ['🔥', '😂', '👏', '😱', '😤'];
  room.players.filter((p) => p.isBot).forEach((bot) => {
    if (crypto.randomInt(0, 100) < 35) {
      const delay = 1400 + crypto.randomInt(0, 2600);
      setTimeout(() => {
        if (room.phase !== 'results' && room.phase !== 'gameover') return;
        const emoji = botEmotes[crypto.randomInt(0, botEmotes.length)];
        broadcastRoom(room, 'player_emote', {
          playerId: bot.id,
          name: bot.name,
          avatarId: bot.avatarId,
          avatarVariant: bot.avatarVariant || 'base',
          emoji
        });
      }, delay);
    }
  });
}

function clearVotingTimers(room) {
  if (room.votingInterval) {
    clearInterval(room.votingInterval);
    room.votingInterval = null;
  }
  if (room.votingAdvanceTimeout) {
    clearTimeout(room.votingAdvanceTimeout);
    room.votingAdvanceTimeout = null;
  }
  if (room.resultsInterval) {
    clearInterval(room.resultsInterval);
    room.resultsInterval = null;
  }
}

function advanceFromResults(room) {
  if (room.phase !== 'results') return;
  clearVotingTimers(room);
  if (room.currentRound >= room.rules.totalRounds) {
    room.phase = 'gameover';
    analytics.recordMatchCompleted();
    broadcastRoom(room, 'game_over');
    if (room.isOfficial) {
      if (room.officialResetTimeout) clearTimeout(room.officialResetTimeout);
      room.officialResetTimeout = setTimeout(() => {
        resetOfficialRoomToLobby(room);
      }, 12000);
    }
  } else {
    startRound(room);
  }
}

function checkAllHumansReadyForNext(room) {
  if (room.phase !== 'results') return;
  const connectedHumans = room.players.filter((p) => !p.isBot && p.connected);
  if (connectedHumans.length === 0) return;
  const allReady = connectedHumans.every((p) => room.resultsReady && room.resultsReady.has(p.id));
  if (allReady) {
    clearVotingTimers(room);
    broadcastRoom(room, 'room_updated');
    room.votingAdvanceTimeout = setTimeout(() => {
      advanceFromResults(room);
    }, 350);
  }
}

function findNextVotableCategoryIndex(room, startIdx) {
  const cats = room.rules.categories || [];
  for (let i = startIdx; i < cats.length; i++) {
    const cat = cats[i];
    const hasAnyAnswer = room.players.some((p) => {
      const raw = (room.roundAnswers[p.id] && room.roundAnswers[p.id][cat]) || '';
      return raw.trim().length > 0;
    });
    if (hasAnyAnswer) return i;
    // Empty category: mark all false and skip automatically
    for (const p of room.players) {
      room.votes[`${p.id}::${cat}`] = false;
    }
  }
  return -1;
}

function finishVotingPhase(room) {
  clearVotingTimers(room);
  computeScores(room);
  room.phase = 'results';
  room.resultsTimeLeft = RESULTS_SECONDS;
  room.resultsReady = new Set();
  broadcastRoom(room, 'round_results');

  room.resultsInterval = setInterval(() => {
    if (room.phase !== 'results') {
      clearVotingTimers(room);
      return;
    }
    room.resultsTimeLeft -= 1;
    if (room.resultsTimeLeft <= 0) {
      room.resultsTimeLeft = 0;
      advanceFromResults(room);
    } else {
      broadcastRoom(room, 'results_tick');
    }
  }, 1000);
}

function resolveCurrentVotingCategory(room) {
  if (room.phase !== 'voting' || room.resolvingVoteStep) return;
  room.resolvingVoteStep = true;
  clearVotingTimers(room);

  const cat = room.rules.categories[room.votingIndex];
  const connectedHumans = room.players.filter((p) => !p.isBot && p.connected);

  if (cat) {
    for (const p of room.players) {
      const raw = (room.roundAnswers[p.id] && room.roundAnswers[p.id][cat]) || '';
      const key = `${p.id}::${cat}`;
      if (!raw.trim()) {
        room.votes[key] = false;
        continue;
      }
      const defaultValid = startsWithLetter(raw, room.currentLetter);
      let validVotes = 0;
      let invalidVotes = 0;
      for (const voter of connectedHumans) {
        const ballot = room.playerVotes && room.playerVotes[voter.id];
        const v = ballot && typeof ballot[key] === 'boolean' ? ballot[key] : defaultValid;
        if (v) validVotes++;
        else invalidVotes++;
      }
      room.votes[key] = validVotes >= invalidVotes;
    }
  }

  const nextIdx = findNextVotableCategoryIndex(room, (room.votingIndex || 0) + 1);
  const nextCategory = nextIdx !== -1 ? room.rules.categories[nextIdx] : null;

  broadcastRoom(room, 'voting_cat_done', {
    completedCategory: cat || '',
    nextCategory,
    isLast: nextIdx === -1
  });

  room.votingAdvanceTimeout = setTimeout(() => {
    room.resolvingVoteStep = false;
    if (room.phase !== 'voting') return;
    if (nextIdx === -1) {
      finishVotingPhase(room);
    } else {
      startVotingCategory(room, nextIdx, false);
    }
  }, 1000);
}

function startVotingCategory(room, catIdx, isFirst) {
  clearVotingTimers(room);
  room.resolvingVoteStep = false;
  room.votingIndex = catIdx;
  room.votingTimeLeft = VOTING_SECONDS_PER_CAT;
  room.votingReady = new Set();

  const cat = room.rules.categories[catIdx];
  room.playerVotes = room.playerVotes || {};
  for (const voter of room.players) {
    if (voter.isBot) continue;
    if (!room.playerVotes[voter.id]) room.playerVotes[voter.id] = {};
    for (const target of room.players) {
      const raw = (room.roundAnswers[target.id] && room.roundAnswers[target.id][cat]) || '';
      const key = `${target.id}::${cat}`;
      if (typeof room.playerVotes[voter.id][key] !== 'boolean') {
        room.playerVotes[voter.id][key] = startsWithLetter(raw, room.currentLetter);
      }
    }
  }

  broadcastRoom(room, isFirst ? 'voting_started' : 'voting_step');

  room.votingInterval = setInterval(() => {
    if (room.phase !== 'voting') {
      clearVotingTimers(room);
      return;
    }
    room.votingTimeLeft -= 1;
    if (room.votingTimeLeft <= 0) {
      room.votingTimeLeft = 0;
      resolveCurrentVotingCategory(room);
    } else {
      broadcastRoom(room, 'voting_tick');
    }
  }, 1000);
}

function checkAllHumansValidated(room) {
  if (room.phase !== 'voting' || room.resolvingVoteStep) return;
  const connectedHumans = room.players.filter((p) => !p.isBot && p.connected);
  if (connectedHumans.length === 0) return;
  const allReady = connectedHumans.every((p) => room.votingReady && room.votingReady.has(p.id));
  if (allReady) {
    resolveCurrentVotingCategory(room);
  }
}

function finalizeRound(room, stoppedById) {
  if (room.phase !== 'playing') return;
  room.stoppingRound = false;
  if (room.timerInterval) {
    clearInterval(room.timerInterval);
    room.timerInterval = null;
  }

  room.stoppedBy = stoppedById || null;

  // Fill bot answers
  for (const p of room.players) {
    if (p.isBot) {
      room.roundAnswers[p.id] = generateBotAnswers(
        room.currentLetter,
        room.rules.categories
      );
    } else if (!room.roundAnswers[p.id]) {
      room.roundAnswers[p.id] = {};
    }
  }

  if (room.rules.validationMode === 'vote') {
    room.phase = 'voting';
    room.votes = {};
    room.playerVotes = {};
    for (const p of room.players) {
      for (const cat of room.rules.categories) {
        const raw = (room.roundAnswers[p.id] && room.roundAnswers[p.id][cat]) || '';
        room.votes[`${p.id}::${cat}`] = startsWithLetter(raw, room.currentLetter);
      }
    }
    const firstIdx = findNextVotableCategoryIndex(room, 0);
    if (firstIdx === -1) {
      finishVotingPhase(room);
    } else {
      startVotingCategory(room, firstIdx, true);
    }
  } else {
    finishVotingPhase(room);
  }
}

function startRound(room) {
  if (room.timerInterval) {
    clearInterval(room.timerInterval);
    room.timerInterval = null;
  }
  clearVotingTimers(room);
  room.stoppingRound = false;
  room.resolvingVoteStep = false;
  room.currentRound += 1;
  if (room.currentRound === 1) {
    analytics.recordMatchStarted(room.rules);
  }
  room.currentLetter = pickLetter(room);
  room.phase = 'playing';
  room.stoppedBy = null;
  room.roundAnswers = {};
  room.votes = {};
  room.playerVotes = {};
  room.votingReady = new Set();
  room.roundScores = null;
  room.timeLeft = room.rules.roundTime || 0;

  for (const p of room.players) {
    p.filledCount = 0;
  }

  broadcastRoom(room, 'round_started');

  if (room.rules.roundTime > 0) {
    if (room.startDelayTimeout) clearTimeout(room.startDelayTimeout);
    room.startDelayTimeout = setTimeout(() => {
      if (room.phase !== 'playing' || room.stoppingRound) return;
      room.timerInterval = setInterval(() => {
        if (room.phase !== 'playing' || room.stoppingRound) {
          clearInterval(room.timerInterval);
          room.timerInterval = null;
          return;
        }
        room.timeLeft -= 1;
        if (room.timeLeft <= 0) {
          room.timeLeft = 0;
          room.stoppingRound = true;
          clearInterval(room.timerInterval);
          room.timerInterval = null;
          broadcastRoom(room, 'round_time_up');
          room.votingAdvanceTimeout = setTimeout(() => {
            finalizeRound(room, null);
          }, 2000);
        } else {
          broadcastRoom(room, 'timer_tick');
        }
      }, 1000);
    }, 3800);
  }
}

// HTTP Server
const server = http.createServer((req, res) => {
  const urlPath = req.url.split('?')[0];

  if (urlPath === '/api/presets') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        suggestedCategories: SUGGESTED_CATEGORIES,
        defaultCategories: DEFAULT_CATEGORIES,
        avatars: AVATARS,
        avatarPacks: AVATAR_PACKS,
        avatarVariants: AVATAR_VARIANTS,
        allLetters: ALL_LETTERS,
        defaultExcludedLetters: DEFAULT_EXCLUDED_LETTERS,
        botWords: BOT_WORDS
      })
    );
    return;
  }

  if (urlPath === '/api/rooms') {
    const publicRooms = [];
    const privateRooms = [];
    for (const room of rooms.values()) {
      const maxPlayers = room.isPublic ? 10 : 20;
      const activePlayers = room.players.filter((p) => p.isBot || p.connected).length;
      if (activePlayers === 0 && !room.isOfficial) continue;
      const summary = {
        code: room.code,
        name: room.roomName || `Sala de ${room.players[0]?.name || 'Jugador'}`,
        isPublic: !!room.isPublic,
        isOfficial: !!room.isOfficial,
        hasPin: !!room.pin,
        phase: room.phase,
        currentRound: room.currentRound || 0,
        totalRounds: room.rules.totalRounds,
        lobbyCountdown: room.phase === 'lobby' ? (room.lobbyCountdown ?? null) : null,
        playerCount: activePlayers,
        maxPlayers,
        categoriesCount: room.rules.categories.length,
        categories: room.rules.categories,
        categoriesPreview: room.rules.categories.slice(0, 4),
        roundTime: room.rules.roundTime,
        scoringMode: room.rules.scoringMode,
        validationMode: room.rules.validationMode,
        minToStop: room.rules.minToStop
      };
      if (room.isPublic) {
        publicRooms.push(summary);
      } else {
        privateRooms.push(summary);
      }
    }
    // Sort official rooms first (by code PUB01..PUB05), then user-created rooms
    publicRooms.sort((a, b) => {
      if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
      return a.code.localeCompare(b.code);
    });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ rooms: publicRooms, publicRooms, privateRooms }));
    return;
  }

  if (urlPath === '/api/analytics') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate'
    });
    res.end(JSON.stringify(analytics.getReport()));
    return;
  }

  if (urlPath === '/stats') {
    const statsPath = path.join(PUBLIC_DIR, 'stats.html');
    fs.readFile(statsPath, (err, content) => {
      if (err) {
        res.writeHead(500);
        res.end('Stats unavailable');
        return;
      }
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, must-revalidate'
      });
      res.end(content);
    });
    return;
  }

  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  let filePath = path.join(PUBLIC_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (err2, indexContent) => {
          if (err2) {
            res.writeHead(500);
            res.end('Server Error');
          } else {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(indexContent);
          }
        });
      } else {
        res.writeHead(500);
        res.end('Server Error');
      }
      return;
    }

    const ext = path.extname(filePath);
    const headers = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
    };
    if (ext === '.html' || ext === '.css' || ext === '.js' || ext === '.json') {
      headers['Cache-Control'] = 'no-cache, no-store, must-revalidate';
    } else if (ext === '.png' || ext === '.svg' || ext === '.ico') {
      headers['Cache-Control'] = 'public, max-age=604800, immutable';
    }
    res.writeHead(200, headers);
    res.end(content);
  });
});

// WebSocket Server
const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  let currentRoom = null;
  let currentPlayerId = null;

  ws.on('message', (rawMsg) => {
    let msg;
    try {
      msg = JSON.parse(rawMsg.toString());
    } catch {
      return;
    }

    const { type } = msg;

    if (type === 'create_room') {
      let code = generateRoomCode();
      while (rooms.has(code)) code = generateRoomCode();

      const playerId = 'p_' + Math.random().toString(36).slice(2, 9);
      const playerName = (msg.name || 'Jugador 1').slice(0, 18);
      const isPublic = msg.isPublic !== false;
      const cleanPin = !isPublic && typeof msg.pin === 'string' && /^\d{4}$/.test(msg.pin.trim())
        ? msg.pin.trim()
        : '';
      const room = {
        code,
        hostId: playerId,
        isPublic,
        pin: cleanPin,
        roomName: (msg.roomName || `Sala de ${playerName}`).slice(0, 32),
        phase: 'lobby',
        rules: msg.rules ? { ...defaultRules(), ...msg.rules } : defaultRules(),
        currentRound: 0,
        currentLetter: '',
        usedLetters: [],
        timeLeft: 0,
        stoppedBy: null,
        chat: [],
        players: [
          {
            id: playerId,
            name: playerName,
            avatarId: msg.avatarId || 'kairo',
            avatarVariant: msg.avatarVariant || 'base',
            rank: typeof msg.rank === 'string' ? msg.rank.slice(0, 24) : '',
            isBot: false,
            score: 0,
            connected: true,
            ws
          }
        ],
        roundAnswers: {},
        votes: {},
        roundScores: null,
        timerInterval: null
      };

      rooms.set(code, room);
      analytics.recordRoomCreated({ isPublic, hasPin: !!cleanPin, rules: room.rules });
      analytics.recordPlayerJoin(msg.avatarId || 'kairo', msg.avatarVariant || 'base');
      currentRoom = room;
      currentPlayerId = playerId;
      ws.send(
        JSON.stringify({
          type: 'room_joined',
          playerId,
          room: sanitizeRoomState(room)
        })
      );
      return;
    }

    if (type === 'join_room') {
      const code = (msg.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        ws.send(
          JSON.stringify({
            type: 'error_msg',
            message: `No existe ninguna sala con el código ${code}.`
          })
        );
        return;
      }

      if (room.cleanupTimeout) {
        clearTimeout(room.cleanupTimeout);
        room.cleanupTimeout = null;
      }

      // Check if this is a returning player reconnecting (by playerId or matching disconnected name)
      const normReqName = normalizeText(msg.name || '');
      const returningPlayer =
        (msg.playerId && room.players.find((p) => !p.isBot && p.id === msg.playerId)) ||
        (normReqName && room.players.find((p) => !p.isBot && !p.connected && normalizeText(p.name) === normReqName));

      if (returningPlayer) {
        returningPlayer.connected = true;
        returningPlayer.ws = ws;
        currentRoom = room;
        currentPlayerId = returningPlayer.id;
        ws.send(
          JSON.stringify({
            type: 'room_joined',
            playerId: returningPlayer.id,
            reconnected: true,
            myAnswers: (room.roundAnswers && room.roundAnswers[returningPlayer.id]) || {},
            room: sanitizeRoomState(room)
          })
        );
        broadcastRoom(room, 'room_updated');
        return;
      }

      if (room.phase !== 'lobby') {
        ws.send(
          JSON.stringify({
            type: 'error_msg',
            message: 'La partida ya comenzó. Si estabas jugando, usa el mismo nombre o código para reconectarte.'
          })
        );
        return;
      }

      const maxPlayers = room.isPublic ? 10 : 20;
      if (room.players.length >= maxPlayers) {
        if (room.isOfficial) {
          const botIdx = room.players.findIndex((p) => p.isBot);
          if (botIdx !== -1) {
            room.players.splice(botIdx, 1);
          }
        }
        if (room.players.length >= maxPlayers) {
          ws.send(
            JSON.stringify({
              type: 'error_msg',
              message: `La sala está llena (máximo ${maxPlayers} jugadores).`
            })
          );
          return;
        }
      }

      if (!room.isPublic && room.pin) {
        const providedPin = typeof msg.pin === 'string' ? msg.pin.trim() : '';
        if (providedPin !== room.pin) {
          ws.send(
            JSON.stringify({
              type: 'pin_required',
              code: room.code,
              wrongPin: providedPin.length > 0
            })
          );
          return;
        }
      }

      const playerId = 'p_' + Math.random().toString(36).slice(2, 9);
      const joinedAvatar = msg.avatarId || AVATARS[room.players.length % AVATARS.length].id;
      const joinedVariant = msg.avatarVariant || 'base';
      room.players.push({
        id: playerId,
        name: (msg.name || `Jugador ${room.players.length + 1}`).slice(0, 18),
        avatarId: joinedAvatar,
        avatarVariant: joinedVariant,
        rank: typeof msg.rank === 'string' ? msg.rank.slice(0, 24) : '',
        isBot: false,
        score: 0,
        connected: true,
        ws
      });
      analytics.recordPlayerJoin(joinedAvatar, joinedVariant);

      if (room.isOfficial && room.phase === 'lobby') {
        startOfficialLobbyCountdown(room);
      }

      currentRoom = room;
      currentPlayerId = playerId;
      ws.send(
        JSON.stringify({
          type: 'room_joined',
          playerId,
          room: sanitizeRoomState(room)
        })
      );
      broadcastRoom(room, 'room_updated');
      return;
    }

    if (type === 'rejoin_room') {
      const code = (msg.code || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        ws.send(JSON.stringify({ type: 'error_msg', message: 'La sala ya expiró.' }));
        return;
      }
      const normReqName = normalizeText(msg.name || '');
      const existing =
        room.players.find((p) => !p.isBot && p.id === msg.playerId) ||
        (normReqName && room.players.find((p) => !p.isBot && !p.connected && normalizeText(p.name) === normReqName));
      if (!existing) {
        ws.send(JSON.stringify({ type: 'error_msg', message: 'No se pudo reconectar a la sala.' }));
        return;
      }
      if (room.cleanupTimeout) {
        clearTimeout(room.cleanupTimeout);
        room.cleanupTimeout = null;
      }
      existing.connected = true;
      existing.ws = ws;
      currentRoom = room;
      currentPlayerId = existing.id;
      ws.send(
        JSON.stringify({
          type: 'room_joined',
          playerId: existing.id,
          reconnected: true,
          myAnswers: (room.roundAnswers && room.roundAnswers[existing.id]) || {},
          room: sanitizeRoomState(room)
        })
      );
      broadcastRoom(room, 'room_updated');
      return;
    }

    if (!currentRoom || !currentPlayerId) return;
    const room = currentRoom;

    if (type === 'update_rules' && currentPlayerId === room.hostId && room.phase === 'lobby') {
      const nextRules = { ...room.rules, ...msg.rules };
      if (Array.isArray(nextRules.categories)) {
        nextRules.categories = nextRules.categories
          .map((c) => String(c).trim())
          .filter(Boolean)
          .slice(0, 15);
      }
      room.rules = nextRules;
      broadcastRoom(room, 'room_updated');
      return;
    }

    if (type === 'update_room_meta' && currentPlayerId === room.hostId && room.phase === 'lobby') {
      if (typeof msg.isPublic === 'boolean') {
        room.isPublic = msg.isPublic;
        if (room.isPublic) room.pin = '';
      }
      if (typeof msg.pin === 'string' && !room.isPublic) {
        const trimmed = msg.pin.trim();
        if (trimmed === '') {
          room.pin = '';
        } else if (/^\d{4}$/.test(trimmed)) {
          room.pin = trimmed;
        }
      }
      if (typeof msg.roomName === 'string' && msg.roomName.trim()) {
        room.roomName = msg.roomName.trim().slice(0, 32);
      }
      broadcastRoom(room, 'room_updated');
      return;
    }

    if (type === 'chat_message') {
      const text = String(msg.text || '').trim().slice(0, 140);
      if (!text) return;
      const sender = room.players.find((p) => p.id === currentPlayerId);
      if (!sender) return;
      room.chat = room.chat || [];
      room.chat.push({
        id: 'm_' + Date.now() + Math.random().toString(36).slice(2, 5),
        playerId: sender.id,
        name: sender.name,
        avatarId: sender.avatarId,
        text,
        ts: Date.now()
      });
      if (room.chat.length > 50) room.chat = room.chat.slice(-50);
      broadcastRoom(room, 'chat_updated');
      return;
    }

    if (type === 'add_bot' && currentPlayerId === room.hostId && room.phase === 'lobby') {
      if (room.players.length >= 10) return;
      const botIndex = room.players.filter((p) => p.isBot).length + 1;
      const botAvatar = AVATARS[(room.players.length + 2) % AVATARS.length];
      room.players.push({
        id: 'bot_' + Math.random().toString(36).slice(2, 8),
        name: `Bot ${botAvatar.name} #${botIndex}`,
        avatarId: botAvatar.id,
        isBot: true,
        score: 0,
        connected: true
      });
      broadcastRoom(room, 'room_updated');
      return;
    }

    if (type === 'remove_player' && currentPlayerId === room.hostId && room.phase === 'lobby') {
      room.players = room.players.filter((p) => p.id !== msg.targetId || p.id === room.hostId);
      broadcastRoom(room, 'room_updated');
      return;
    }

    if (type === 'start_game' && currentPlayerId === room.hostId && room.phase === 'lobby') {
      if (!room.rules.categories || room.rules.categories.length < 1) {
        ws.send(
          JSON.stringify({
            type: 'error_msg',
            message: 'Agrega al menos 1 categoría para empezar.'
          })
        );
        return;
      }
      room.currentRound = 0;
      room.usedLetters = [];
      for (const p of room.players) p.score = 0;
      startRound(room);
      return;
    }

    if (type === 'update_answers' && room.phase === 'playing') {
      room.roundAnswers[currentPlayerId] = msg.answers || {};
      const player = room.players.find((p) => p.id === currentPlayerId);
      if (player) {
        const filled = Object.values(room.roundAnswers[currentPlayerId]).filter(
          (v) => typeof v === 'string' && v.trim().length > 0
        ).length;
        player.filledCount = filled;
      }
      broadcastRoom(room, 'room_updated');
      return;
    }

    if (type === 'emote') {
      const allowed = new Set(['🔥', '😂', '😱', '👏', '😤', '🏆']);
      const emoji = typeof msg.emoji === 'string' ? msg.emoji.trim() : '';
      if (!allowed.has(emoji)) return;
      const p = room.players.find((x) => x.id === currentPlayerId);
      if (!p) return;
      const now = Date.now();
      if (p.lastEmoteAt && now - p.lastEmoteAt < 700) return;
      p.lastEmoteAt = now;
      analytics.recordEmote();
      broadcastRoom(room, 'player_emote', {
        playerId: p.id,
        name: p.name,
        avatarId: p.avatarId,
        avatarVariant: p.avatarVariant || 'base',
        emoji
      });
      return;
    }

    if (type === 'trigger_stop' && room.phase === 'playing') {
      if (room.stoppingRound) return;
      analytics.recordStopCalled();
      room.roundAnswers[currentPlayerId] = msg.answers || {};
      const totalCats = room.rules.categories.length;
      const filled = Object.values(room.roundAnswers[currentPlayerId]).filter(
        (v) => typeof v === 'string' && v.trim().length > 0
      ).length;

      let required = 0;
      if (room.rules.minToStop === 'half') required = Math.ceil(totalCats / 2);
      else if (room.rules.minToStop === 'all') required = totalCats;
      else required = parseInt(room.rules.minToStop, 10) || 0;

      if (filled < required) {
        ws.send(
          JSON.stringify({
            type: 'error_msg',
            message: `Necesitas al menos ${required} respuestas para presionar STOP.`
          })
        );
        return;
      }

      room.stoppingRound = true;
      if (room.timerInterval) {
        clearInterval(room.timerInterval);
        room.timerInterval = null;
      }
      const stopper = room.players.find((p) => p.id === currentPlayerId);
      // Broadcast stop notice with player info so everyone sees the animated STOP banner & flushes inputs
      broadcastRoom(room, 'stop_called', {
        stoppedBy: currentPlayerId,
        stoppedByName: stopper ? stopper.name : 'Alguien',
        avatarId: stopper ? stopper.avatarId : 'kairo',
        avatarVariant: stopper ? stopper.avatarVariant : 'base'
      });
      room.votingAdvanceTimeout = setTimeout(() => {
        finalizeRound(room, currentPlayerId);
      }, 2200);
      return;
    }

    if (type === 'toggle_vote' && room.phase === 'voting') {
      if (room.votingReady && room.votingReady.has(currentPlayerId)) return;
      const currentCat = room.rules.categories[room.votingIndex];
      if (!currentCat || msg.category !== currentCat) return;
      const targetIds = Array.isArray(msg.targetIds) && msg.targetIds.length
        ? msg.targetIds
        : msg.targetId
          ? [msg.targetId]
          : [];
      if (!targetIds.length) return;

      room.playerVotes = room.playerVotes || {};
      if (!room.playerVotes[currentPlayerId]) room.playerVotes[currentPlayerId] = {};

      const firstKey = `${targetIds[0]}::${currentCat}`;
      const firstRaw = (room.roundAnswers[targetIds[0]] && room.roundAnswers[targetIds[0]][currentCat]) || '';
      const prev =
        typeof room.playerVotes[currentPlayerId][firstKey] === 'boolean'
          ? room.playerVotes[currentPlayerId][firstKey]
          : startsWithLetter(firstRaw, room.currentLetter);
      const nextVal = !prev;

      for (const tid of targetIds) {
        room.playerVotes[currentPlayerId][`${tid}::${currentCat}`] = nextVal;
      }
      broadcastRoom(room, 'room_updated');
      return;
    }

    if (type === 'confirm_category_vote' && room.phase === 'voting') {
      room.votingReady = room.votingReady || new Set();
      room.votingReady.add(currentPlayerId);
      broadcastRoom(room, 'room_updated');
      checkAllHumansValidated(room);
      return;
    }

    if (type === 'report_player') {
      const connectedHumans = room.players.filter((p) => !p.isBot && p.connected).length;
      if (connectedHumans < 4) return;
      const rawTargets = Array.isArray(msg.targetIds) && msg.targetIds.length
        ? msg.targetIds
        : msg.targetId
          ? [msg.targetId]
          : [];
      const validTargets = rawTargets.filter((tid) => tid && tid !== currentPlayerId);
      if (!validTargets.length) return;

      room.reports = room.reports || {};
      const threshold = getReportThreshold(room);

      for (const tid of validTargets) {
        const target = room.players.find((p) => p.id === tid);
        if (!target) continue;
        if (!room.reports[target.id]) room.reports[target.id] = new Set();
        room.reports[target.id].add(currentPlayerId);

        if (room.reports[target.id].size >= threshold) {
          const kickedName = target.name;
          if (!target.isBot && target.ws && target.ws.readyState === 1) {
            target.ws.send(
              JSON.stringify({
                type: 'kicked',
                message: 'Fuiste expulsado de la sala por reportes de los jugadores.'
              })
            );
            target.ws.close();
          }
          room.players = room.players.filter((p) => p.id !== target.id);
          delete room.reports[target.id];
          if (room.votingReady) room.votingReady.delete(target.id);
          if (room.hostId === target.id) {
            const nextHost = room.players.find((p) => !p.isBot && p.connected);
            if (nextHost) room.hostId = nextHost.id;
          }
          broadcastRoom(room, 'player_kicked', { kickedName, targetId: target.id });
          if (room.phase === 'voting') {
            checkAllHumansValidated(room);
          }
        } else {
          broadcastRoom(room, 'player_reported', {
            targetId: target.id,
            count: room.reports[target.id].size,
            threshold
          });
        }
      }
      return;
    }

    if (type === 'finish_voting' && currentPlayerId === room.hostId && room.phase === 'voting') {
      resolveCurrentVotingCategory(room);
      return;
    }

    if (type === 'ready_next_round' && room.phase === 'results') {
      room.resultsReady = room.resultsReady || new Set();
      room.resultsReady.add(currentPlayerId);
      broadcastRoom(room, 'room_updated');
      checkAllHumansReadyForNext(room);
      return;
    }

    if (type === 'next_round' && currentPlayerId === room.hostId && room.phase === 'results') {
      advanceFromResults(room);
      return;
    }

    if (type === 'play_again' && currentPlayerId === room.hostId) {
      clearVotingTimers(room);
      room.phase = 'lobby';
      room.currentRound = 0;
      if (room.usedLetters && room.usedLetters.length > 0) {
        room.previousMatchLetters = [...room.usedLetters];
      }
      room.usedLetters = [];
      for (const p of room.players) p.score = 0;
      broadcastRoom(room, 'room_updated');
    }
  });

  ws.on('close', () => {
    if (!currentRoom || !currentPlayerId) return;
    const room = currentRoom;
    const player = room.players.find((p) => p.id === currentPlayerId);
    if (player) {
      player.connected = false;
      player.ws = null;
    }
    const humansLeft = room.players.filter((p) => !p.isBot && p.connected);
    if (humansLeft.length === 0) {
      if (room.isOfficial) {
        // Reset official server room cleanly back to 1 initial bot after 10s if no human reconnects
        if (!room.cleanupTimeout) {
          room.cleanupTimeout = setTimeout(() => {
            room.cleanupTimeout = null;
            const stillEmpty = room.players.every((p) => p.isBot || !p.connected);
            if (stillEmpty) {
              resetOfficialRoomToLobby(room);
            }
          }, 10000);
        }
        return;
      }
      // Keep user room alive for 5 min so mobile users switching to WhatsApp/tabs don't lose their room
      if (!room.cleanupTimeout) {
        room.cleanupTimeout = setTimeout(() => {
          const stillEmpty = room.players.every((p) => p.isBot || !p.connected);
          if (stillEmpty) {
            if (room.timerInterval) clearInterval(room.timerInterval);
            clearVotingTimers(room);
            rooms.delete(room.code);
          }
        }, 300000);
      }
      return;
    }
    if (!room.isOfficial && room.hostId === currentPlayerId) {
      room.hostId = humansLeft[0].id;
    }
    broadcastRoom(room, 'room_updated');
    if (room.phase === 'voting') {
      checkAllHumansValidated(room);
    } else if (room.phase === 'results') {
      checkAllHumansReadyForNext(room);
    }
  });
});

// Keep WebSocket connections alive through Fly.io / mobile proxies
setInterval(() => {
  wss.clients.forEach((client) => {
    if (client.readyState === 1) {
      client.ping();
    }
  });
}, 25000);

// Create the 5 always-ready official public server rooms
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
