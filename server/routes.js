const fs = require('fs');
const path = require('path');
const {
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
} = require('../data/presets');
const analytics = require('../data/analytics');
const { PUBLIC_DIR, MIME_TYPES, rooms } = require('./state');

function serveHtmlFile(res, filename) {
  const target = path.join(PUBLIC_DIR, filename);
  fs.readFile(target, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate'
    });
    res.end(content);
  });
}

function handleHttpRequest(req, res) {
  const urlPath = req.url.split('?')[0];

  if (urlPath === '/api/presets') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        suggestedCategories: SUGGESTED_CATEGORIES,
        defaultCategories: DEFAULT_CATEGORIES,
        drawDefaultCategories: DRAW_DEFAULT_CATEGORIES,
        drawSuggestedCategories: DRAW_SUGGESTED_CATEGORIES,
        avatars: AVATARS,
        avatarPacks: AVATAR_PACKS,
        avatarVariants: AVATAR_VARIANTS,
        allLetters: ALL_LETTERS,
        defaultExcludedLetters: DEFAULT_EXCLUDED_LETTERS,
        botWords: BOT_WORDS
      })
    );
    return;
  }

  if (urlPath === '/.well-known/assetlinks.json') {
    const pkg = process.env.ANDROID_PACKAGE_NAME || 'com.decjgroup.stopix';
    const rawFps = (process.env.ANDROID_SHA256_FINGERPRINT || '').trim();
    const fingerprints = rawFps
      ? rawFps.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    const payload = fingerprints.length
      ? [
          {
            relation: ['delegate_permission/common.handle_all_urls'],
            target: {
              namespace: 'android_app',
              package_name: pkg,
              sha256_cert_fingerprints: fingerprints
            }
          }
        ]
      : [];
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=300'
    });
    res.end(JSON.stringify(payload, null, 2));
    return;
  }

  if (urlPath === '/privacy') {
    serveHtmlFile(res, 'privacy.html');
    return;
  }

  if (urlPath === '/terms') {
    serveHtmlFile(res, 'terms.html');
    return;
  }

  if (urlPath === '/api/rooms') {
    const publicRooms = [];
    const privateRooms = [];
    for (const room of rooms.values()) {
      const maxPlayers = room.isPublic ? 10 : 20;
      const activePlayers = room.players.filter((p) => p.isBot || p.connected).length;
      if (activePlayers === 0 && !room.isOfficial) continue;
      const summary = {
        code: room.code,
        gameMode: room.gameMode || 'classic',
        name: room.roomName || `Sala de ${room.players[0]?.name || 'Jugador'}`,
        isPublic: !!room.isPublic,
        isOfficial: !!room.isOfficial,
        hasPin: !!room.pin,
        phase: room.phase,
        currentRound: room.currentRound || 0,
        totalRounds: room.rules.totalRounds,
        lobbyCountdown: room.phase === 'lobby' ? (room.lobbyCountdown ?? null) : null,
        playerCount: activePlayers,
        maxPlayers,
        categoriesCount: room.rules.categories.length,
        categories: room.rules.categories,
        categoriesPreview: room.rules.categories.slice(0, 4),
        roundTime: room.rules.roundTime,
        scoringMode: room.rules.scoringMode,
        validationMode: room.rules.validationMode,
        minToStop: room.rules.minToStop
      };
      if (room.isPublic) {
        publicRooms.push(summary);
      } else {
        privateRooms.push(summary);
      }
    }
    publicRooms.sort((a, b) => {
      if (a.isOfficial !== b.isOfficial) return a.isOfficial ? -1 : 1;
      return a.code.localeCompare(b.code);
    });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ rooms: publicRooms, publicRooms, privateRooms }));
    return;
  }

  if (urlPath === '/api/analytics') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache, no-store, must-revalidate'
    });
    res.end(JSON.stringify(analytics.getReport()));
    return;
  }

  if (urlPath === '/stats') {
    serveHtmlFile(res, 'stats.html');
    return;
  }

  if (urlPath === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  const filePath = path.join(PUBLIC_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (err2, indexContent) => {
          if (err2) {
            res.writeHead(500);
            res.end('Server Error');
          } else {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            res.end(indexContent);
          }
        });
      } else {
        res.writeHead(500);
        res.end('Server Error');
      }
      return;
    }

    const ext = path.extname(filePath);
    const headers = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream'
    };
    if (ext === '.html' || ext === '.css' || ext === '.js' || ext === '.json') {
      headers['Cache-Control'] = 'no-cache, no-store, must-revalidate';
    } else if (ext === '.png' || ext === '.svg' || ext === '.ico') {
      headers['Cache-Control'] = 'public, max-age=604800, immutable';
    }
    res.writeHead(200, headers);
    res.end(content);
  });
}

module.exports = { handleHttpRequest };
