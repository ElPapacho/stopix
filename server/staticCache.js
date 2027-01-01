// =========================================================
// STOPIX — High-Speed Static Asset & JSON Compression Cache
// Pre-compresses text assets in RAM (Brotli + Gzip) with ETags
// and smart Cache-Control so mobile/desktop loads are instant.
// =========================================================
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const COMPRESSIBLE_EXTS = new Set(['.html', '.css', '.js', '.json', '.svg', '.txt', '.xml']);
const IMMUTABLE_BINARY_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.ico', '.woff2']);

// In-memory cache: filePath -> { raw, br, gz, etag, contentType, ext, size }
const fileCache = new Map();
const MAX_CACHED_FILE_BYTES = 1024 * 1024; // 1 MB per file safety cap

function computeEtag(buf) {
  return '"' + crypto.createHash('sha1').update(buf).digest('base64url').slice(0, 16) + '"';
}

function pickEncoding(req) {
  const accept = String(req.headers['accept-encoding'] || '').toLowerCase();
  if (accept.includes('br')) return 'br';
  if (accept.includes('gzip')) return 'gzip';
  return 'identity';
}

function buildEntry(buf, ext, mimeTypes) {
  const compressible = COMPRESSIBLE_EXTS.has(ext) && buf.length >= 256;
  return {
    raw: buf,
    br: compressible
      ? zlib.brotliCompressSync(buf, {
          params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 }
        })
      : null,
    gz: compressible ? zlib.gzipSync(buf, { level: 6 }) : null,
    etag: computeEtag(buf),
    contentType: mimeTypes[ext] || 'application/octet-stream',
    ext
  };
}

function getCacheControl(reqUrl, ext, basename) {
  // Never immutably cache the Service Worker or manifest
  if (basename === 'sw.js' || basename === 'manifest.json' || ext === '.html') {
    return 'no-cache, must-revalidate';
  }
  // Versioned CSS/JS (?v=NN) can be cached immutably for 1 year
  if ((ext === '.css' || ext === '.js') && reqUrl.includes('?v=')) {
    return 'public, max-age=31536000, immutable';
  }
  // Static images/icons/fonts
  if (IMMUTABLE_BINARY_EXTS.has(ext) || ext === '.svg') {
    return reqUrl.includes('?v=')
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=2592000, stale-while-revalidate=86400';
  }
  // Unversioned JS ES module imports (validated quickly via ETag)
  if (ext === '.css' || ext === '.js' || ext === '.json') {
    return 'public, max-age=300, stale-while-revalidate=86400';
  }
  return 'public, max-age=3600';
}

function sendEntry(req, res, entry, cacheControl) {
  if (req.headers['if-none-match'] === entry.etag) {
    res.writeHead(304, {
      ETag: entry.etag,
      'Cache-Control': cacheControl,
      Vary: 'Accept-Encoding'
    });
    res.end();
    return;
  }

  const enc = pickEncoding(req);
  const headers = {
    'Content-Type': entry.contentType,
    ETag: entry.etag,
    'Cache-Control': cacheControl,
    Vary: 'Accept-Encoding'
  };

  let body = entry.raw;
  if (enc === 'br' && entry.br) {
    headers['Content-Encoding'] = 'br';
    body = entry.br;
  } else if (enc === 'gzip' && entry.gz) {
    headers['Content-Encoding'] = 'gzip';
    body = entry.gz;
  }

  headers['Content-Length'] = body.length;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
  } else {
    res.end(body);
  }
}

function serveStaticFile(req, res, filePath, mimeTypes, fallbackIndexPath = null) {
  const cached = fileCache.get(filePath);
  const basename = path.basename(filePath);
  const ext = path.extname(filePath).toLowerCase();

  if (cached) {
    const cc = getCacheControl(req.url || '', cached.ext, basename);
    sendEntry(req, res, cached, cc);
    return;
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT' && fallbackIndexPath && fallbackIndexPath !== filePath) {
        serveStaticFile(req, res, fallbackIndexPath, mimeTypes, null);
        return;
      }
      res.writeHead(err.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(err.code === 'ENOENT' ? 'Not found' : 'Server Error');
      return;
    }

    const entry = buildEntry(content, ext, mimeTypes);
    if (content.length <= MAX_CACHED_FILE_BYTES) {
      fileCache.set(filePath, entry);
    }
    const cc = getCacheControl(req.url || '', ext, basename);
    sendEntry(req, res, entry, cc);
  });
}

// Pre-build a compressed JSON payload once (ideal for /api/presets)
function createCachedJsonEntry(obj) {
  const raw = Buffer.from(JSON.stringify(obj), 'utf8');
  return buildEntry(raw, '.json', { '.json': 'application/json; charset=utf-8' });
}

function sendCompressedJson(req, res, obj, cacheControl = 'no-cache, must-revalidate') {
  const raw = Buffer.from(JSON.stringify(obj), 'utf8');
  const enc = pickEncoding(req);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': cacheControl,
    Vary: 'Accept-Encoding'
  };

  let body = raw;
  if (raw.length >= 512) {
    if (enc === 'br') {
      headers['Content-Encoding'] = 'br';
      body = zlib.brotliCompressSync(raw, {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 }
      });
    } else if (enc === 'gzip') {
      headers['Content-Encoding'] = 'gzip';
      body = zlib.gzipSync(raw, { level: 5 });
    }
  }

  headers['Content-Length'] = body.length;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
  } else {
    res.end(body);
  }
}

module.exports = {
  serveStaticFile,
  createCachedJsonEntry,
  sendEntry,
  sendCompressedJson
};
