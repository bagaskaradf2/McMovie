const VIDROCK_HEX_KEY = '7f3e9c2a8b5d1f4e6a9c3b7d2e5f8a1c4b6d9e2f5a8c1b4d7e9f2a5c8b1d4e7f';
let cachedCryptoKey = null;

async function getVidrockKey() {
  if (cachedCryptoKey) return cachedCryptoKey;
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;
  const raw = new Uint8Array(VIDROCK_HEX_KEY.length / 2);
  for (let i = 0; i < raw.length; i += 1) {
    raw[i] = parseInt(VIDROCK_HEX_KEY.slice(i * 2, i * 2 + 2), 16);
  }
  cachedCryptoKey = await window.crypto.subtle.importKey(
    'raw',
    raw.buffer,
    { name: 'AES-GCM' },
    false,
    ['decrypt']
  );
  return cachedCryptoKey;
}

function decodeBase64Url(str) {
  let b64 = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const bin = window.atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function decryptVidrockUrlClient(rawUrl) {
  const bytes = decodeBase64Url(rawUrl);
  if (bytes.length < 28) throw new Error('Ciphertext too short');
  const key = await getVidrockKey();
  if (!key) throw new Error('WebCrypto unavailable');
  const iv = bytes.slice(0, 12);
  const data = bytes.slice(12);
  const plain = await window.crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
  return new TextDecoder().decode(plain);
}

/**
 * Direct CORS-enabled native HLS fallback executed in-browser when serverless datacenter IPs are throttled.
 * Zero iframes and zero external redirects; streams load straight inside CinemaPlayer (hls.js).
 */
export async function fetchVidrockClientStreams(tmdbId, type = 'movie', season = 1, episode = 1, signal) {
  const cleanId = String(tmdbId || '').trim();
  if (!/^\d{1,10}$/.test(cleanId)) return [];
  if (typeof window === 'undefined' || !window.crypto?.subtle) return [];

  try {
    const endpoint =
      type === 'tv'
        ? `https://vidrock.net/api/tv/${cleanId}/${season}/${episode}`
        : `https://vidrock.net/api/movie/${cleanId}`;

    const res = await fetch(endpoint, {
      cache: 'no-store',
      signal: signal || AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const payload = await res.json();
    if (!payload || typeof payload !== 'object') return [];

    const candidates = [];
    const srvRank = { Lyra: 140, Elara: 136, Astra: 132, Nova: 130, Vega: 126 };

    for (const [srv, entry] of Object.entries(payload)) {
      if (!entry || typeof entry !== 'object' || !entry.url) continue;
      let decoded = '';
      try {
        decoded = await decryptVidrockUrlClient(entry.url);
      } catch {
        continue;
      }
      if (!decoded.startsWith('http') || /cdn2\.ngcloud\.app/i.test(decoded)) continue;
      const lang = String(entry.language || 'Original').trim();
      const isRegionalDub = /\b(hindi|tamil|telugu|malayalam|kannada|bengali|punjabi|marathi)\b/i.test(lang);
      candidates.push({
        srv,
        url: decoded,
        type: entry.type === 'mp4' && !decoded.includes('.m3u8') ? 'mp4' : 'hls',
        lang,
        isRegionalDub,
        rank: srvRank[srv] || 120,
      });
    }

    candidates.sort((a, b) => {
      if (a.isRegionalDub !== b.isRegionalDub) return a.isRegionalDub ? 1 : -1;
      return b.rank - a.rank;
    });

    const verified = await Promise.all(
      candidates.slice(0, 6).map(async (c, idx) => {
        try {
          const checkRes = await fetch(c.url, {
            method: c.type === 'mp4' ? 'HEAD' : 'GET',
            signal: AbortSignal.timeout(4000),
          });
          if (!checkRes.ok) return null;
          if (c.type === 'hls') {
            const text = await checkRes.text();
            if (!text.trimStart().startsWith('#EXTM3U')) return null;
          }
          return {
            id: `vidrock_client_${c.srv.toLowerCase()}_${idx}`,
            label: `Global ${c.srv} (${c.lang})`,
            url: c.url,
            proxyUrl: '',
            preferProxy: false,
            type: c.type,
            provider: 'vidrock',
            providerLabel: `Global ${c.srv}`,
            host: `vidrock_${c.srv.toLowerCase()}`,
          };
        } catch {
          return null;
        }
      })
    );

    return verified.filter(Boolean);
  } catch {
    return [];
  }
}
