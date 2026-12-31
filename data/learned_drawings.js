// =========================================================
// STOPIX — Anonymous Drawing Learner (data/learned_drawings.js)
// Learns strictly anonymous, guessed human drawings (no user/room IDs)
// so Draw & Guess bots gradually draw like real players.
// =========================================================
const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, 'learned_drawings.json');
const MAX_LEARNED = 200;
const MAX_SEGMENTS_PER_DRAWING = 450;

let cache = null;

function loadLearnedDrawings() {
  if (cache) return cache;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      if (Array.isArray(parsed)) {
        cache = parsed;
        return cache;
      }
    }
  } catch {
    // ignore corrupt file
  }
  cache = [];
  return cache;
}

function saveLearnedDrawings() {
  if (!cache) return;
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(cache), 'utf8');
  } catch {
    // ignore disk errors
  }
}

// Downsample dense stroke segments to keep learned drawings compact & smooth
function compressSegments(rawStrokes) {
  if (!Array.isArray(rawStrokes)) return [];
  const step = rawStrokes.length > MAX_SEGMENTS_PER_DRAWING
    ? Math.ceil(rawStrokes.length / MAX_SEGMENTS_PER_DRAWING)
    : 1;
  const out = [];
  for (let i = 0; i < rawStrokes.length; i += step) {
    const s = rawStrokes[i];
    if (!s || s.erase) continue;
    out.push({
      c: String(s.color || '#0F172A').slice(0, 12),
      s: Math.max(2, Math.min(24, Math.round(Number(s.size) || 5))),
      x0: +Number(s.x0 || 0).toFixed(3),
      y0: +Number(s.y0 || 0).toFixed(3),
      x1: +Number(s.x1 || 0).toFixed(3),
      y1: +Number(s.y1 || 0).toFixed(3),
      id: String(s.id || '').slice(0, 14)
    });
  }
  return out;
}

// Record a strictly anonymous human drawing ONLY if at least 1 player guessed it
function recordGuessedHumanDrawing({ letter, category, word, strokes }) {
  if (!letter || !category || !word || !Array.isArray(strokes)) return false;
  if (strokes.length < 18 || strokes.length > 2500) return false;

  const cleanWord = String(word).trim().slice(0, 28);
  const cleanCat = String(category).trim().slice(0, 28);
  const cleanLetter = String(letter).trim().toUpperCase().slice(0, 1);
  if (cleanWord.length < 2 || !cleanLetter) return false;

  const segments = compressSegments(strokes);
  if (segments.length < 15) return false;

  const list = loadLearnedDrawings();
  // Keep at most 2 variants per exact word+category so library stays diverse
  const normKey = `${cleanCat.toLowerCase()}::${cleanWord.toLowerCase()}`;
  const sameWordIndices = [];
  list.forEach((d, idx) => {
    if (`${d.category.toLowerCase()}::${d.word.toLowerCase()}` === normKey) {
      sameWordIndices.push(idx);
    }
  });
  if (sameWordIndices.length >= 2) {
    list.splice(sameWordIndices[0], 1);
  }

  list.push({
    word: cleanWord,
    letter: cleanLetter,
    category: cleanCat,
    segments,
    learnedAt: Date.now()
  });

  if (list.length > MAX_LEARNED) {
    list.splice(0, list.length - MAX_LEARNED);
  }
  saveLearnedDrawings();
  return true;
}

function getLearnedDrawings() {
  return loadLearnedDrawings();
}

module.exports = {
  recordGuessedHumanDrawing,
  getLearnedDrawings
};
