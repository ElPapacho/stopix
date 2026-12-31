// =========================================================
// STOPIX — Core Shared State, DOM Helpers & Utilities
// =========================================================
export const PROFILE_KEY = 'stopix_profile_v1';
export const STATS_KEY = 'stopix_stats_v1';
export const SESSION_KEY = 'stopix_session_v1';
export const SESSION_TTL_MS = 30 * 60 * 1000;

export const VARIANT_UNLOCK_MATCHES = {
  base: 0,
  azul: 5,
  carmesi: 15,
  esmeralda: 30,
  dorado: 50,
  sombra: 100
};

export const RANK_TIERS = [
  { min: 100, label: '💎 Leyenda' },
  { min: 50, label: '👑 Maestro' },
  { min: 25, label: '⚔️ Veterano' },
  { min: 10, label: '🔥 Guerrero' },
  { min: 3, label: '⚡ Aprendiz' },
  { min: 0, label: '🌱 Novato' }
];

export const state = {
  suggestedCategories: [],
  defaultCategories: [],
  drawDefaultCategories: [],
  drawSuggestedCategories: [],
  avatars: [],
  avatarPacks: [],
  avatarVariants: [],
  allLetters: [],
  defaultExcludedLetters: [],
  selectedPack: 'ki',
  selectedAvatar: 'kairo',
  selectedVariant: 'base',
  playerName: 'Jugador 1',

  ws: null,
  playerId: null,
  room: null,
  answers: {},
  activeDrawer: 'info',
  lastRenderedRound: 0,
  lastRenderedLetter: '',

  // Runtime preferences
  currentTheme: 'dark',
  currentLang: 'es',
  soundEnabled: true,
  soundVolume: 80,
  lastNonZeroVolume: 80,

  // Local progression
  localStats: {
    matchesPlayed: 0,
    wins: 0,
    podiums: 0,
    avatarMatches: {}
  },
  lastUnlockedInfo: null,

  // Rooms browser cache
  selectedGameMode: 'classic', // 'classic' | 'draw'
  selectedRoomsFilter: 'public',
  cachedPublicRooms: [],
  cachedPrivateRooms: [],
  expandedRoomCode: null,
  roomsLoadedOnce: false,
  createAsPublic: true,

  // UGC Moderation (local muted players for current session)
  mutedPlayerIds: new Set(),

  // PIN & Reconnect flags
  pendingPinJoinCode: null,
  pinModalMode: 'create',
  userLeftExplicitly: false,
  deferredInstallPrompt: null
};

export const $ = (id) => document.getElementById(id);

export const views = {
  home: $('view-home'),
  rooms: $('view-rooms'),
  private: $('view-private'),
  lobby: $('view-lobby'),
  play: $('view-play'),
  draw: $('view-draw'),
  voting: $('view-voting'),
  results: $('view-results'),
  gameover: $('view-gameover')
};

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function normalizeText(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function startsWithLetter(word, letter) {
  const nw = normalizeText(word);
  const nl = normalizeText(letter);
  return nw.length >= 2 && nw.startsWith(nl);
}

export function isHost() {
  return Boolean(state.room && state.playerId === state.room.hostId);
}

export function createDefaultRules(gameMode = 'classic') {
  const isDraw = gameMode === 'draw';
  const defaultCats = isDraw
    ? (state.drawDefaultCategories.length
        ? [...state.drawDefaultCategories]
        : ['Animal', 'Personaje', 'Famoso', 'País', 'Objeto / Cosa', 'Deporte'])
    : (state.defaultCategories.length
        ? [...state.defaultCategories]
        : ['Nombre', 'Apellido', 'Animal', 'Ciudad o País', 'Color', 'Fruta o Verdura', 'Objeto / Cosa']);
  return {
    categories: defaultCats,
    minToStop: 'all',
    roundTime: isDraw ? 90 : 60,
    totalRounds: isDraw ? 'all1' : 5,
    showDrawCategory: false,
    scoringMode: 'classic',
    ptsUnique: 10,
    ptsDuplicate: 5,
    ptsStopBonus: 0,
    ptsEmpty: 0,
    validationMode: 'vote',
    excludedLetters: [...state.defaultExcludedLetters]
  };
}
