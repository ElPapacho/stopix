const CATEGORY_PRESETS = {
  colombia: {
    id: 'colombia',
    name: 'Colombia',
    flag: '🇨🇴',
    description: 'Categorías clásicas de Stop colombiano',
    categories: [
      'Nombre',
      'Apellido',
      'Ciudad o Pueblo',
      'País',
      'Animal',
      'Fruta o Verdura',
      'Cosa u Objeto',
      'Color',
      'Comida Típica'
    ]
  },
  mexico: {
    id: 'mexico',
    name: 'México',
    flag: '🇲🇽',
    description: 'Categorías tradicionales de ¡Basta! en México',
    categories: [
      'Nombre',
      'Apellido',
      'Ciudad o Estado',
      'País',
      'Animal',
      'Fruta o Verdura',
      'Flor o Planta',
      'Cosa',
      'Color',
      'Comida o Antojito'
    ]
  },
  argentina: {
    id: 'argentina',
    name: 'Argentina',
    flag: '🇦🇷',
    description: 'Tutti Frutti clásico rioplatense',
    categories: [
      'Nombre',
      'Apellido',
      'País o Ciudad',
      'Animal',
      'Fruta o Verdura',
      'Color',
      'Objeto',
      'Comida',
      'Profesión'
    ]
  },
  espana: {
    id: 'espana',
    name: 'España',
    flag: '🇪🇸',
    description: 'Stop / Alto el lápiz versión España',
    categories: [
      'Nombre',
      'Apellido',
      'País',
      'Ciudad',
      'Animal',
      'Fruta o Verdura',
      'Cosa',
      'Color',
      'Famoso/a'
    ]
  },
  clasico: {
    id: 'clasico',
    name: 'Rápido (5 cats)',
    flag: '⚡',
    description: 'Partida ágil con solo 5 categorías esenciales',
    categories: [
      'Nombre',
      'Animal',
      'País o Ciudad',
      'Fruta o Comida',
      'Cosa'
    ]
  },
  geek: {
    id: 'geek',
    name: 'Arcade & Pop',
    flag: '🕹️',
    description: 'Videojuegos, series, música y cultura pop',
    categories: [
      'Videojuego',
      'Personaje',
      'Película o Serie',
      'Cantante o Banda',
      'Superhéroe o Villano',
      'Marca o App'
    ]
  }
};

const AVATAR_PACKS = [
  { id: 'ki', name: '⚡ Guerreros Ki' },
  { id: 'shinobi', name: '🌀 Shinobis' },
  { id: 'criaturas', name: '🔥 Criaturas' },
  { id: 'estelares', name: '🌙 Estelares' },
  { id: 'caballeros', name: '🛡️ Caballeros' },
  { id: 'heroes', name: '🦾 Héroes' }
];

const AVATAR_VARIANTS = [
  { id: 'base', name: 'Original', swatch: '#F59E0B', filter: 'none' },
  { id: 'azul', name: 'Azul Hielo', swatch: '#0EA5E9', filter: 'hue-rotate(185deg) saturate(1.25)' },
  { id: 'carmesi', name: 'Carmesí', swatch: '#EF4444', filter: 'hue-rotate(310deg) saturate(1.35)' },
  { id: 'esmeralda', name: 'Esmeralda', swatch: '#10B981', filter: 'hue-rotate(95deg) saturate(1.2)' },
  { id: 'dorado', name: 'Dorado', swatch: '#EAB308', filter: 'sepia(0.55) saturate(2.1) brightness(1.08)' },
  { id: 'sombra', name: 'Sombra', swatch: '#64748B', filter: 'saturate(0.35) contrast(1.25) brightness(0.92)' }
];

const AVATARS = [
  // Guerreros Ki (11)
  { id: 'kairo', name: 'Kairo', pack: 'ki', img: '/avatars/kairo.png', emoji: '⚡' },
  { id: 'vex', name: 'Vex', pack: 'ki', img: '/avatars/vex.png', emoji: '🔥' },
  { id: 'ren', name: 'Ren', pack: 'ki', img: '/avatars/ren.png', emoji: '🥋' },
  { id: 'mochi', name: 'Mochi', pack: 'ki', img: '/avatars/mochi.png', emoji: '🍬' },
  { id: 'kryo', name: 'Kryo', pack: 'ki', img: '/avatars/kryo.png', emoji: '❄️' },
  { id: 'biox', name: 'Bio-X', pack: 'ki', img: '/avatars/biox.png', emoji: '🪲' },
  { id: 'titan', name: 'Titán', pack: 'ki', img: '/avatars/titan.png', emoji: '💥' },
  { id: 'neko', name: 'Neko-Sama', pack: 'ki', img: '/avatars/neko.png', emoji: '🐱' },
  { id: 'aether', name: 'Aether', pack: 'ki', img: '/avatars/aether.png', emoji: '✨' },
  { id: 'mei', name: 'Mei', pack: 'ki', img: '/avatars/mei.png', emoji: '🪭' },
  { id: 'cyborg', name: 'Cyborg-18', pack: 'ki', img: '/avatars/cyborg.png', emoji: '🤖' },
  // Shinobis (4)
  { id: 'kaze', name: 'Kaze', pack: 'shinobi', img: '/avatars/kaze.png', emoji: '🌀' },
  { id: 'raiden', name: 'Raiden', pack: 'shinobi', img: '/avatars/raiden.png', emoji: '⚔️' },
  { id: 'hana', name: 'Hana', pack: 'shinobi', img: '/avatars/hana.png', emoji: '🌸' },
  { id: 'kuro', name: 'Kuro', pack: 'shinobi', img: '/avatars/kuro.png', emoji: '🥷' },
  // Criaturas (4)
  { id: 'chispi', name: 'Chispi', pack: 'criaturas', img: '/avatars/chispi.png', emoji: '⚡' },
  { id: 'pyro', name: 'Pyro', pack: 'criaturas', img: '/avatars/pyro.png', emoji: '🔥' },
  { id: 'aqua', name: 'Aqua', pack: 'criaturas', img: '/avatars/aqua.png', emoji: '💧' },
  { id: 'umbra', name: 'Umbra', pack: 'criaturas', img: '/avatars/umbra.png', emoji: '👻' },
  // Estelares (2)
  { id: 'luna', name: 'Luna', pack: 'estelares', img: '/avatars/luna.png', emoji: '🌙' },
  { id: 'solaria', name: 'Solaria', pack: 'estelares', img: '/avatars/solaria.png', emoji: '⭐' },
  // Caballeros (2)
  { id: 'pegaso', name: 'Pegaso', pack: 'caballeros', img: '/avatars/pegaso.png', emoji: '🛡️' },
  { id: 'aureo', name: 'Áureo', pack: 'caballeros', img: '/avatars/aureo.png', emoji: '👑' },
  // Héroes (1 -> próxima expansión a 16)
  { id: 'ironx', name: 'Iron-X', pack: 'heroes', img: '/avatars/ironx.png', emoji: '🦾' }
];

const ALL_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const DEFAULT_EXCLUDED_LETTERS = ['K', 'Ñ', 'Q', 'W', 'X', 'Y', 'Z'];

// Diccionario ligero para que los bots respondan en español de forma natural
const BOT_WORDS = {
  A: ['Ana', 'Andrea', 'Alonso', 'Aguilar', 'Argentina', 'Alemania', 'Armenia', 'Águila', 'Ardilla', 'Abeja', 'Arándano', 'Aguacate', 'Amarillo', 'Azul', 'Arepa', 'Arroz', 'Anillo', 'Avión', 'Árbol', 'Abogado', 'Actor', 'Avatar', 'Among Us'],
  B: ['Bruno', 'Beatriz', 'Benítez', 'Barranquilla', 'Bogotá', 'Brasil', 'Bélgica', 'Ballena', 'Búho', 'Burro', 'Banano', 'Brócoli', 'Blanco', 'Beige', 'Bandeja', 'Bolso', 'Bota', 'Bombero', 'Batman', 'Bad Bunny'],
  C: ['Carlos', 'Camila', 'Castro', 'Cali', 'Cartagena', 'Colombia', 'Canadá', 'Chile', 'Caballo', 'Cocodrilo', 'Conejo', 'Cereza', 'Coco', 'Cebolla', 'Celeste', 'Café', 'Cama', 'Computador', 'Ceviche', 'Carpintero', 'Crash'],
  D: ['Daniel', 'Diana', 'Díaz', 'Duitama', 'Dinamarca', 'Delfín', 'Dragón', 'Durazno', 'Dátil', 'Dorado', 'Dado', 'Disco', 'Dona', 'Doctor', 'Dentista', 'Deadpool', 'Dune'],
  E: ['Elena', 'Esteban', 'Escobar', 'España', 'Ecuador', 'Egipto', 'Elefante', 'Erizo', 'Espinaca', 'Esmeralda', 'Empanada', 'Espejo', 'Escoba', 'Enfermero', 'Eminem'],
  F: ['Felipe', 'Fernanda', 'Flores', 'Francia', 'Finlandia', 'Foca', 'Flamenco', 'Fresa', 'Frambuesa', 'Fucsia', 'Faro', 'Flauta', 'Frijoles', 'Fotógrafo', 'Fortnite', 'Flash'],
  G: ['Gabriel', 'Gabriela', 'Gómez', 'Guatemala', 'Grecia', 'Gato', 'Gorila', 'Gaviota', 'Guanábana', 'Guayaba', 'Gris', 'Guitarra', 'Gafas', 'Guacamole', 'God of War', 'Goku'],
  H: ['Héctor', 'Helena', 'Hernández', 'Honduras', 'Holanda', 'Hipopótamo', 'Halcón', 'Higo', 'Hongo', 'Habichuela', 'Hamburguesa', 'Helado', 'Hacha', 'Hilo', 'Harry Potter', 'Halo'],
  I: ['Iván', 'Isabel', 'Ibarra', 'Italia', 'India', 'Irlanda', 'Iguana', 'Impala', 'Higo', 'Índigo', 'Imán', 'Iglesia', 'Isla', 'Ingeniero', 'Iron Man'],
  J: ['Juan', 'Juliana', 'Jiménez', 'Japón', 'Jamaica', 'Jirafa', 'Jaguar', 'Jabalí', 'Jitomate', 'Jícama', 'Jade', 'Jarrón', 'Jaula', 'Jugo', 'Juez', 'Joker'],
  L: ['Lucas', 'Laura', 'López', 'Lima', 'Londres', 'Líbano', 'León', 'Lobo', 'Loro', 'Limón', 'Lulo', 'Lechuga', 'Lila', 'Lámpara', 'Libro', 'Lasaña', 'Link', 'Luigi'],
  M: ['Mateo', 'Mariana', 'Martínez', 'Medellín', 'Madrid', 'México', 'Marruecos', 'Mono', 'Mariposa', 'Murciélago', 'Mango', 'Manzana', 'Morado', 'Marrón', 'Mesa', 'Mochila', 'Milanesa', 'Médico', 'Mario', 'Minecraft'],
  N: ['Nicolás', 'Natalia', 'Navarro', 'Nicaragua', 'Noruega', 'Nutria', 'Narval', 'Naranja', 'Níspero', 'Negro', 'Naranja', 'Nevera', 'Nave', 'Nachos', 'Naruto', 'Netflix'],
  O: ['Óscar', 'Olivia', 'Ortega', 'Oaxaca', 'Omán', 'Oso', 'Oveja', 'Orca', 'Oliva', 'Ocre', 'Olla', 'Oreja', 'Omelette', 'Obrero', 'Overwatch'],
  P: ['Pablo', 'Paula', 'Pérez', 'París', 'Panamá', 'Perú', 'Portugal', 'Perro', 'Pingüino', 'Pantera', 'Piña', 'Papaya', 'Pera', 'Plata', 'Púrpura', 'Puerta', 'Pelota', 'Pizza', 'Paella', 'Piloto', 'Pikachu', 'Pac-Man'],
  R: ['Rafael', 'Rosa', 'Rodríguez', 'Roma', 'Rusia', 'Ratón', 'Rinoceronte', 'Rana', 'Rábano', 'Remolacha', 'Rojo', 'Rosado', 'Reloj', 'Rueda', 'Ramen', 'Ravioli', 'Roblox', 'Rihanna'],
  S: ['Santiago', 'Sofía', 'Sánchez', 'Sevilla', 'Suiza', 'Suecia', 'Serpiente', 'Sapo', 'Salmón', 'Sandía', 'Salmón', 'Silla', 'Sombrero', 'Sopa', 'Sushi', 'Soldado', 'Sonic', 'Spider-Man'],
  T: ['Tomás', 'Tatiana', 'Torres', 'Tunja', 'Turquía', 'Tailandia', 'Tigre', 'Tortuga', 'Tucán', 'Tomate', 'Toronja', 'Turquesa', 'Taza', 'Teclado', 'Tacos', 'Tamales', 'Tetris', 'Thor'],
  U: ['Ulises', 'Úrsula', 'Uribe', 'Uruguay', 'Ucrania', 'Urraca', 'Unicornio', 'Uva', 'Ultramar', 'Urna', 'Uniforme', 'Udon', 'Universo', 'Uber'],
  V: ['Valentina', 'Víctor', 'Vargas', 'Valencia', 'Venezuela', 'Vietnam', 'Vaca', 'Venado', 'Víbora', 'Vainilla', 'Verde', 'Violeta', 'Vaso', 'Ventana', 'Vino', 'Veterinario', 'Valorant', 'Venom']
};

module.exports = {
  CATEGORY_PRESETS,
  AVATARS,
  AVATAR_PACKS,
  AVATAR_VARIANTS,
  ALL_LETTERS,
  DEFAULT_EXCLUDED_LETTERS,
  BOT_WORDS
};
