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

const AVATARS = [
  { id: 'rex', name: 'Rex', color: '#F59E0B', emoji: '🦖' },
  { id: 'neko', name: 'Neko', color: '#EC4899', emoji: '🐱' },
  { id: 'astro', name: 'Astro', color: '#0EA5E9', emoji: '🚀' },
  { id: 'chispa', name: 'Chispa', color: '#EF4444', emoji: '🦊' },
  { id: 'lobo', name: 'Lobo', color: '#10B981', emoji: '🐺' },
  { id: 'buho', name: 'Búho', color: '#F97316', emoji: '🦉' },
  { id: 'pixel', name: 'Píxel', color: '#06B6D4', emoji: '👾' },
  { id: 'rayo', name: 'Rayo', color: '#EAB308', emoji: '⚡' }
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
  ALL_LETTERS,
  DEFAULT_EXCLUDED_LETTERS,
  BOT_WORDS
};
