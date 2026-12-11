/**
 * Shared Subtitle Normalization, Watermark Stripping & Cross-Language Speech-Timing Alignment
 * Used by /api/extract (server-side ranking + autoOffsetSec) and /api/hls-proxy (clean VTT delivery).
 */
import zlib from 'node:zlib';

const SUB_CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const WATERMARK_CUE_REGEX =
  /\b(indoxxi|idfl|subscene\.com|opensubtitles\.org|yifysubtitles|lebah\s*ganteng|pein\s*akatsuki|kresna|sleepy_?boy|drafeir|mie\s*(?:goreng\s*)?cakalang|galank87|battosai212|dennyhajime|fuj69film|diterjemahkan\s*oleh|terjemahan\s*subtitel|subtitles?\s*(?:by|presented\s*by|oleh)|subbed\s*by|resync\s*by|sync\s*(?:and|&)\s*corrected\s*by|iklan(?:kan)?\s*produk|dukung\s*kami|support\s*dengan\s*like|anggota\s*vip|follow\s*(?:ig|instagram|twitter|tiktok))\b/i;

const LITERAL_TERM_FIXES = [
  [/\bManusia\s+Besi\b/gi, 'Iron Man'],
  [/\bSi\s+Mata\s+Elang\b/g, 'Hawkeye'],
  [/\bMata\s+Elang\b/g, 'Hawkeye'],
  [/\bJanda\s+Hitam\b/gi, 'Black Widow'],
  [/\bKapten\s+Amerika\b/gi, 'Captain America'],
  [/\bManusia\s+Semut\b/gi, 'Ant-Man'],
  [/\bManusia\s+Laba-?Laba\b/gi, 'Spider-Man'],
  [/\bPenyihir\s+Merah\b/gi, 'Scarlet Witch'],
  [/\bTentara\s+Musim\s+Dingin\b/gi, 'Winter Soldier'],
  [/\bMesin\s+Perang\b/gi, 'War Machine'],
  [/\bDokter\s+Aneh\b/gi, 'Doctor Strange'],
  [/\b(?:Macan\s+Kumbang|Panther\s+Hitam)\b/gi, 'Black Panther'],
  [/\bKsatria\s+Bulan\b/gi, 'Moon Knight'],
  [/\bPengawal\s+Galaksi\b/gi, 'Guardians of the Galaxy'],
  [/\bSaus\s+Mostar\b/gi, 'Saus Mustard'],
  [/\bMostar\b/g, 'Mustard'],
  [/\bmostar\b/g, 'mustard'],
];

export function normalizeIndonesianCueText(text) {
  let out = String(text || '');
  for (const [pattern, replacement] of LITERAL_TERM_FIXES) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function decodeSubtitleBuffer(buf) {
  if (!buf || buf.length === 0) return '';
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return buf.subarray(2).toString('utf16le');
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    const swapped = Buffer.allocUnsafe(buf.length - 2);
    for (let i = 2; i + 1 < buf.length; i += 2) {
      swapped[i - 2] = buf[i + 1];
      swapped[i - 1] = buf[i];
    }
    return swapped.toString('utf16le');
  }
  return buf.toString('utf8');
}

export function extractSubFromZipBuffer(buf) {
  if (!buf || buf.length < 22) return null;
  let offset = 0;
  while (offset + 30 <= buf.length) {
    if (buf.readUInt32LE(offset) !== 0x04034b50) break;
    const flags = buf.readUInt16LE(offset + 6);
    const method = buf.readUInt16LE(offset + 8);
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    if ((flags & 0x08) !== 0 || compSize === 0xffffffff) break;
    const fileName = buf.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
    const dataStart = offset + 30 + nameLen + extraLen;
    if (dataStart + compSize > buf.length) break;
    const rawData = buf.subarray(dataStart, dataStart + compSize);
    if (/\.(vtt|srt)$/i.test(fileName) && !/__MACOSX/i.test(fileName)) {
      const out = method === 0 ? rawData : method === 8 ? zlib.inflateRawSync(rawData) : null;
      if (out) return { fileName, text: decodeSubtitleBuffer(out) };
    }
    offset = dataStart + compSize;
  }

  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
    if (buf.readUInt32LE(i) !== 0x06054b50) continue;
    let cdOff = buf.readUInt32LE(i + 16);
    const total = buf.readUInt16LE(i + 10);
    for (let e = 0; e < total && cdOff + 46 <= buf.length; e++) {
      if (buf.readUInt32LE(cdOff) !== 0x02014b50) break;
      const method = buf.readUInt16LE(cdOff + 10);
      const compSize = buf.readUInt32LE(cdOff + 20);
      const nameLen = buf.readUInt16LE(cdOff + 28);
      const extraLen = buf.readUInt16LE(cdOff + 30);
      const commentLen = buf.readUInt16LE(cdOff + 32);
      const localOff = buf.readUInt32LE(cdOff + 42);
      const fileName = buf.subarray(cdOff + 46, cdOff + 46 + nameLen).toString('utf8');
      if (/\.(vtt|srt)$/i.test(fileName) && !/__MACOSX/i.test(fileName) && localOff + 30 <= buf.length) {
        const lNameLen = buf.readUInt16LE(localOff + 26);
        const lExtraLen = buf.readUInt16LE(localOff + 28);
        const dataStart = localOff + 30 + lNameLen + lExtraLen;
        if (dataStart + compSize <= buf.length) {
          const rawData = buf.subarray(dataStart, dataStart + compSize);
          const out = method === 0 ? rawData : method === 8 ? zlib.inflateRawSync(rawData) : null;
          if (out) return { fileName, text: decodeSubtitleBuffer(out) };
        }
      }
      cdOff += 46 + nameLen + extraLen + commentLen;
    }
    break;
  }
  return null;
}

function parseTimestampSec(raw) {
  const clean = String(raw || '').trim().replace(',', '.');
  const m = clean.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?$/);
  if (!m) return null;
  const h = m[1] ? parseInt(m[1], 10) : 0;
  const min = parseInt(m[2], 10);
  const sec = parseInt(m[3], 10);
  const ms = m[4] ? parseInt(m[4].padEnd(3, '0'), 10) : 0;
  return h * 3600 + min * 60 + sec + ms / 1000;
}

export function stripWatermarksToVtt(rawText) {
  const normalized = String(rawText || '')
    .replace(/^\uFEFF/, '')
    .replace(/ï»¿/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');

  const lines = normalized.split('\n');
  const cleanCues = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i].trim();
    if (line.includes('-->')) {
      const arrowIdx = line.indexOf('-->');
      const startSec = parseTimestampSec(line.slice(0, arrowIdx));
      const endToken = line.slice(arrowIdx + 3).trim().split(/\s+/)[0];
      const endSec = parseTimestampSec(endToken);
      i += 1;
      const body = [];
      while (i < lines.length && lines[i].trim() !== '') {
        body.push(lines[i].trim());
        i += 1;
      }
      const joined = normalizeIndonesianCueText(body.join('\n').trim());
      const plain = joined.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (
        startSec !== null &&
        endSec !== null &&
        endSec > startSec &&
        plain &&
        !WATERMARK_CUE_REGEX.test(plain)
      ) {
        cleanCues.push(`${line}\n${joined}`);
      }
    } else {
      i += 1;
    }
  }

  if (cleanCues.length === 0) {
    return normalized.trimStart().startsWith('WEBVTT') ? normalized : `WEBVTT\n\n${normalized}`;
  }
  return `WEBVTT\n\n${cleanCues.join('\n\n')}\n`;
}

export function parseCueIntervals(vttText) {
  const intervals = [];
  const lines = String(vttText || '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.includes('-->')) continue;
    const arrowIdx = line.indexOf('-->');
    const a = parseTimestampSec(line.slice(0, arrowIdx));
    const b = parseTimestampSec(line.slice(arrowIdx + 3).trim().split(/\s+/)[0]);
    if (a !== null && b !== null && b > a && b - a < 18) {
      intervals.push([a, b]);
    }
  }
  return intervals;
}

export function computeSpeechAlignment(idCues, enCues) {
  if (!Array.isArray(idCues) || !Array.isArray(enCues) || idCues.length < 40 || enCues.length < 40) {
    return { bestShiftSec: 0, bestIoU: 0, zeroIoU: 0 };
  }
  const maxSec = Math.max(idCues[idCues.length - 1][1], enCues[enCues.length - 1][1]);
  const bins = Math.min(44000, Math.ceil(maxSec * 2) + 120);
  if (bins < 200) return { bestShiftSec: 0, bestIoU: 0, zeroIoU: 0 };

  const idArr = new Uint8Array(bins);
  const enArr = new Uint8Array(bins);
  for (const [a, b] of idCues) {
    if (a < 40) continue;
    const s = Math.max(0, Math.floor(a * 2));
    const e = Math.min(bins - 1, Math.ceil(b * 2));
    for (let i = s; i <= e; i++) idArr[i] = 1;
  }
  for (const [a, b] of enCues) {
    if (a < 40) continue;
    const s = Math.max(0, Math.floor(a * 2));
    const e = Math.min(bins - 1, Math.ceil(b * 2));
    for (let i = s; i <= e; i++) enArr[i] = 1;
  }

  const evalShift = (sb, step) => {
    let inter = 0;
    let union = 0;
    const start = Math.max(80, -sb);
    const end = Math.min(bins - 80, bins - sb);
    for (let i = start; i < end; i += step) {
      const a = idArr[i];
      const b = enArr[i + sb];
      if (a | b) {
        union += 1;
        if (a & b) inter += 1;
      }
    }
    return union > 0 ? inter / union : 0;
  };

  let bestSb = 0;
  let bestIoU = evalShift(0, 2);
  for (let sb = -60; sb <= 60; sb++) {
    const sc = evalShift(sb, 3);
    if (sc > bestIoU) {
      bestIoU = sc;
      bestSb = sb;
    }
  }

  let refinedSb = bestSb;
  let refinedIoU = evalShift(bestSb, 1);
  const zeroIoU = evalShift(0, 1);
  for (let sb = Math.max(-60, bestSb - 3); sb <= Math.min(60, bestSb + 3); sb++) {
    const sc = evalShift(sb, 1);
    if (sc > refinedIoU) {
      refinedIoU = sc;
      refinedSb = sb;
    }
  }

  return {
    bestShiftSec: refinedSb / 2,
    bestIoU: refinedIoU,
    zeroIoU,
  };
}

async function fetchCleanSubtitleIntervals(rawUrl, referer = '') {
  try {
    const res = await fetch(rawUrl, {
      headers: {
        'User-Agent': SUB_CHROME_UA,
        ...(referer ? { Referer: referer } : {}),
      },
      signal: AbortSignal.timeout(3200),
    });
    if (!res.ok) return null;
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    let rawText = '';
    if (/\.zip(\?|$)/i.test(rawUrl) || ct.includes('zip')) {
      const ab = await res.arrayBuffer();
      if (ab.byteLength > 2 * 1024 * 1024) return null;
      const extracted = extractSubFromZipBuffer(Buffer.from(ab));
      rawText = extracted?.text || '';
    } else {
      rawText = await res.text();
    }
    if (!rawText) return null;
    const vtt = stripWatermarksToVtt(rawText);
    return parseCueIntervals(vtt);
  } catch {
    return null;
  }
}

/**
 * Downloads top Indonesian candidates + English reference track on the server,
 * rejects mis-tagged / clip tracks (IoU < 0.35 or < 35 cues), ranks by speech alignment IoU,
 * and annotates autoOffsetSec on each track so Web & Mobile are synced immediately.
 */
export async function verifyAndRankSubtitles(rawSubs) {
  if (!Array.isArray(rawSubs) || rawSubs.length === 0) return [];
  const indoList = rawSubs.filter((s) => s.lang === 'id').slice(0, 5);
  const engRef = rawSubs.find((s) => s.lang === 'en');
  const otherList = rawSubs.filter((s) => s.lang !== 'id');
  if (indoList.length === 0 || !engRef?.url) return rawSubs;

  const [enCues, ...indoCuesList] = await Promise.all([
    fetchCleanSubtitleIntervals(engRef.url, engRef.referer || ''),
    ...indoList.map((s) => fetchCleanSubtitleIntervals(s.url, s.referer || '')),
  ]);

  if (!enCues || enCues.length < 40) return rawSubs;

  const scored = [];
  for (let i = 0; i < indoList.length; i++) {
    const sub = indoList[i];
    const cues = indoCuesList[i];
    if (!cues) {
      scored.push({ sub: { ...sub, autoOffsetSec: 0 }, iou: 0.45, idx: i });
      continue;
    }
    if (cues.length < 35) continue; // Drop partial trailer/clip tracks
    const align = computeSpeechAlignment(cues, enCues);
    if (align.bestIoU < 0.35) continue; // Drop completely wrong movie/episode tracks

    const needsShift =
      Math.abs(align.bestShiftSec) >= 0.5 &&
      align.bestIoU >= 0.65 &&
      align.bestIoU - align.zeroIoU >= 0.025;
    const autoOffsetSec = needsShift ? Math.round(align.bestShiftSec * 10) / 10 : 0;
    scored.push({
      sub: { ...sub, autoOffsetSec },
      iou: align.bestIoU,
      idx: i,
    });
  }

  if (scored.length === 0) return rawSubs;

  scored.sort((a, b) => (Math.abs(b.iou - a.iou) > 0.01 ? b.iou - a.iou : a.idx - b.idx));
  const rankedIndo = scored.map((x) => x.sub);
  return [...rankedIndo, ...otherList];
}
