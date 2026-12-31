// =========================================================
// STOPIX — UGC Moderation & Profanity Filter (server/moderation.js)
// Lightweight multilingual profanity/abuse filter for nicknames,
// room names, room chat, custom topics, and draw guesses.
// =========================================================

const BANNED_STEMS = [
  // Spanish
  'puta', 'puto', 'putas', 'putos', 'pendejo', 'pendeja', 'cabron', 'cabrona',
  'chinga', 'chingar', 'chingada', 'verga', 'vergas', 'mierda', 'culero', 'culera',
  'maricon', 'marica', 'gonorrea', 'malparido', 'malparida', 'hijueputa', 'hdp',
  'hp', 'carechimba', 'chimba', 'coño', 'joder', 'gilipollas', 'imbecil', 'estupido',
  'zorra', 'perra', 'bastardo', 'bastarda', 'boludo', 'pelotudo', 'conchetumare',
  'ctm', 'weon', 'huevon', 'pajero', 'mamaguevo', 'mmg', 'pirobo', 'sapo hp',
  // English
  'fuck', 'fucker', 'fucking', 'shit', 'bitch', 'asshole', 'bastard', 'cunt',
  'dick', 'pussy', 'slut', 'whore', 'faggot', 'nigger', 'nigga', 'retard', 'rape',
  // Portuguese
  'caralho', 'porra', 'buceta', 'viado', 'filhodaputa', 'arrombado', 'desgraca'
];

// Normalize accents & basic leetspeak for matching
function foldForFilter(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/\$/g, 's')
    .replace(/@/g, 'a');
}

const BANNED_REGEXES = BANNED_STEMS.map((word) => {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`, 'i');
});

function hasProfanity(text) {
  const folded = foldForFilter(text);
  if (!folded) return false;
  if (BANNED_REGEXES.some((rx) => rx.test(folded))) return true;
  const lettersOnly = String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z\s]/g, ' ');
  return BANNED_REGEXES.some((rx) => rx.test(lettersOnly));
}

function maskToken(token) {
  if (token.length <= 2) return '**';
  return token[0] + '*'.repeat(Math.min(token.length - 1, 6));
}

// Replaces offending tokens with masked stars while keeping readable text
function sanitizeUGCText(text, maxLen = 140) {
  const raw = String(text || '').trim().slice(0, maxLen);
  if (!raw) return '';
  if (!hasProfanity(raw)) return raw;

  const words = raw.split(/(\s+)/);
  return words
    .map((part) => {
      if (!part.trim()) return part;
      const cleanToken = part.replace(/^[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ]+|[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ]+$/g, '');
      if (cleanToken && hasProfanity(cleanToken)) {
        return part.replace(cleanToken, maskToken(cleanToken));
      }
      return part;
    })
    .join('');
}

function sanitizeNickname(name, fallback = 'Jugador') {
  const trimmed = String(name || '').trim().slice(0, 18);
  if (!trimmed) return fallback;
  if (hasProfanity(trimmed)) {
    return fallback;
  }
  return trimmed;
}

// =========================================================
// Smart Anti-Abuse Conduct & Report Evaluation (4 Layers)
// =========================================================
function ensureConduct(room, playerId) {
  room.conduct = room.conduct || {};
  if (!room.conduct[playerId]) {
    room.conduct[playerId] = {
      strikes: 0,
      invalidAnswers: 0,
      recentChats: []
    };
  }
  return room.conduct[playerId];
}

function recordBehaviorStrike(room, playerId, weight = 1) {
  if (!room || !playerId) return;
  const c = ensureConduct(room, playerId);
  c.strikes += weight;
}

function trackChatBehavior(room, playerId, rawText) {
  if (!room || !playerId || !rawText) return;
  const c = ensureConduct(room, playerId);
  const now = Date.now();
  if (hasProfanity(rawText)) {
    c.strikes += 2;
  }
  const norm = String(rawText).trim().toLowerCase();
  c.recentChats = c.recentChats.filter((item) => now - item.ts < 15000);
  const sameCount = c.recentChats.filter((item) => item.text === norm).length;
  const burstCount = c.recentChats.filter((item) => now - item.ts < 4000).length;
  c.recentChats.push({ text: norm, ts: now });
  if (sameCount >= 2 || burstCount >= 4) {
    c.strikes += 1;
  }
}

function isGibberishAnswer(str) {
  const clean = String(str || '').trim().toLowerCase().replace(/[^a-záéíóúñü]/g, '');
  if (!clean) return false;
  if (clean.length <= 1) return true;
  if (/^(.)\1{2,}$/.test(clean)) return true; // aaaa, xxxx
  if (/^(asdf|qwer|zxcv|hjkl|jkl|qwe|asd|zxc)/.test(clean)) return true;
  return false;
}

function checkSabotageStop(room, playerId, answersObj) {
  if (!room || !playerId || !answersObj) return;
  const cats = (room.rules && room.rules.categories) || [];
  if (cats.length < 3) return;
  const vals = cats.map((c) => String(answersObj[c] || '').trim());
  const filled = vals.filter(Boolean);
  const gibberishCount = filled.filter(isGibberishAnswer).length;
  if (filled.length < Math.ceil(cats.length * 0.4) || (filled.length > 0 && gibberishCount >= Math.ceil(filled.length * 0.5))) {
    recordBehaviorStrike(room, playerId, 2);
  }
}

function recordInvalidVoteAnswer(room, playerId) {
  if (!room || !playerId) return;
  const c = ensureConduct(room, playerId);
  c.invalidAnswers += 1;
  if (c.invalidAnswers >= 2) {
    c.strikes += 1;
    c.invalidAnswers = 0;
  }
}

function getSmartReportThreshold(room, target) {
  const connectedHumans = room.players.filter((p) => !p.isBot && p.connected).length;
  const activePlayers = room.players.filter((p) => p.connected);
  const maxScore = activePlayers.reduce((m, p) => Math.max(m, p.score || 0), 0);
  const isFirstPlace = maxScore > 0 && (target.score || 0) >= maxScore;

  // Bots: require 100% of connected humans (min 2) AND never kick if the bot is in 1st place (anti-cheat)
  if (target && target.isBot) {
    if (connectedHumans < 2 || isFirstPlace) return 99;
    return connectedHumans;
  }

  if (connectedHumans < 4) return 99;

  const otherHumans = Math.max(1, connectedHumans - 1);
  const strikes = (room.conduct && room.conduct[target.id] && room.conduct[target.id].strikes) || 0;

  // Determine rank position (1-indexed)
  const sortedScores = activePlayers.map((p) => p.score || 0).sort((a, b) => b - a);
  const rankIdx = sortedScores.indexOf(target.score || 0);
  const isTopRank = maxScore > 0 && (isFirstPlace || rankIdx <= 1);
  const isLowerHalf = activePlayers.length >= 2 && rankIdx >= Math.floor(activePlayers.length / 2);

  // Clean player in 1st place -> fully protected against cheat-kicking (warning only)
  if (isFirstPlace && strikes === 0) {
    return 99;
  }

  // Real saboteur in lower half of leaderboard -> fast removal (60%, min 2)
  if (strikes >= 1 && (isLowerHalf || maxScore === 0)) {
    return Math.max(2, Math.ceil(otherHumans * 0.6));
  }

  // Leader with severe chat/UGC offenses (strikes >= 2) -> removable with supermajority (75%, min 3) for Play Store UGC safety
  if (isTopRank && strikes >= 2) {
    return Math.max(3, Math.ceil(otherHumans * 0.75));
  }

  // Clean non-leader player -> high bar (80%, min 4) to stop 2-3 trolls ganging up
  return Math.max(4, Math.ceil(otherHumans * 0.8));
}

function checkReporterRateLimit(room, reporterId) {
  room.reporterStats = room.reporterStats || {};
  const stats = room.reporterStats[reporterId] || { count: 0, lastAt: 0 };
  if (stats.count >= 2) {
    return { ok: false, reason: 'limit' };
  }
  const elapsed = Date.now() - stats.lastAt;
  if (stats.lastAt > 0 && elapsed < 45000) {
    return { ok: false, reason: 'cooldown', waitSec: Math.ceil((45000 - elapsed) / 1000) };
  }
  return { ok: true };
}

function recordReporterUsed(room, reporterId) {
  room.reporterStats = room.reporterStats || {};
  const stats = room.reporterStats[reporterId] || { count: 0, lastAt: 0 };
  stats.count += 1;
  stats.lastAt = Date.now();
  room.reporterStats[reporterId] = stats;
}

module.exports = {
  hasProfanity,
  sanitizeUGCText,
  sanitizeNickname,
  recordBehaviorStrike,
  trackChatBehavior,
  checkSabotageStop,
  recordInvalidVoteAnswer,
  getSmartReportThreshold,
  checkReporterRateLimit,
  recordReporterUsed
};
