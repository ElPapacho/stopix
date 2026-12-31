// STOPIX Persistent Analytics & Telemetry Store (lightweight JSON DB, zero external deps)
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname);
const ANALYTICS_FILE = path.join(DATA_DIR, 'analytics.json');
const MAX_WORDS_TRACKED = 2000;

function createEmptyStore() {
  return {
    updatedAt: new Date().toISOString(),
    totals: {
      roomsCreated: 0,
      publicRoomsCreated: 0,
      privateRoomsCreated: 0,
      privateWithPin: 0,
      matchesStarted: 0,
      matchesCompleted: 0,
      roundsCompleted: 0,
      playersJoined: 0,
      wordsSubmitted: 0,
      stopsCalled: 0,
      emotesSent: 0
    },
    avatars: {},
    variants: {},
    categories: {},
    rules: {
      roundTime: {},
      totalRounds: {},
      scoringMode: {},
      validationMode: {},
      minToStop: {}
    },
    letters: {},
    words: {} // normalizedWord -> { sample, count, duplicates }
  };
}

let store = createEmptyStore();
let dirty = false;
let saveTimer = null;

function loadStore() {
  try {
    if (fs.existsSync(ANALYTICS_FILE)) {
      const raw = fs.readFileSync(ANALYTICS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      store = {
        ...createEmptyStore(),
        ...parsed,
        totals: { ...createEmptyStore().totals, ...(parsed.totals || {}) },
        rules: { ...createEmptyStore().rules, ...(parsed.rules || {}) }
      };
    }
  } catch {
    store = createEmptyStore();
  }
}

function flushNow() {
  if (!dirty) return;
  dirty = false;
  store.updatedAt = new Date().toISOString();
  try {
    // Prune word map if it grows above MAX_WORDS_TRACKED
    const keys = Object.keys(store.words);
    if (keys.length > MAX_WORDS_TRACKED) {
      keys
        .sort((a, b) => (store.words[b].count || 0) - (store.words[a].count || 0))
        .slice(MAX_WORDS_TRACKED)
        .forEach((k) => delete store.words[k]);
    }
    fs.writeFileSync(ANALYTICS_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // ignore disk errors
  }
}

function scheduleSave() {
  dirty = true;
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    flushNow();
  }, 8000);
}

function inc(obj, key, by = 1) {
  if (!key && key !== 0) return;
  const k = String(key);
  obj[k] = (obj[k] || 0) + by;
  scheduleSave();
}

function recordPlayerJoin(avatarId, variantId) {
  store.totals.playersJoined += 1;
  if (avatarId) inc(store.avatars, avatarId);
  if (variantId) inc(store.variants, variantId);
  scheduleSave();
}

function recordRoomCreated({ isPublic, hasPin, rules }) {
  store.totals.roomsCreated += 1;
  if (isPublic) store.totals.publicRoomsCreated += 1;
  else {
    store.totals.privateRoomsCreated += 1;
    if (hasPin) store.totals.privateWithPin += 1;
  }
  recordRulesConfig(rules);
  scheduleSave();
}

function recordRulesConfig(rules) {
  if (!rules) return;
  if (Array.isArray(rules.categories)) {
    rules.categories.forEach((c) => inc(store.categories, c));
  }
  inc(store.rules.roundTime, rules.roundTime ?? 60);
  inc(store.rules.totalRounds, rules.totalRounds ?? 5);
  inc(store.rules.scoringMode, rules.scoringMode || 'classic');
  inc(store.rules.validationMode, rules.validationMode || 'vote');
  inc(store.rules.minToStop, rules.minToStop ?? 'all');
}

function recordMatchStarted(rules) {
  store.totals.matchesStarted += 1;
  recordRulesConfig(rules);
  scheduleSave();
}

function recordMatchCompleted() {
  store.totals.matchesCompleted += 1;
  scheduleSave();
}

function recordStopCalled() {
  store.totals.stopsCalled += 1;
  scheduleSave();
}

function recordEmote() {
  store.totals.emotesSent += 1;
  scheduleSave();
}

function recordRoundCompleted(letter, roundScores, normalizeFn) {
  store.totals.roundsCompleted += 1;
  if (letter) inc(store.letters, letter);
  if (!roundScores) {
    scheduleSave();
    return;
  }

  for (const playerScore of Object.values(roundScores)) {
    const byCat = playerScore && playerScore.byCategory;
    if (!byCat) continue;
    for (const item of Object.values(byCat)) {
      if (!item || !item.word || item.status === 'empty') continue;
      const raw = String(item.word).trim();
      const norm = normalizeFn ? normalizeFn(raw) : raw.toUpperCase();
      if (!norm || norm.length < 2) continue;
      store.totals.wordsSubmitted += 1;
      if (!store.words[norm]) {
        store.words[norm] = { sample: raw, count: 0, duplicates: 0 };
      }
      store.words[norm].count += 1;
      if (item.status === 'duplicate') {
        store.words[norm].duplicates += 1;
      }
    }
  }
  scheduleSave();
}

function topEntries(obj, limit = 25) {
  return Object.entries(obj || {})
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

function getReport() {
  const wordArr = Object.entries(store.words || {}).map(([norm, v]) => ({
    word: v.sample || norm,
    count: v.count || 0,
    duplicates: v.duplicates || 0
  }));

  return {
    updatedAt: store.updatedAt,
    totals: store.totals,
    topAvatars: topEntries(store.avatars, 50),
    topVariants: topEntries(store.variants, 10),
    topCategories: topEntries(store.categories, 40),
    topLetters: topEntries(store.letters, 30),
    topWords: [...wordArr].sort((a, b) => b.count - a.count).slice(0, 40),
    topRepeatedWords: [...wordArr]
      .filter((w) => w.duplicates > 0)
      .sort((a, b) => b.duplicates - a.duplicates)
      .slice(0, 40),
    rules: {
      roundTime: topEntries(store.rules.roundTime, 10),
      totalRounds: topEntries(store.rules.totalRounds, 10),
      scoringMode: topEntries(store.rules.scoringMode, 10),
      validationMode: topEntries(store.rules.validationMode, 10),
      minToStop: topEntries(store.rules.minToStop, 10)
    }
  };
}

loadStore();
process.on('SIGINT', () => { flushNow(); process.exit(0); });
process.on('SIGTERM', () => { flushNow(); process.exit(0); });

module.exports = {
  recordPlayerJoin,
  recordRoomCreated,
  recordMatchStarted,
  recordMatchCompleted,
  recordRoundCompleted,
  recordStopCalled,
  recordEmote,
  getReport,
  flushNow
};
