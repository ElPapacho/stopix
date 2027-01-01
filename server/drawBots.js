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

// Start bot's drawing turn: human-like word selection, slow organic stroke playback,
// natural thinking pauses, and realistic 1-2 mistake -> undo -> redraw moments
function scheduleBotDrawingTurn(room, botPlayer, drawingEntry, { selectDrawWord, handleDrawStroke, handleDrawUndo }) {
  clearDrawBotTimers(room);
  if (!room || !botPlayer || !drawingEntry) return;

  // Wait for 3s match intro (Round 1) + 3.4s letter roulette + 2.4-5.2s human-like word selection pause
  const introExtraMs = room.currentRound === 1 ? 3000 : 0;
  const pickDelayMs = introExtraMs + 5400 + crypto.randomInt(800, 3200);
  addBotTimer(room, () => {
    if (room.phase !== 'draw_pick' || !room.drawState || room.drawState.drawerId !== botPlayer.id) {
      return;
    }
    const res = selectDrawWord(room, botPlayer.id, drawingEntry.word);
    if (!res || !res.ok) return;

    const segments = expandDrawingToSegments(drawingEntry);
    if (!segments.length) return;

    // Group segments by stroke id so we can cleanly simulate mistake -> undo -> redraw on whole strokes
    const strokeGroups = [];
    for (const seg of segments) {
      if (seg.newStroke || strokeGroups.length === 0) {
        strokeGroups.push([seg]);
      } else {
        strokeGroups[strokeGroups.length - 1].push(seg);
      }
    }

    // Pick 1-2 strokes to intentionally draw slightly crooked, pause, undo, and redraw properly
    const mistakeStrokeIndices = new Set();
    if (handleDrawUndo && strokeGroups.length >= 3) {
      const wantMistakes = strokeGroups.length >= 6 && crypto.randomInt(0, 100) < 42 ? 2 : (crypto.randomInt(0, 100) < 80 ? 1 : 0);
      let attempts = 0;
      while (mistakeStrokeIndices.size < wantMistakes && attempts < 10) {
        attempts += 1;
        const idx = crypto.randomInt(1, strokeGroups.length);
        if (strokeGroups[idx].length >= 2) {
          mistakeStrokeIndices.add(idx);
        }
      }
    }

    // Slight organic hand jitter so repeated drawings never look robotically identical
    const jitter = () => (crypto.randomInt(-3, 4) * 0.0014);
    const offsetX = crypto.randomInt(-2, 3) * 0.012;
    const offsetY = crypto.randomInt(-2, 3) * 0.012;
    const clamp01 = (v) => Math.max(0.02, Math.min(0.98, v));

    // Human-like initial pause before placing finger/pen on canvas (1.4s - 2.6s)
    let elapsed = 1400 + crypto.randomInt(0, 1200);

    // Spread total drawing naturally across ~44–68% of round time (e.g. ~42-62s on a 90s round)
    const roundMs = (room.timeLeft || 90) * 1000;
    const targetDurationMs = Math.min(Math.floor(roundMs * 0.72), Math.max(28000, Math.floor(roundMs * 0.54)));
    const totalDrawableSteps = Math.max(1, segments.length);
    const baseStepMs = Math.max(75, Math.min(220, Math.floor((targetDurationMs * 0.58) / totalDrawableSteps)));

    const scheduleSegment = (seg, strokeIdOverride, dx, dy, stepDelayMs) => {
      elapsed += stepDelayMs;
      const fireAt = elapsed;
      addBotTimer(room, () => {
        if (room.phase !== 'drawing' || !room.drawState || room.drawState.drawerId !== botPlayer.id) {
          return;
        }
        handleDrawStroke(room, botPlayer.id, {
          id: strokeIdOverride || seg.id,
          color: '#0F172A',
          size: seg.size,
          erase: false,
          x0: clamp01(seg.x0 + offsetX + dx + jitter()),
          y0: clamp01(seg.y0 + offsetY + dy + jitter()),
          x1: clamp01(seg.x1 + offsetX + dx + jitter()),
          y1: clamp01(seg.y1 + offsetY + dy + jitter())
        });
      }, fireAt);
    };

    strokeGroups.forEach((group, gIdx) => {
      // Natural pause between lifting pen and starting the next stroke
      if (gIdx > 0) {
        const isThinkingPause = crypto.randomInt(0, 100) < 26;
        elapsed += isThinkingPause
          ? crypto.randomInt(1800, 3500) // "thinking what detail to draw next"
          : crypto.randomInt(650, 1550); // normal hand reposition pause
      }

      // Optional simulated mistake: draw partial crooked stroke -> hesitate -> undo -> redraw cleanly
      if (mistakeStrokeIndices.has(gIdx)) {
        const errId = `err_${gIdx}_${Date.now()}_${crypto.randomInt(100, 999)}`;
        const errDx = (crypto.randomInt(0, 2) === 0 ? -1 : 1) * (0.045 + crypto.randomInt(0, 25) * 0.001);
        const errDy = (crypto.randomInt(0, 2) === 0 ? -1 : 1) * (0.04 + crypto.randomInt(0, 25) * 0.001);
        const partialLen = Math.max(2, Math.min(group.length, Math.ceil(group.length * 0.65)));

        for (let i = 0; i < partialLen; i++) {
          const driftFactor = (i + 1) / partialLen;
          const stepMs = Math.max(65, baseStepMs + crypto.randomInt(-15, 45));
          scheduleSegment(group[i], errId, errDx * driftFactor, errDy * driftFactor, stepMs);
        }

        // Hesitate ("hmm that looks off"), then undo the crooked stroke
        elapsed += crypto.randomInt(700, 1400);
        const undoAt = elapsed;
        addBotTimer(room, () => {
          if (room.phase !== 'drawing' || !room.drawState || room.drawState.drawerId !== botPlayer.id) {
            return;
          }
          handleDrawUndo(room, botPlayer.id);
        }, undoAt);

        // Brief pause after undoing before carefully redrawing the real stroke
        elapsed += crypto.randomInt(600, 1150);
      }

      // Draw the actual stroke with organic human speed variation
      group.forEach((seg, sIdx) => {
        const speedJitter = crypto.randomInt(-20, 55);
        const stepMs = sIdx === 0 ? Math.max(80, baseStepMs + 35) : Math.max(60, baseStepMs + speedJitter);
        scheduleSegment(seg, seg.id, 0, 0, stepMs);
      });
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

  // Adaptive fairness: check top human score so bots ahead of humans ease off naturally
  const humans = room.players.filter((p) => !p.isBot && p.connected);
  const topHumanScore = humans.length ? Math.max(...humans.map((h) => Number(h.score || 0))) : 0;
  const maxCorrectBots = Math.max(1, Math.ceil(bots.length * 0.65));
  let scheduledCorrectBots = 0;

  // Shuffle bot order each round so the same bot doesn't always guess first
  const shuffledBots = [...bots].sort(() => crypto.randomInt(-1, 2));

  shuffledBots.forEach((bot, idx) => {
    // 1 to 2 believable wrong guesses before possibly getting it right
    const wrongCount = crypto.randomInt(1, 3);
    let cursorMs = 11000 + idx * 3800 + crypto.randomInt(0, 5000);

    for (let i = 0; i < wrongCount; i++) {
      const wrongWord = fallbackWrong[crypto.randomInt(0, fallbackWrong.length)];
      const casualGuess = crypto.randomInt(0, 100) < 70 ? wrongWord.toLowerCase() : wrongWord;
      const delay = cursorMs;
      cursorMs += 7500 + crypto.randomInt(2000, 7000);

      addBotTimer(room, () => {
        if (room.phase !== 'drawing' || !room.drawState) return;
        if (room.drawState.guessedIds.includes(bot.id)) return;
        // Only guess if the drawer has actually started drawing!
        if ((room.drawState.strokes || []).length < 8) return;
        handleDrawGuess(room, bot.id, casualGuess, null);
      }, delay);
    }

    // Adaptive guess probability: if this bot is already beating the top human, ease off (34%);
    // otherwise balanced 58% chance, and cap total bots who guess right in the same round.
    const botAhead = humans.length > 0 && Number(bot.score || 0) > topHumanScore;
    const guessChance = botAhead ? 34 : 58;
    const willGuess = scheduledCorrectBots < maxCorrectBots && crypto.randomInt(0, 100) < guessChance;

    if (willGuess) {
      scheduledCorrectBots += 1;
      // Leave generous early window for humans to win 1st place (+15 pts)
      const baseMinMs = botAhead ? 36000 : 24000;
      const baseMaxMs = botAhead ? 74000 : 64000;
      const minCorrectMs = Math.min(roundSec * 1000 - 10000, Math.max(baseMinMs, cursorMs + 3000));
      const maxCorrectMs = Math.max(minCorrectMs + 3000, Math.min(roundSec * 1000 - 5000, baseMaxMs));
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
