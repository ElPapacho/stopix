// =========================================================
// STOPIX — Built-in Vector Drawings for Draw & Guess Bots (data/bot_drawings.js)
// Each drawing is an array of strokes: { color, size, pts: [[x,y], ...] }
// Normalized 0..1 coordinates, cleanly recognizable and played back stroke-by-stroke.
// =========================================================

function circlePts(cx, cy, rx, ry = rx, steps = 16, start = 0, end = Math.PI * 2) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = start + ((end - start) * i) / steps;
    pts.push([
      +(cx + Math.cos(a) * rx).toFixed(3),
      +(cy + Math.sin(a) * ry).toFixed(3)
    ]);
  }
  return pts;
}

const BUILTIN_DRAWINGS = [
  // ==================== ANIMAL ====================
  {
    word: 'Gato',
    letter: 'G',
    category: 'Animal',
    strokes: [
      { color: '#0F172A', size: 6, pts: circlePts(0.5, 0.56, 0.22, 0.2, 18) },
      // Left & right pointy ears
      { color: '#0F172A', size: 6, pts: [[0.33, 0.43], [0.28, 0.22], [0.43, 0.37]] },
      { color: '#0F172A', size: 6, pts: [[0.57, 0.37], [0.72, 0.22], [0.67, 0.43]] },
      // Eyes
      { color: '#10B981', size: 8, pts: [[0.42, 0.52], [0.425, 0.525]] },
      { color: '#10B981', size: 8, pts: [[0.58, 0.52], [0.585, 0.525]] },
      // Nose & smile
      { color: '#EC4899', size: 6, pts: [[0.48, 0.59], [0.52, 0.59], [0.5, 0.62], [0.48, 0.59]] },
      { color: '#0F172A', size: 4, pts: [[0.44, 0.66], [0.5, 0.64], [0.56, 0.66]] },
      // Whiskers
      { color: '#0F172A', size: 4, pts: [[0.2, 0.56], [0.36, 0.58]] },
      { color: '#0F172A', size: 4, pts: [[0.2, 0.64], [0.36, 0.62]] },
      { color: '#0F172A', size: 4, pts: [[0.64, 0.58], [0.8, 0.56]] },
      { color: '#0F172A', size: 4, pts: [[0.64, 0.62], [0.8, 0.64]] }
    ]
  },
  {
    word: 'Pez',
    letter: 'P',
    category: 'Animal',
    strokes: [
      { color: '#0EA5E9', size: 7, pts: circlePts(0.45, 0.5, 0.25, 0.16, 18) },
      // Tail fin
      { color: '#0EA5E9', size: 7, pts: [[0.68, 0.5], [0.85, 0.34], [0.85, 0.66], [0.68, 0.5]] },
      // Top fin
      { color: '#0EA5E9', size: 5, pts: [[0.38, 0.35], [0.48, 0.22], [0.56, 0.35]] },
      // Eye & smile
      { color: '#0F172A', size: 8, pts: [[0.3, 0.46], [0.305, 0.465]] },
      { color: '#0F172A', size: 4, pts: [[0.23, 0.54], [0.31, 0.56]] },
      // Bubbles
      { color: '#0EA5E9', size: 4, pts: circlePts(0.15, 0.42, 0.03, 0.03, 10) },
      { color: '#0EA5E9', size: 4, pts: circlePts(0.12, 0.3, 0.04, 0.04, 10) }
    ]
  },
  {
    word: 'Mariposa',
    letter: 'M',
    category: 'Animal',
    strokes: [
      // Body
      { color: '#0F172A', size: 8, pts: [[0.5, 0.32], [0.5, 0.74]] },
      // Antennae
      { color: '#0F172A', size: 4, pts: [[0.49, 0.32], [0.42, 0.2]] },
      { color: '#0F172A', size: 4, pts: [[0.51, 0.32], [0.58, 0.2]] },
      // Upper wings
      { color: '#EC4899', size: 6, pts: [[0.49, 0.42], [0.24, 0.26], [0.18, 0.46], [0.49, 0.52]] },
      { color: '#EC4899', size: 6, pts: [[0.51, 0.42], [0.76, 0.26], [0.82, 0.46], [0.51, 0.52]] },
      // Lower wings
      { color: '#F59E0B', size: 6, pts: [[0.49, 0.54], [0.24, 0.56], [0.3, 0.76], [0.49, 0.66]] },
      { color: '#F59E0B', size: 6, pts: [[0.51, 0.54], [0.76, 0.56], [0.7, 0.76], [0.51, 0.66]] }
    ]
  },
  {
    word: 'Pulpo',
    letter: 'P',
    category: 'Animal',
    strokes: [
      // Head
      { color: '#6366F1', size: 7, pts: circlePts(0.5, 0.36, 0.18, 0.18, 16) },
      // Eyes
      { color: '#0F172A', size: 8, pts: [[0.43, 0.35], [0.435, 0.355]] },
      { color: '#0F172A', size: 8, pts: [[0.57, 0.35], [0.575, 0.355]] },
      // Tentacles
      { color: '#6366F1', size: 6, pts: [[0.36, 0.5], [0.24, 0.64], [0.18, 0.76]] },
      { color: '#6366F1', size: 6, pts: [[0.42, 0.53], [0.35, 0.7], [0.3, 0.84]] },
      { color: '#6366F1', size: 6, pts: [[0.48, 0.54], [0.46, 0.74], [0.43, 0.86]] },
      { color: '#6366F1', size: 6, pts: [[0.54, 0.54], [0.56, 0.74], [0.59, 0.86]] },
      { color: '#6366F1', size: 6, pts: [[0.6, 0.53], [0.68, 0.7], [0.73, 0.84]] },
      { color: '#6366F1', size: 6, pts: [[0.65, 0.5], [0.78, 0.64], [0.84, 0.76]] }
    ]
  },
  {
    word: 'Araña',
    letter: 'A',
    category: 'Animal',
    strokes: [
      { color: '#0F172A', size: 7, pts: circlePts(0.5, 0.56, 0.14, 0.14, 14) },
      { color: '#0F172A', size: 6, pts: circlePts(0.5, 0.38, 0.08, 0.08, 12) },
      // 4 left legs
      { color: '#0F172A', size: 5, pts: [[0.42, 0.44], [0.26, 0.32], [0.16, 0.4]] },
      { color: '#0F172A', size: 5, pts: [[0.38, 0.52], [0.22, 0.48], [0.14, 0.56]] },
      { color: '#0F172A', size: 5, pts: [[0.38, 0.6], [0.22, 0.64], [0.16, 0.74]] },
      { color: '#0F172A', size: 5, pts: [[0.42, 0.68], [0.28, 0.76], [0.24, 0.86]] },
      // 4 right legs
      { color: '#0F172A', size: 5, pts: [[0.58, 0.44], [0.74, 0.32], [0.84, 0.4]] },
      { color: '#0F172A', size: 5, pts: [[0.62, 0.52], [0.78, 0.48], [0.86, 0.56]] },
      { color: '#0F172A', size: 5, pts: [[0.62, 0.6], [0.78, 0.64], [0.84, 0.74]] },
      { color: '#0F172A', size: 5, pts: [[0.58, 0.68], [0.72, 0.76], [0.76, 0.86]] },
      // Web thread
      { color: '#0F172A', size: 3, pts: [[0.5, 0.05], [0.5, 0.3]] }
    ]
  },
  {
    word: 'Serpiente',
    letter: 'S',
    category: 'Animal',
    strokes: [
      {
        color: '#10B981',
        size: 12,
        pts: [
          [0.24, 0.28], [0.36, 0.24], [0.52, 0.3], [0.64, 0.42],
          [0.54, 0.54], [0.34, 0.58], [0.28, 0.7], [0.46, 0.78], [0.74, 0.78], [0.84, 0.72]
        ]
      },
      // Eye
      { color: '#0F172A', size: 6, pts: [[0.27, 0.26], [0.275, 0.265]] },
      // Forked red tongue
      { color: '#EF4444', size: 4, pts: [[0.2, 0.29], [0.13, 0.31], [0.09, 0.28]] },
      { color: '#EF4444', size: 4, pts: [[0.13, 0.31], [0.09, 0.35]] }
    ]
  },
  {
    word: 'Tortuga',
    letter: 'T',
    category: 'Animal',
    strokes: [
      // Shell dome
      { color: '#10B981', size: 7, pts: circlePts(0.48, 0.58, 0.24, 0.2, 14, Math.PI, Math.PI * 2) },
      { color: '#10B981', size: 7, pts: [[0.24, 0.58], [0.72, 0.58]] },
      // Head
      { color: '#10B981', size: 7, pts: circlePts(0.78, 0.5, 0.08, 0.07, 12) },
      { color: '#0F172A', size: 6, pts: [[0.81, 0.48], [0.815, 0.485]] },
      // Legs
      { color: '#10B981', size: 8, pts: [[0.32, 0.59], [0.3, 0.72]] },
      { color: '#10B981', size: 8, pts: [[0.62, 0.59], [0.64, 0.72]] },
      // Shell pattern
      { color: '#92400E', size: 4, pts: [[0.36, 0.44], [0.48, 0.52], [0.6, 0.44]] }
    ]
  },
  {
    word: 'Pato',
    letter: 'P',
    category: 'Animal',
    strokes: [
      // Body
      { color: '#FACC15', size: 7, pts: circlePts(0.46, 0.62, 0.22, 0.14, 16) },
      // Head
      { color: '#FACC15', size: 7, pts: circlePts(0.64, 0.4, 0.11, 0.11, 14) },
      // Beak
      { color: '#F59E0B', size: 7, pts: [[0.74, 0.39], [0.86, 0.42], [0.74, 0.45]] },
      // Eye
      { color: '#0F172A', size: 7, pts: [[0.67, 0.37], [0.675, 0.375]] },
      // Water waves
      { color: '#0EA5E9', size: 5, pts: [[0.14, 0.76], [0.28, 0.72], [0.42, 0.76], [0.58, 0.72], [0.74, 0.76], [0.86, 0.73]] }
    ]
  },

  // ==================== OBJETO / COSA ====================
  {
    word: 'Casa',
    letter: 'C',
    category: 'Objeto / Cosa',
    strokes: [
      // Walls
      { color: '#0F172A', size: 6, pts: [[0.28, 0.46], [0.28, 0.82], [0.72, 0.82], [0.72, 0.46]] },
      // Roof
      { color: '#EF4444', size: 7, pts: [[0.22, 0.48], [0.5, 0.2], [0.78, 0.48], [0.22, 0.48]] },
      // Door
      { color: '#92400E', size: 6, pts: [[0.44, 0.82], [0.44, 0.62], [0.56, 0.62], [0.56, 0.82]] },
      // Window
      { color: '#0EA5E9', size: 5, pts: [[0.33, 0.54], [0.41, 0.54], [0.41, 0.62], [0.33, 0.62], [0.33, 0.54]] },
      { color: '#0EA5E9', size: 5, pts: [[0.59, 0.54], [0.67, 0.54], [0.67, 0.62], [0.59, 0.62], [0.59, 0.54]] }
    ]
  },
  {
    word: 'Reloj',
    letter: 'R',
    category: 'Objeto / Cosa',
    strokes: [
      { color: '#0F172A', size: 7, pts: circlePts(0.5, 0.5, 0.28, 0.28, 20) },
      // Hands
      { color: '#0F172A', size: 6, pts: [[0.5, 0.5], [0.5, 0.3]] },
      { color: '#EF4444', size: 5, pts: [[0.5, 0.5], [0.66, 0.56]] },
      // 12, 3, 6, 9 ticks
      { color: '#0F172A', size: 5, pts: [[0.5, 0.24], [0.5, 0.28]] },
      { color: '#0F172A', size: 5, pts: [[0.76, 0.5], [0.72, 0.5]] },
      { color: '#0F172A', size: 5, pts: [[0.5, 0.76], [0.5, 0.72]] },
      { color: '#0F172A', size: 5, pts: [[0.24, 0.5], [0.28, 0.5]] }
    ]
  },
  {
    word: 'Avión',
    letter: 'A',
    category: 'Objeto / Cosa',
    strokes: [
      // Fuselage
      { color: '#0EA5E9', size: 7, pts: [[0.18, 0.52], [0.78, 0.44], [0.86, 0.48], [0.78, 0.54], [0.18, 0.56], [0.18, 0.52]] },
      // Wings
      { color: '#0EA5E9', size: 7, pts: [[0.46, 0.48], [0.34, 0.22], [0.46, 0.24], [0.58, 0.47]] },
      { color: '#0EA5E9', size: 7, pts: [[0.46, 0.55], [0.34, 0.8], [0.46, 0.78], [0.58, 0.54]] },
      // Tail
      { color: '#EF4444', size: 6, pts: [[0.2, 0.52], [0.12, 0.36], [0.22, 0.38], [0.28, 0.51]] }
    ]
  },
  {
    word: 'Guitarra',
    letter: 'G',
    category: 'Objeto / Cosa',
    strokes: [
      // Lower & upper body
      { color: '#92400E', size: 7, pts: circlePts(0.36, 0.68, 0.16, 0.15, 16) },
      { color: '#92400E', size: 7, pts: circlePts(0.47, 0.54, 0.11, 0.11, 14) },
      // Neck & headstock
      { color: '#0F172A', size: 8, pts: [[0.54, 0.46], [0.78, 0.22]] },
      { color: '#92400E', size: 8, pts: [[0.76, 0.24], [0.84, 0.16], [0.87, 0.2], [0.79, 0.27]] },
      // Soundhole
      { color: '#0F172A', size: 6, pts: circlePts(0.42, 0.6, 0.045, 0.045, 10) }
    ]
  },
  {
    word: 'Llave',
    letter: 'L',
    category: 'Objeto / Cosa',
    strokes: [
      { color: '#F59E0B', size: 8, pts: circlePts(0.28, 0.5, 0.13, 0.13, 16) },
      { color: '#F59E0B', size: 8, pts: [[0.41, 0.5], [0.82, 0.5]] },
      { color: '#F59E0B', size: 7, pts: [[0.66, 0.5], [0.66, 0.64]] },
      { color: '#F59E0B', size: 7, pts: [[0.76, 0.5], [0.76, 0.62]] }
    ]
  },
  {
    word: 'Paraguas',
    letter: 'P',
    category: 'Objeto / Cosa',
    strokes: [
      { color: '#EF4444', size: 7, pts: circlePts(0.5, 0.48, 0.3, 0.24, 16, Math.PI, Math.PI * 2) },
      { color: '#EF4444', size: 6, pts: [[0.2, 0.48], [0.35, 0.44], [0.5, 0.48], [0.65, 0.44], [0.8, 0.48]] },
      // Handle
      { color: '#0F172A', size: 6, pts: [[0.5, 0.48], [0.5, 0.78], [0.46, 0.84], [0.4, 0.82]] },
      // Raindrops
      { color: '#0EA5E9', size: 5, pts: [[0.22, 0.2], [0.2, 0.26]] },
      { color: '#0EA5E9', size: 5, pts: [[0.76, 0.18], [0.74, 0.24]] }
    ]
  },
  {
    word: 'Cohete',
    letter: 'C',
    category: 'Objeto / Cosa',
    strokes: [
      // Body
      { color: '#0F172A', size: 6, pts: [[0.5, 0.14], [0.62, 0.34], [0.62, 0.68], [0.38, 0.68], [0.38, 0.34], [0.5, 0.14]] },
      // Window
      { color: '#0EA5E9', size: 6, pts: circlePts(0.5, 0.42, 0.06, 0.06, 12) },
      // Fins
      { color: '#EF4444', size: 6, pts: [[0.38, 0.54], [0.24, 0.72], [0.38, 0.68]] },
      { color: '#EF4444', size: 6, pts: [[0.62, 0.54], [0.76, 0.72], [0.62, 0.68]] },
      // Flame
      { color: '#F59E0B', size: 7, pts: [[0.42, 0.7], [0.5, 0.88], [0.58, 0.7]] }
    ]
  },

  // ==================== PAÍS (Banderas reconocibles) ====================
  {
    word: 'Japón',
    letter: 'J',
    category: 'País',
    strokes: [
      { color: '#0F172A', size: 5, pts: [[0.18, 0.26], [0.82, 0.26], [0.82, 0.74], [0.18, 0.74], [0.18, 0.26]] },
      { color: '#EF4444', size: 18, pts: circlePts(0.5, 0.5, 0.11, 0.11, 16) },
      { color: '#EF4444', size: 18, pts: [[0.45, 0.5], [0.55, 0.5]] }
    ]
  },
  {
    word: 'Colombia',
    letter: 'C',
    category: 'País',
    strokes: [
      { color: '#0F172A', size: 5, pts: [[0.18, 0.26], [0.82, 0.26], [0.82, 0.74], [0.18, 0.74], [0.18, 0.26]] },
      { color: '#FACC15', size: 22, pts: [[0.22, 0.34], [0.78, 0.34]] },
      { color: '#FACC15', size: 22, pts: [[0.22, 0.44], [0.78, 0.44]] },
      { color: '#0EA5E9', size: 18, pts: [[0.22, 0.56], [0.78, 0.56]] },
      { color: '#EF4444', size: 18, pts: [[0.22, 0.67], [0.78, 0.67]] }
    ]
  },
  {
    word: 'Francia',
    letter: 'F',
    category: 'País',
    strokes: [
      { color: '#0F172A', size: 5, pts: [[0.18, 0.26], [0.82, 0.26], [0.82, 0.74], [0.18, 0.74], [0.18, 0.26]] },
      { color: '#6366F1', size: 22, pts: [[0.28, 0.3], [0.28, 0.7]] },
      { color: '#EF4444', size: 22, pts: [[0.72, 0.3], [0.72, 0.7]] }
    ]
  },
  {
    word: 'Italia',
    letter: 'I',
    category: 'País',
    strokes: [
      { color: '#0F172A', size: 5, pts: [[0.18, 0.26], [0.82, 0.26], [0.82, 0.74], [0.18, 0.74], [0.18, 0.26]] },
      { color: '#10B981', size: 22, pts: [[0.28, 0.3], [0.28, 0.7]] },
      { color: '#EF4444', size: 22, pts: [[0.72, 0.3], [0.72, 0.7]] }
    ]
  },

  // ==================== DEPORTE ====================
  {
    word: 'Fútbol',
    letter: 'F',
    category: 'Deporte',
    strokes: [
      { color: '#0F172A', size: 7, pts: circlePts(0.5, 0.5, 0.26, 0.26, 20) },
      // Center pentagon
      { color: '#0F172A', size: 8, pts: [[0.5, 0.41], [0.58, 0.47], [0.55, 0.57], [0.45, 0.57], [0.42, 0.47], [0.5, 0.41]] },
      // Seams
      { color: '#0F172A', size: 4, pts: [[0.5, 0.41], [0.5, 0.24]] },
      { color: '#0F172A', size: 4, pts: [[0.58, 0.47], [0.74, 0.42]] },
      { color: '#0F172A', size: 4, pts: [[0.55, 0.57], [0.66, 0.71]] },
      { color: '#0F172A', size: 4, pts: [[0.45, 0.57], [0.34, 0.71]] },
      { color: '#0F172A', size: 4, pts: [[0.42, 0.47], [0.26, 0.42]] }
    ]
  },
  {
    word: 'Tenis',
    letter: 'T',
    category: 'Deporte',
    strokes: [
      // Racket head
      { color: '#0F172A', size: 7, pts: circlePts(0.42, 0.38, 0.16, 0.2, 18) },
      // Handle
      { color: '#0F172A', size: 9, pts: [[0.52, 0.54], [0.7, 0.78]] },
      // Net lines
      { color: '#0F172A', size: 3, pts: [[0.34, 0.24], [0.34, 0.52]] },
      { color: '#0F172A', size: 3, pts: [[0.42, 0.2], [0.42, 0.56]] },
      { color: '#0F172A', size: 3, pts: [[0.5, 0.24], [0.5, 0.52]] },
      { color: '#0F172A', size: 3, pts: [[0.28, 0.38], [0.56, 0.38]] },
      // Tennis ball
      { color: '#FACC15', size: 10, pts: circlePts(0.74, 0.32, 0.06, 0.06, 12) }
    ]
  },

  // ==================== FRUTA O VERDURA ====================
  {
    word: 'Manzana',
    letter: 'M',
    category: 'Fruta o Verdura',
    strokes: [
      { color: '#EF4444', size: 8, pts: circlePts(0.5, 0.58, 0.22, 0.22, 18) },
      { color: '#92400E', size: 6, pts: [[0.5, 0.36], [0.52, 0.24]] },
      { color: '#10B981', size: 6, pts: [[0.52, 0.28], [0.64, 0.24], [0.6, 0.34], [0.52, 0.28]] }
    ]
  },
  {
    word: 'Piña',
    letter: 'P',
    category: 'Fruta o Verdura',
    strokes: [
      { color: '#F59E0B', size: 7, pts: circlePts(0.5, 0.62, 0.18, 0.22, 18) },
      // Crosshatch
      { color: '#92400E', size: 3, pts: [[0.36, 0.52], [0.62, 0.72]] },
      { color: '#92400E', size: 3, pts: [[0.64, 0.52], [0.38, 0.72]] },
      // Crown leaves
      { color: '#10B981', size: 7, pts: [[0.5, 0.4], [0.5, 0.18]] },
      { color: '#10B981', size: 6, pts: [[0.46, 0.4], [0.34, 0.22]] },
      { color: '#10B981', size: 6, pts: [[0.54, 0.4], [0.66, 0.22]] }
    ]
  },

  // ==================== ROPA & PARTE DEL CUERPO ====================
  {
    word: 'Sombrero',
    letter: 'S',
    category: 'Ropa',
    strokes: [
      { color: '#92400E', size: 8, pts: [[0.18, 0.62], [0.82, 0.62]] },
      { color: '#92400E', size: 7, pts: [[0.32, 0.62], [0.36, 0.34], [0.64, 0.34], [0.68, 0.62]] },
      { color: '#EF4444', size: 7, pts: [[0.34, 0.54], [0.66, 0.54]] }
    ]
  },
  {
    word: 'Gafas',
    letter: 'G',
    category: 'Ropa',
    strokes: [
      { color: '#0F172A', size: 7, pts: circlePts(0.32, 0.52, 0.14, 0.12, 16) },
      { color: '#0F172A', size: 7, pts: circlePts(0.68, 0.52, 0.14, 0.12, 16) },
      { color: '#0F172A', size: 6, pts: [[0.46, 0.52], [0.54, 0.52]] },
      { color: '#0F172A', size: 5, pts: [[0.18, 0.48], [0.1, 0.4]] },
      { color: '#0F172A', size: 5, pts: [[0.82, 0.48], [0.9, 0.4]] }
    ]
  },
  {
    word: 'Ojo',
    letter: 'O',
    category: 'Parte del Cuerpo',
    strokes: [
      { color: '#0F172A', size: 6, pts: [[0.16, 0.5], [0.34, 0.34], [0.5, 0.3], [0.66, 0.34], [0.84, 0.5]] },
      { color: '#0F172A', size: 6, pts: [[0.16, 0.5], [0.34, 0.66], [0.5, 0.7], [0.66, 0.66], [0.84, 0.5]] },
      { color: '#0EA5E9', size: 7, pts: circlePts(0.5, 0.5, 0.12, 0.12, 16) },
      { color: '#0F172A', size: 14, pts: [[0.495, 0.5], [0.505, 0.5]] }
    ]
  }
];

module.exports = { BUILTIN_DRAWINGS };
