// =========================================================
// STOPIX — Smart Draw Word Rotation Engine (server/drawWordManager.js)
// Combines curated Draw bank + bot dictionary + anonymous community
// learned words, rotates active pools in 3-day cycles (never dumping
// all words at once), tracks per-room seen history, and supports rerolls.
// =========================================================
const crypto = require('crypto');
const { getPoolForCategory } = require('../data/bot_dictionary');
const { getExtraDrawWords } = require('../data/draw_words');
const { getLearnedDrawings } = require('../data/learned_drawings');
const { normalizeText, startsWithLetter, cryptoShuffle } = require('./helpers');
const { hasProfanity } = require('./moderation');

const ROTATION_CYCLE_MS = 3 * 24 * 60 * 60 * 1000; // 3-day seasonal rotation window
const MAX_REROLLS_PER_TURN = 2;

function getRotationCycleIndex() {
  return Math.floor(Date.now() / ROTATION_CYCLE_MS);
}

// Deterministic hash so every word belongs stably to a rotation slot
function stableHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Merge curated draw words + classic bot dictionary + anonymous guessed human words
function getMergedDrawablePool(letter, category) {
  const L = String(letter || '').toUpperCase();
  const cat = String(category || '').trim();
  const seen = new Set();
  const merged = [];

  const pushUnique = (raw) => {
    const clean = String(raw || '').trim();
    if (!clean || clean.length < 2 || clean.length > 28) return;
    if (!startsWithLetter(clean, L)) return;
    if (hasProfanity(clean)) return;
    const norm = normalizeText(clean);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    merged.push(clean);
  };

  getExtraDrawWords(L, cat).forEach(pushUnique);
  (getPoolForCategory(L, cat) || []).forEach(pushUnique);

  // Also mix in anonymous community-invented words that were successfully guessed!
  try {
    const learned = getLearnedDrawings();
    for (const item of learned) {
      if (
        item &&
        item.word &&
        String(item.letter || '').toUpperCase() === L &&
        normalizeText(item.category || '') === normalizeText(cat)
      ) {
        pushUnique(item.word);
      }
    }
  } catch {
    // ignore if learned store unavailable
  }

  return merged;
}

// Split merged pool into active seasonal rotation (~55%) + reserve (~45%)
// so players don't get every word dumped at once and see fresh words every 3 days!
function getRotatedBuckets(pool, letter, category) {
  if (pool.length <= 5) {
    return { active: pool, reserve: [] };
  }
  const cycle = getRotationCycleIndex();
  const active = [];
  const reserve = [];

  for (const word of pool) {
    const slot = stableHash(`${category}|${letter}|${normalizeText(word)}`) % 10;
    const shifted = (slot + cycle * 3) % 10;
    if (shifted < 6) {
      active.push(word);
    } else {
      reserve.push(word);
    }
  }

  if (active.length < 3) {
    return { active: pool, reserve: [] };
  }
  return { active, reserve };
}

function pickRotatedSuggestions(room, letter, category, count = 3) {
  const fullPool = getMergedDrawablePool(letter, category);
  if (fullPool.length === 0) return [];

  room.seenDrawWords = room.seenDrawWords || new Set();
  const isUnseen = (w) => !room.seenDrawWords.has(normalizeText(w));

  const { active, reserve } = getRotatedBuckets(fullPool, letter, category);

  let activeUnseen = cryptoShuffle(active.filter(isUnseen));
  let reserveUnseen = cryptoShuffle(reserve.filter(isUnseen));

  // If the room exhausted all words for this letter+category, reset just those words
  if (activeUnseen.length + reserveUnseen.length < Math.min(count, fullPool.length)) {
    for (const w of fullPool) {
      room.seenDrawWords.delete(normalizeText(w));
    }
    activeUnseen = cryptoShuffle([...active]);
    reserveUnseen = cryptoShuffle([...reserve]);
  }

  const picked = [];
  const take = (arr, n) => {
    while (picked.length < count && n > 0 && arr.length > 0) {
      picked.push(arr.shift());
      n -= 1;
    }
  };

  // Pick primarily from the current 3-day active rotation (2 active + 1 surprise reserve when available)
  if (reserveUnseen.length > 0 && activeUnseen.length >= 2) {
    take(activeUnseen, 2);
    take(reserveUnseen, 1);
  }
  take(activeUnseen, count - picked.length);
  take(reserveUnseen, count - picked.length);

  for (const w of picked) {
    room.seenDrawWords.add(normalizeText(w));
  }

  return picked;
}

function hasDrawableWords(letter, category) {
  return getMergedDrawablePool(letter, category).length > 0;
}

module.exports = {
  MAX_REROLLS_PER_TURN,
  getMergedDrawablePool,
  pickRotatedSuggestions,
  hasDrawableWords
};
