const crypto = require('crypto');
const { DEFAULT_CATEGORIES, AVATARS, AVATAR_VARIANTS } = require('../data/presets');
const { rooms, OFFICIAL_LOBBY_COUNTDOWN_SEC } = require('./state');
const { normalizeText, defaultRules, broadcastRoom } = require('./helpers');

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
    gameMode: 'classic',
    roomName: '🌟 Sala Variada Pop',
    categories: ['Nombre', 'Animal', 'Ciudad o País', 'Profesión', 'Marca', 'Videojuego', 'Personaje', 'Deporte']
  },
  {
    code: 'DRAW01',
    gameMode: 'draw',
    roomName: '🎨 Dibuja y Adivina #1',
    categories: ['Animal', 'Personaje', 'Famoso', 'País', 'Objeto / Cosa', 'Deporte']
  },
  {
    code: 'DRAW02',
    gameMode: 'draw',
    roomName: '🎨 Dibuja y Adivina #2',
    categories: ['Animal', 'Personaje', 'Famoso', 'País', 'Fruta o Verdura', 'Profesión', 'Película o Serie', 'Videojuego']
  }
];

let engineHooks = {
  startRound: null,
  clearVotingTimers: null
};

function bindEngineHooks(hooks) {
  engineHooks = { ...engineHooks, ...hooks };
}

function createStealthBot(existingPlayers = []) {
  const usedNames = new Set(existingPlayers.map((p) => normalizeText(p.name)));
  const availableNames = STEALTH_BOT_NAMES.filter((n) => !usedNames.has(normalizeText(n)));
  const namePool = availableNames.length ? availableNames : STEALTH_BOT_NAMES;
  const name = namePool[crypto.randomInt(0, namePool.length)];
  const av = AVATARS[crypto.randomInt(0, AVATARS.length)];
  const variant = AVATAR_VARIANTS[crypto.randomInt(0, AVATAR_VARIANTS.length)];
  const botRanks = [
    'Nv. 1 · 🌱 Novato',
    'Nv. 2 · 🌱 Novato',
    'Nv. 3 · ⚡ Aprendiz',
    'Nv. 5 · ⚡ Aprendiz',
    'Nv. 7 · 🔥 Guerrero',
    'Nv. 9 · 🔥 Guerrero'
  ];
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
  if (engineHooks.clearVotingTimers) engineHooks.clearVotingTimers(room);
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
  room.drawState = null;
  room.drawTurnCursor = 0;
  room.drawTurnBag = [];
  room.lastDrawerId = null;
  room.effectiveTotalRounds = null;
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
  const bots = room.players.filter((p) => p.isBot);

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
  if (room.lobbyCountdownInterval) return;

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
      if (engineHooks.startRound) engineHooks.startRound(room);
      return;
    }

    broadcastRoom(room, 'room_updated');
  }, 1000);
}

function initOfficialRooms() {
  OFFICIAL_ROOM_CONFIGS.forEach((cfg) => {
    if (rooms.has(cfg.code)) return;
    const rules = defaultRules(cfg.gameMode || 'classic');
    rules.categories = [...cfg.categories];
    const initialBot = createStealthBot([]);
    const room = {
      code: cfg.code,
      hostId: initialBot.id,
      gameMode: cfg.gameMode || 'classic',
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
      drawState: null,
      drawTurnCursor: 0,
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

module.exports = {
  bindEngineHooks,
  createStealthBot,
  getTargetOfficialBots,
  clearOfficialLobbyTimers,
  resetOfficialRoomToLobby,
  reconcileOfficialBotsBeforeStart,
  startOfficialLobbyCountdown,
  initOfficialRooms
};
