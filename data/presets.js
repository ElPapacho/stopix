// Catálogo libre de temas sugeridos (sin países, sin mínimos obligatorios)
const SUGGESTED_CATEGORIES = [
  'Nombre',
  'Apellido',
  'Animal',
  'Ciudad o País',
  'País',
  'Ciudad',
  'Color',
  'Fruta o Verdura',
  'Comida',
  'Objeto / Cosa',
  'Profesión',
  'Marca',
  'Película o Serie',
  'Videojuego',
  'Cantante o Banda',
  'Personaje',
  'Famoso',
  'Parte del Cuerpo',
  'Ropa',
  'Deporte',
  'Superpoder',
  'Adjetivo'
];

const DEFAULT_CATEGORIES = [
  'Nombre',
  'Apellido',
  'Animal',
  'Ciudad o País',
  'Color',
  'Fruta o Verdura',
  'Objeto / Cosa'
];

// Categorías 100% dibujables para el modo ADIVINA (sin Nombre, Apellido ni Adjetivo)
const DRAW_DEFAULT_CATEGORIES = [
  'Animal',
  'Personaje',
  'Famoso',
  'País',
  'Objeto / Cosa',
  'Comida',
  'Deporte'
];

const DRAW_SUGGESTED_CATEGORIES = [
  'Animal',
  'Personaje',
  'Famoso',
  'País',
  'Objeto / Cosa',
  'Comida',
  'Fruta o Verdura',
  'Deporte',
  'Profesión',
  'Película o Serie',
  'Videojuego',
  'Ropa',
  'Parte del Cuerpo',
  'Marca',
  'Superpoder',
  'Ciudad'
];

const AVATAR_PACKS = [
  { id: 'ki', name: '⚡ Guerreros Ki' },
  { id: 'shinobi', name: '🌀 Shinobis' },
  { id: 'criaturas', name: '🔥 Criaturas' },
  { id: 'estelares', name: '🌙 Estelares' },
  { id: 'caballeros', name: '🛡️ Caballeros' },
  { id: 'heroes', name: '🦾 Héroes' }
];

const AVATAR_VARIANTS = [
  { id: 'base', name: 'Original', swatch: '#F59E0B', hueShift: 0, satMult: 1, lightMult: 1 },
  { id: 'azul', name: 'Azul Hielo', swatch: '#0EA5E9', hueShift: 185, satMult: 1.15, lightMult: 1.02 },
  { id: 'carmesi', name: 'Carmesí', swatch: '#EF4444', hueShift: 315, satMult: 1.25, lightMult: 1.0 },
  { id: 'esmeralda', name: 'Esmeralda', swatch: '#10B981', hueShift: 105, satMult: 1.15, lightMult: 1.02 },
  { id: 'dorado', name: 'Dorado', swatch: '#EAB308', hueShift: 45, satMult: 1.35, lightMult: 1.06 },
  { id: 'sombra', name: 'Sombra', swatch: '#64748B', hueShift: 0, satMult: 0.22, lightMult: 0.88 }
];

const AVATARS = [
  // Guerreros Ki (8 — sin los 3 últimos, con Ren Definitivo)
  { id: 'kairo', name: 'Kairo', pack: 'ki', img: '/avatars/kairo.png', emoji: '⚡' },
  { id: 'vex', name: 'Vex', pack: 'ki', img: '/avatars/vex.png', emoji: '🔥' },
  { id: 'ren', name: 'Ren', pack: 'ki', img: '/avatars/ren.png', emoji: '🥋' },
  { id: 'mochi', name: 'Mochi', pack: 'ki', img: '/avatars/mochi.png', emoji: '🍬' },
  { id: 'kryo', name: 'Kryo', pack: 'ki', img: '/avatars/kryo.png', emoji: '❄️' },
  { id: 'biox', name: 'Bio-X', pack: 'ki', img: '/avatars/biox.png', emoji: '🪲' },
  { id: 'titan', name: 'Titán', pack: 'ki', img: '/avatars/titan.png', emoji: '💥' },
  { id: 'neko', name: 'Neko-Sama', pack: 'ki', img: '/avatars/neko.png', emoji: '🐱' },
  // Shinobis (8)
  { id: 'kaze', name: 'Kaze', pack: 'shinobi', img: '/avatars/kaze.png', emoji: '🌀' },
  { id: 'raiden', name: 'Raiden', pack: 'shinobi', img: '/avatars/raiden.png', emoji: '⚔️' },
  { id: 'hana', name: 'Hana', pack: 'shinobi', img: '/avatars/hana.png', emoji: '🌸' },
  { id: 'kuro', name: 'Kuro', pack: 'shinobi', img: '/avatars/kuro.png', emoji: '🥷' },
  { id: 'relampago', name: 'Relámpago', pack: 'shinobi', img: '/avatars/relampago.png', emoji: '⚡' },
  { id: 'cuervo', name: 'Cuervo', pack: 'shinobi', img: '/avatars/cuervo.png', emoji: '🪶' },
  { id: 'eclipse', name: 'Eclipse', pack: 'shinobi', img: '/avatars/eclipse.png', emoji: '🔥' },
  { id: 'cedro', name: 'Cedro', pack: 'shinobi', img: '/avatars/cedro.png', emoji: '🌲' },
  // Criaturas (8)
  { id: 'chispi', name: 'Chispi', pack: 'criaturas', img: '/avatars/chispi.png', emoji: '⚡' },
  { id: 'pyro', name: 'Pyro', pack: 'criaturas', img: '/avatars/pyro.png', emoji: '🔥' },
  { id: 'aqua', name: 'Aqua', pack: 'criaturas', img: '/avatars/aqua.png', emoji: '💧' },
  { id: 'umbra', name: 'Umbra', pack: 'criaturas', img: '/avatars/umbra.png', emoji: '👻' },
  { id: 'flora', name: 'Flora', pack: 'criaturas', img: '/avatars/flora.png', emoji: '🌿' },
  { id: 'fenni', name: 'Fenni', pack: 'criaturas', img: '/avatars/fenni.png', emoji: '🦊' },
  { id: 'psyk', name: 'Psyk', pack: 'criaturas', img: '/avatars/psyk.png', emoji: '🔮' },
  { id: 'momo', name: 'Momo', pack: 'criaturas', img: '/avatars/momo.png', emoji: '🐻' },
  // Estelares (6)
  { id: 'luna', name: 'Luna', pack: 'estelares', img: '/avatars/luna.png', emoji: '🌙' },
  { id: 'solaria', name: 'Solaria', pack: 'estelares', img: '/avatars/solaria.png', emoji: '⭐' },
  { id: 'mercuria', name: 'Mercuria', pack: 'estelares', img: '/avatars/mercuria.png', emoji: '💧' },
  { id: 'gaia', name: 'Gaia', pack: 'estelares', img: '/avatars/gaia.png', emoji: '⚡' },
  { id: 'aurora', name: 'Aurora', pack: 'estelares', img: '/avatars/aurora.png', emoji: '✨' },
  { id: 'cavalier', name: 'Cavalier', pack: 'estelares', img: '/avatars/cavalier.png', emoji: '🌹' },
  // Caballeros (6)
  { id: 'pegaso', name: 'Pegaso', pack: 'caballeros', img: '/avatars/pegaso.png', emoji: '🛡️' },
  { id: 'aureo', name: 'Áureo', pack: 'caballeros', img: '/avatars/aureo.png', emoji: '👑' },
  { id: 'draco', name: 'Draco', pack: 'caballeros', img: '/avatars/draco.png', emoji: '🐉' },
  { id: 'cisne', name: 'Cisne', pack: 'caballeros', img: '/avatars/cisne.png', emoji: '❄️' },
  { id: 'nebula', name: 'Nébula', pack: 'caballeros', img: '/avatars/nebula.png', emoji: '⛓️' },
  { id: 'fenix', name: 'Fénix', pack: 'caballeros', img: '/avatars/fenix.png', emoji: '🔥' },
  // Héroes (7)
  { id: 'ironx', name: 'Iron-X', pack: 'heroes', img: '/avatars/ironx.png', emoji: '🦾' },
  { id: 'escudo', name: 'Escudo', pack: 'heroes', img: '/avatars/escudo.png', emoji: '🛡️' },
  { id: 'trueno', name: 'Trueno', pack: 'heroes', img: '/avatars/trueno.png', emoji: '🔨' },
  { id: 'coloso', name: 'Coloso', pack: 'heroes', img: '/avatars/coloso.png', emoji: '💪' },
  { id: 'sombrav', name: 'Sombra-V', pack: 'heroes', img: '/avatars/sombrav.png', emoji: '🕷️' },
  { id: 'aracno', name: 'Arácnido', pack: 'heroes', img: '/avatars/aracno.png', emoji: '🕸️' },
  { id: 'arcano', name: 'Arcano', pack: 'heroes', img: '/avatars/arcano.png', emoji: '🔮' }
];

const ALL_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const DEFAULT_EXCLUDED_LETTERS = ['K', 'Ñ', 'Q', 'W', 'X', 'Y', 'Z'];

const BOT_WORDS = {
  A: ['Ana', 'Andrea', 'Argentina', 'Águila', 'Aguacate', 'Amarillo', 'Arepa', 'Anillo'],
  B: ['Bruno', 'Beatriz', 'Brasil', 'Ballena', 'Banano', 'Blanco', 'Bolso'],
  C: ['Carlos', 'Camila', 'Colombia', 'Caballo', 'Cereza', 'Celeste', 'Cama'],
  D: ['Daniel', 'Diana', 'Dinamarca', 'Delfín', 'Durazno', 'Dorado', 'Dado'],
  E: ['Elena', 'Esteban', 'España', 'Elefante', 'Espinaca', 'Esmeralda', 'Espejo'],
  F: ['Felipe', 'Fernanda', 'Francia', 'Foca', 'Fresa', 'Fucsia', 'Faro'],
  G: ['Gabriel', 'Gabriela', 'Guatemala', 'Gato', 'Guayaba', 'Gris', 'Guitarra'],
  H: ['Héctor', 'Helena', 'Honduras', 'Hipopótamo', 'Higo', 'Hamburguesa', 'Hilo'],
  I: ['Iván', 'Isabel', 'Italia', 'Iguana', 'Índigo', 'Imán', 'Isla'],
  J: ['Juan', 'Juliana', 'Japón', 'Jirafa', 'Jitomate', 'Jade', 'Jugo'],
  L: ['Lucas', 'Laura', 'Líbano', 'León', 'Limón', 'Lila', 'Lámpara'],
  M: ['Mateo', 'Mariana', 'México', 'Mono', 'Mango', 'Morado', 'Mesa'],
  N: ['Nicolás', 'Natalia', 'Nicaragua', 'Nutria', 'Naranja', 'Negro', 'Nevera'],
  O: ['Óscar', 'Olivia', 'Omán', 'Oso', 'Oliva', 'Ocre', 'Olla'],
  P: ['Pablo', 'Paula', 'Perú', 'Perro', 'Piña', 'Plata', 'Pizza'],
  R: ['Rafael', 'Rosa', 'Rusia', 'Ratón', 'Rábano', 'Rojo', 'Reloj'],
  S: ['Santiago', 'Sofía', 'Suiza', 'Serpiente', 'Sandía', 'Silla', 'Sopa'],
  T: ['Tomás', 'Tatiana', 'Turquía', 'Tigre', 'Tomate', 'Turquesa', 'Taza'],
  U: ['Ulises', 'Úrsula', 'Uruguay', 'Unicornio', 'Uva', 'Uniforme'],
  V: ['Valentina', 'Víctor', 'Venezuela', 'Vaca', 'Vainilla', 'Verde', 'Vaso']
};

module.exports = {
  SUGGESTED_CATEGORIES,
  DEFAULT_CATEGORIES,
  DRAW_DEFAULT_CATEGORIES,
  DRAW_SUGGESTED_CATEGORIES,
  AVATARS,
  AVATAR_PACKS,
  AVATAR_VARIANTS,
  ALL_LETTERS,
  DEFAULT_EXCLUDED_LETTERS,
  BOT_WORDS
};
