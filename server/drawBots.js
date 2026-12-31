// =========================================================
// STOPIX — Draw & Guess Stealth Bots Engine (server/drawBots.js)
// 1) Bot Drawing: picks from learned human drawings or built-in vector library
//    and replays strokes with human-like pacing, pauses, and slight hand jitter.
// 2) Bot Guessing: waits for real human strokes, submits believable wrong guesses
//    from the same category first, and guesses naturally without spoiling empty canvases.
// =========================================================
const crypto = require('crypto');
const { BUILTIN_DRAWINGS } = require('../data/bot_drawings');
const { getLearnedDrawings } = require('../data/learned_drawings');
const { getPoolForCategory } = require('../data/bot_dictionary');
const { normalizeText } = require('./helpers');

function clearDrawBotTimers(room) {
  if (!room || !room.drawBotTimers) return;
  for (const t of room.drawBotTimers) {
    clearTimeout(t);
  }
  room.drawBotTimers = [];
}

function addBotTimer(room, fn, delayMs) {
  room.drawBotTimers = room.drawBotTimers || [];
  const id = setTimeout(() => {
    room.drawBotTimers = (room.drawBotTimers || []).filter((x) => x !== id);
    fn();
  }, delayMs);
  room.drawBotTimers.push(id);
  return id;
}

// Convert a drawing entry (either learned segments or built-in polylines) into flat stroke segments
function expandDrawingToSegments(entry) {
  const out = [];
  if (Array.isArray(entry.segments) && entry.segments.length > 0) {
    entry.segments.forEach((seg, idx) => {
      out.push({
        id: seg.id || `bot_${idx}`,
        color: seg.c || '#0F172A',
        size: seg.s || 6,
        erase: false,
        x0: seg.x0,
        y0: seg.y0,
        x1: seg.x1,
        y1: seg.y1,
        newStroke: idx > 0 && seg.id !== entry.segments[idx - 1].id
      });
    });
    return out;
  }

  if (Array.isArray(entry.strokes)) {
    entry.strokes.forEach((st, sIdx) => {
      const pts = st.pts || [];
      const sid = `bot_s${sIdx}`;
      for (let i = 0; i < pts.length - 1; i++) {
        out.push({
          id: sid,
          color: st.color || '#0F172A',
          size: st.size || 6,
          erase: false,
          x0: pts[i][0],
          y0: pts[i][1],
          x1: pts[i + 1][0],
          y1: pts[i + 1][1],
          newStroke: i === 0 && sIdx > 0
        });
      }
    });
  }
  return out;
}

// Pick a drawing for a bot's turn (prefers learned human drawings matching room categories/unused letters)
function pickBotDrawingForRoom(room) {
  const excluded = new Set(room.rules?.excludedLetters || []);
  const used = new Set(room.usedLetters || []);
  const allowedCats = new Set((room.rules?.categories || []).map((c) => c.toLowerCase()));

  const learned = getLearnedDrawings();
  const allCandidates = [
    ...learned.map((d) => ({ ...d, _learned: true })),
    ...BUILTIN_DRAWINGS.map((d) => ({ ...d, _learned: false }))
  ];

  // Filter by room's active categories & non-excluded letters first
  let pool = allCandidates.filter(
    (d) =>
      !excluded.has(d.letter) &&
      (!allowedCats.size || allowedCats.has(String(d.category || '').toLowerCase()))
  );
  if (!pool.length) {
    pool = allCandidates.filter((d) => !excluded.has(d.letter));
  }
  if (!pool.length) pool = allCandidates;

  // Prefer unused letters so the match feels fresh
  const unusedPool = pool.filter((d) => !used.has(d.letter));
  const finalPool = unusedPool.length ? unusedPool : pool;

  // Give learned human drawings a 65% preference when both exist
  const learnedInPool = finalPool.filter((d) => d._learned);
  if (learnedInPool.length && crypto.randomInt(0, 100) < 65) {
    return learnedInPool[crypto.randomInt(0, learnedInPool.length)];
  }
  return finalPool[crypto.randomInt(0, finalPool.length)];
}

// Start bot's drawing turn: wait 3.5-5.5s to "choose" word, then draw stroke by stroke
function scheduleBotDrawingTurn(room, botPlayer, drawingEntry, { selectDrawWord, handleDrawStroke }) {
  clearDrawBotTimers(room);
  if (!room || !botPlayer || !drawingEntry) return;

  // Wait for 3.4s letter roulette + 1.8-3.8s human-like word selection pause
  const pickDelayMs = 4800 + crypto.randomInt(600, 2600);
  addBotTimer(room, () => {
    if (room.phase !== 'draw_pick' || !room.drawState || room.drawState.drawerId !== botPlayer.id) {
      return;
    }
    const res = selectDrawWord(room, botPlayer.id, drawingEntry.word);
    if (!res || !res.ok) return;

    const segments = expandDrawingToSegments(drawingEntry);
    if (!segments.length) return;

    // Slight organic hand jitter so repeated drawings never look robotically identical
    const jitter = () => (crypto.randomInt(-3, 4) * 0.0012);
    const offsetX = crypto.randomInt(-2, 3) * 0.012;
    const offsetY = crypto.randomInt(-2, 3) * 0.012;

    let elapsed = 700 + crypto.randomInt(200, 600);
    // Spread total drawing across ~18–34 seconds so players have fun guessing progressively
    const targetDurationMs = Math.min(34000, Math.max(14000, (room.timeLeft || 60) * 520));
    const baseStepMs = Math.max(35, Math.min(130, Math.floor(targetDurationMs / Math.max(1, segments.length))));

    segments.forEach((seg) => {
      if (seg.newStroke) {
        elapsed += crypto.randomInt(240, 580);
      } else {
        elapsed += baseStepMs + crypto.randomInt(-15, 25);
      }
      addBotTimer(room, () => {
        if (room.phase !== 'drawing' || !room.drawState || room.drawState.drawerId !== botPlayer.id) {
          return;
        }
        handleDrawStroke(room, botPlayer.id, {
          id: seg.id,
          color: seg.color,
          size: seg.size,
          erase: false,
          x0: Math.max(0.02, Math.min(0.98, seg.x0 + offsetX + jitter())),
          y0: Math.max(0.02, Math.min(0.98, seg.y0 + offsetY + jitter())),
          x1: Math.max(0.02, Math.min(0.98, seg.x1 + offsetX + jitter())),
          y1: Math.max(0.02, Math.min(0.98, seg.y1 + offsetY + jitter()))
        });
      }, elapsed);
    });
  }, pickDelayMs);
}

// Schedule stealth bots to guess naturally when a human (or another bot) is drawing
function scheduleBotGuesses(room, { handleDrawGuess }) {
  if (!room || room.phase !== 'drawing' || !room.drawState) return;
  const ds = room.drawState;
  const drawerId = ds.drawerId;
  const secretWord = ds.secretWord || '';
  const normSecret = normalizeText(secretWord);
  const category = ds.category || '';
  const letter = room.currentLetter || '';
  const roundSec = room.timeLeft || 60;

  const bots = room.players.filter((p) => p.isBot && p.id !== drawerId);
  if (!bots.length || !secretWord) return;

  // Build believable wrong guesses from the same category (and same letter first)
  const sameLetterPool = (getPoolForCategory(letter, category) || []).filter(
    (w) => normalizeText(w) !== normSecret
  );
  const fallbackWrong = sameLetterPool.length
    ? sameLetterPool
    : ['perro', 'gato', 'casa', 'sol', 'flor', 'carro', 'mesa', 'pelota'];

  bots.forEach((bot, idx) => {
    // 1 to 2 believable wrong guesses before possibly getting it right
    const wrongCount = crypto.randomInt(1, 3);
    let cursorMs = 9000 + idx * 3200 + crypto.randomInt(0, 4500);

    for (let i = 0; i < wrongCount; i++) {
      const wrongWord = fallbackWrong[crypto.randomInt(0, fallbackWrong.length)];
      const casualGuess = crypto.randomInt(0, 100) < 70 ? wrongWord.toLowerCase() : wrongWord;
      const delay = cursorMs;
      cursorMs += 6500 + crypto.randomInt(1500, 6500);

      addBotTimer(room, () => {
        if (room.phase !== 'drawing' || !room.drawState) return;
        if (room.drawState.guessedIds.includes(bot.id)) return;
        // Only guess if the drawer has actually started drawing!
        if ((room.drawState.strokes || []).length < 8) return;
        handleDrawGuess(room, bot.id, casualGuess, null);
      }, delay);
    }

    // ~78% chance to guess correctly later in the round IF the drawer drew enough strokes
    const willGuess = crypto.randomInt(0, 100) < 78;
    if (willGuess) {
      const minCorrectMs = Math.min(roundSec * 1000 - 8000, Math.max(18000, cursorMs + 2500));
      const maxCorrectMs = Math.max(minCorrectMs + 3000, Math.min(roundSec * 1000 - 4000, 46000));
      const correctDelay = crypto.randomInt(minCorrectMs, maxCorrectMs + 1);
      const casualAnswer = crypto.randomInt(0, 100) < 75 ? secretWord.toLowerCase() : secretWord;

      addBotTimer(room, () => {
        if (room.phase !== 'drawing' || !room.drawState) return;
        if (room.drawState.guessedIds.includes(bot.id)) return;
        // Never magically guess an empty or nearly empty canvas!
        if ((room.drawState.strokes || []).length < 16) return;
        handleDrawGuess(room, bot.id, casualAnswer, null);
      }, correctDelay);
    }
  });
}

module.exports = {
  clearDrawBotTimers,
  pickBotDrawingForRoom,
  scheduleBotDrawingTurn,
  scheduleBotGuesses
};
