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

module.exports = {
  hasProfanity,
  sanitizeUGCText,
  sanitizeNickname
};
