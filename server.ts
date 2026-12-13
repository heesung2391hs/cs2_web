import express, { type Request, type Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface EsportsTeam {
  name: string;
  fullName: string;
  logo: string | null;
}

interface EsportsMatch {
  id: string;
  status: 'live' | 'upcoming' | 'recent';
  teamA: EsportsTeam;
  teamB: EsportsTeam;
  scoreA: number | null;
  scoreB: number | null;
  bestOf: string;
  tournament: string;
  tournamentUrl: string;
  isMajorOrHighlighted: boolean;
  timestamp: number;
  winner: 'A' | 'B' | null;
}

interface EsportsPayload {
  source: string;
  fetchedAt: number;
  liveCount: number;
  majorCount: number;
  liveAndUpcoming: EsportsMatch[];
  recent: EsportsMatch[];
}

interface PatchNoteItem {
  id: string;
  title: string;
  date: number;
  url: string;
  author: string;
  highlights: string[];
}

interface PatchNotesPayload {
  source: string;
  fetchedAt: number;
  notes: PatchNoteItem[];
}

const LIQUIPEDIA_API_URL =
  'https://liquipedia.net/counterstrike/api.php?action=parse&page=Liquipedia:Matches&prop=text&format=json';
const STEAM_NEWS_API_URL =
  'https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=730&count=5&feeds=steam_community_announcements&format=json';

let esportsCache: { data: EsportsPayload; expiresAt: number; lastFetchedAt: number } | null = null;
let patchNotesCache: { data: PatchNotesPayload; expiresAt: number; lastFetchedAt: number } | null = null;
let liquipediaRateLimitedUntil = 0;
let esportsInFlight: Promise<EsportsPayload> | null = null;
let patchNotesInFlight: Promise<PatchNotesPayload> | null = null;

async function readSnapshotJson<T>(fileName: string): Promise<T | null> {
  const candidates = [
    path.resolve(__dirname, 'public', 'data', fileName),
    path.resolve(__dirname, 'dist', 'data', fileName),
  ];
  for (const filePath of candidates) {
    try {
      const raw = await fs.readFile(filePath, 'utf8');
      return JSON.parse(raw) as T;
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function parseRetryAfterMs(headerVal: string | null, defaultMs = 300_000): number {
  if (!headerVal) return defaultMs;
  const seconds = Number(headerVal);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(Math.max(seconds * 1000, 60_000), 900_000);
  }
  const dateMs = Date.parse(headerVal);
  if (Number.isFinite(dateMs)) {
    return Math.min(Math.max(dateMs - Date.now(), 60_000), 900_000);
  }
  return defaultMs;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function normalizeLiquipediaUrl(url: string | undefined | null): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/')) return `https://liquipedia.net${url}`;
  return null;
}

function parseTickerOpponentBlock(oppClasses: string, blockHtml: string): { team: EsportsTeam; score: number | null; isWinner: boolean } {
  const isWinner = /\bwinner\b|match-info-header-winner/i.test(oppClasses + ' ' + blockHtml);

  const shortMatch = blockHtml.match(/<div class="team-shortname">([^<]*)<\/div>/i);
  const fullDivMatch = blockHtml.match(/<div class="team-name">([^<]*)<\/div>/i);
  const nameAnchorMatch = blockHtml.match(
    /<span class="name[^"]*"[^>]*>\s*(?:<a[^>]*title="([^"]*)"[^>]*>([^<]*)<\/a>|([^<]*))\s*<\/span>/i
  );

  const rawTitle = fullDivMatch?.[1] || nameAnchorMatch?.[1] || '';
  const cleanTitle = decodeHtmlEntities(rawTitle.replace(/\s*\(page does not exist\)\s*/i, ''));
  const shortName =
    decodeHtmlEntities(shortMatch?.[1] || nameAnchorMatch?.[2] || nameAnchorMatch?.[3] || '') || 'TBD';
  const fullName = cleanTitle || shortName;

  // Prefer darkmode team logo if present, otherwise standard icon
  const darkLogoMatch = blockHtml.match(
    /<span class="[^"]*team-template-darkmode[^"]*"[^>]*>[\s\S]*?<img[^>]*src="([^"]+)"/i
  );
  const anyLogoMatch = blockHtml.match(
    /<span class="[^"]*team-template-image-icon[^"]*"[^>]*>[\s\S]*?<img[^>]*src="([^"]+)"/i
  );
  const rawLogo = darkLogoMatch?.[1] || anyLogoMatch?.[1] || null;
  const logo = normalizeLiquipediaUrl(rawLogo);

  const scoreMatch = blockHtml.match(/<div>(\d+)<\/div>\s*(?:<\/div>\s*)*$/i);
  const score = scoreMatch ? Number(scoreMatch[1]) : null;

  return {
    team: { name: shortName, fullName, logo },
    score: Number.isFinite(score) ? score : null,
    isWinner,
  };
}

function parseOpponentBlock(blockHtml: string): { team: EsportsTeam; isWinner: boolean } {
  const parsed = parseTickerOpponentBlock('', blockHtml);
  return { team: parsed.team, isWinner: parsed.isWinner };
}

function parseMatchTickerCards(
  sectionHtml: string,
  sectionType: 'upcoming' | 'recent',
  nowSec: number
): EsportsMatch[] {
  const normalizedHtml = sectionHtml.replace(/&#95;/g, '_');
  const cards = normalizedHtml.split(/<div class="match-ticker-card"[^>]*>/i).slice(1);
  const matches: EsportsMatch[] = [];

  for (let i = 0; i < cards.length; i++) {
    const block = cards[i];

    const timerMatch = block.match(/<span class="timer-object([^"]*)"[^>]*data-timestamp="(\d+)"/i);
    if (!timerMatch) continue;
    const timerClasses = timerMatch[1] || '';
    const timestamp = Number(timerMatch[2]);
    if (!Number.isFinite(timestamp)) continue;

    const isFinishedAttr = /data-finished="finished"/i.test(block) || /timer-object-datetime-only/i.test(timerClasses);

    const opponentMatches = [
      ...block.matchAll(
        /<div class="match-ticker-card__opponent(?!s)([^"]*)">([\s\S]*?)(?=<div class="match-ticker-card__opponent(?!s)|<div class="match-ticker-card-tournament|<div class="match-info-links"|$)/gi
      ),
    ];
    if (opponentMatches.length < 2) continue;

    const leftOpp = parseTickerOpponentBlock(opponentMatches[0][1], opponentMatches[0][2]);
    const rightOpp = parseTickerOpponentBlock(opponentMatches[1][1], opponentMatches[1][2]);

    const headerStageMatch = block.match(/<div class="match-ticker-card__header">[\s\S]*?<div>([^<]+)<\/div>/i);
    const rawHeaderText = decodeHtmlEntities(headerStageMatch?.[1] || 'Bo3');
    const boExtract = rawHeaderText.match(/\b(Bo\d+)\b/i);
    const bestOf = boExtract ? boExtract[1] : rawHeaderText;

    const isHighlighted = /tournament-highlighted-bg/i.test(block);
    const tourneyMatch = block.match(
      /<span class="match-ticker-card-tournament-name">\s*<a[^>]*href="([^"]*)"[^>]*>(?:<span>)?([^<]+)(?:<\/span>)?<\/a>/i
    );
    const tournament = decodeHtmlEntities(tourneyMatch?.[2] || 'CS2 Tournament');
    const tournamentUrl =
      normalizeLiquipediaUrl(tourneyMatch?.[1]) || 'https://liquipedia.net/counterstrike/Liquipedia:Matches';

    const isMajorOrHighlighted =
      isHighlighted || /\b(major|blast|iem|esl|pgl|esports world cup)\b/i.test(tournament);

    let status: 'live' | 'upcoming' | 'recent' = sectionType === 'recent' ? 'recent' : 'upcoming';
    if (sectionType === 'upcoming' && !isFinishedAttr) {
      const elapsedSec = nowSec - timestamp;
      if ((leftOpp.score !== null && rightOpp.score !== null) || (elapsedSec >= 0 && elapsedSec < 5 * 3600)) {
        status = 'live';
      }
    }

    const winner: 'A' | 'B' | null =
      leftOpp.isWinner ? 'A' : rightOpp.isWinner ? 'B' : null;

    matches.push({
      id: `${timestamp}-${leftOpp.team.name}-${rightOpp.team.name}-${i}`,
      status,
      teamA: leftOpp.team,
      teamB: rightOpp.team,
      scoreA: leftOpp.score,
      scoreB: rightOpp.score,
      bestOf,
      tournament,
      tournamentUrl,
      isMajorOrHighlighted,
      timestamp,
      winner,
    });
  }

  return matches;
}

function parseMatchInfoBlocks(
  sectionHtml: string,
  sectionType: 'upcoming' | 'recent',
  nowSec: number
): EsportsMatch[] {
  const tickerMatches = parseMatchTickerCards(sectionHtml, sectionType, nowSec);
  if (tickerMatches.length > 0) {
    return tickerMatches;
  }

  const blocks = sectionHtml.split('<div class="match-info"').slice(1);
  const matches: EsportsMatch[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];

    // Timestamp & finished flag
    const timerMatch = block.match(/<span class="timer-object([^"]*)"[^>]*data-timestamp="(\d+)"/i);
    if (!timerMatch) continue;
    const timerClasses = timerMatch[1] || '';
    const timestamp = Number(timerMatch[2]);
    if (!Number.isFinite(timestamp)) continue;

    const isFinishedAttr = /data-finished="finished"/i.test(block) || /timer-object-datetime-only/i.test(timerClasses);

    // Split left and right opponent blocks
    const opponentMatches = [
      ...block.matchAll(
        /<div class="match-info-header-opponent([^"]*)">([\s\S]*?)(?=<div class="match-info-header-scoreholder">|<div class="match-info-header-opponent|<div class="match-info-tournament)/gi
      ),
    ];
    if (opponentMatches.length < 2) continue;

    const leftOpp = parseOpponentBlock(opponentMatches[0][1] + '">' + opponentMatches[0][2]);
    const rightOpp = parseOpponentBlock(opponentMatches[1][1] + '">' + opponentMatches[1][2]);

    // Scoreholder
    const upperMatch = block.match(/<span class="match-info-header-scoreholder-upper">([\s\S]*?)<\/span>\s*<span class="match-info-header-scoreholder-lower">/i);
    const upperHtml = upperMatch?.[1] || '';
    const scoreMatches = [...upperHtml.matchAll(/<span class="match-info-header-scoreholder-score[^"]*">(\d+)<\/span>/gi)];
    const scoreA = scoreMatches.length >= 2 ? Number(scoreMatches[0][1]) : null;
    const scoreB = scoreMatches.length >= 2 ? Number(scoreMatches[1][1]) : null;

    const lowerMatch = block.match(/<span class="match-info-header-scoreholder-lower">\(([^)]+)\)<\/span>/i);
    const bestOf = decodeHtmlEntities(lowerMatch?.[1] || 'Bo3');

    // Tournament info
    const isHighlighted = /tournament-highlighted-bg/i.test(block);
    const tourneyMatch = block.match(
      /<span class="match-info-tournament-name">\s*<a[^>]*href="([^"]*)"[^>]*>(?:<span>)?([^<]+)(?:<\/span>)?<\/a>/i
    );
    const tournament = decodeHtmlEntities(tourneyMatch?.[2] || 'CS2 Tournament');
    const tournamentUrl =
      normalizeLiquipediaUrl(tourneyMatch?.[1]) || 'https://liquipedia.net/counterstrike/Liquipedia:Matches';

    const isMajorOrHighlighted =
      isHighlighted || /\b(major|blast|iem|esl|pgl|esports world cup)\b/i.test(tournament);

    // Status determination
    let status: 'live' | 'upcoming' | 'recent' = sectionType === 'recent' ? 'recent' : 'upcoming';
    if (sectionType === 'upcoming' && !isFinishedAttr) {
      const elapsedSec = nowSec - timestamp;
      if ((scoreA !== null && scoreB !== null) || (elapsedSec >= 0 && elapsedSec < 5 * 3600)) {
        status = 'live';
      }
    }

    const winner: 'A' | 'B' | null =
      leftOpp.isWinner ? 'A' : rightOpp.isWinner ? 'B' : null;

    matches.push({
      id: `${timestamp}-${leftOpp.team.name}-${rightOpp.team.name}-${i}`,
      status,
      teamA: leftOpp.team,
      teamB: rightOpp.team,
      scoreA,
      scoreB,
      bestOf,
      tournament,
      tournamentUrl,
      isMajorOrHighlighted,
      timestamp,
      winner,
    });
  }

  return matches;
}

async function getEsportsFallback(reason: string): Promise<EsportsPayload> {
  if (esportsCache) {
    return esportsCache.data;
  }
  const snapshot = await readSnapshotJson<EsportsPayload>('esports.json');
  if (snapshot) {
    const now = Date.now();
    esportsCache = {
      data: snapshot,
      expiresAt: Math.max(now + 120_000, liquipediaRateLimitedUntil),
      lastFetchedAt: now,
    };
    return snapshot;
  }
  throw new Error(reason);
}

async function fetchLiquipediaMatches(forceRefresh = false): Promise<EsportsPayload> {
  const now = Date.now();
  if (esportsCache) {
    if (!forceRefresh && now < esportsCache.expiresAt) {
      return esportsCache.data;
    }
    // Enforce a 45-second cooldown on manual refresh to respect Liquipedia rate limits
    if (forceRefresh && now - esportsCache.lastFetchedAt < 45_000) {
      return esportsCache.data;
    }
  }

  if (now < liquipediaRateLimitedUntil) {
    return getEsportsFallback('Liquipedia rate limit cooldown active');
  }

  if (esportsInFlight) {
    return esportsInFlight;
  }

  esportsInFlight = (async (): Promise<EsportsPayload> => {
    try {
      const res = await fetch(LIQUIPEDIA_API_URL, {
        headers: {
          'User-Agent': 'CS2TacticalHub/1.0 (https://counter-strike.net)',
          Accept: 'application/json',
          'Accept-Encoding': 'gzip',
        },
      });

      if (!res.ok) {
        if (res.status === 429) {
          const backoffMs = parseRetryAfterMs(res.headers.get('retry-after'), 300_000);
          liquipediaRateLimitedUntil = Date.now() + backoffMs;
          console.warn(`Liquipedia HTTP 429 received; serving cached/snapshot feed for ${Math.round(backoffMs / 1000)}s.`);
        } else {
          console.warn(`Liquipedia HTTP ${res.status}; falling back to cached/snapshot feed.`);
        }
        return await getEsportsFallback(`Liquipedia HTTP ${res.status}`);
      }

      const json = (await res.json()) as { parse?: { text?: { '*': string } } };
      const html = json?.parse?.text?.['*'];
      if (!html) {
        return await getEsportsFallback('Invalid Liquipedia payload');
      }

      const recentMarkerIdx = html.indexOf('data-toggle-area-content="2"');
      const upcomingHtml = recentMarkerIdx > 0 ? html.slice(0, recentMarkerIdx) : html;
      const recentHtml = recentMarkerIdx > 0 ? html.slice(recentMarkerIdx) : '';

      const fetchedAt = Date.now();
      const nowSec = Math.floor(fetchedAt / 1000);
      const parsedUpcoming = parseMatchInfoBlocks(upcomingHtml, 'upcoming', nowSec);
      const parsedRecent = parseMatchInfoBlocks(recentHtml, 'recent', nowSec);

      // Sort live first, then major/S-tier, then chronological timestamp
      const liveAndUpcoming = [...parsedUpcoming].sort((a, b) => {
        if (a.status !== b.status) {
          return a.status === 'live' ? -1 : 1;
        }
        if (a.isMajorOrHighlighted !== b.isMajorOrHighlighted) {
          return a.isMajorOrHighlighted ? -1 : 1;
        }
        return a.timestamp - b.timestamp;
      });

      // Recent matches sorted newest first, keeping Major/S-tier visible cleanly
      const recent = [...parsedRecent].sort((a, b) => b.timestamp - a.timestamp);

      const liveCount = liveAndUpcoming.filter((m) => m.status === 'live').length;
      const majorCount = [...liveAndUpcoming, ...recent].filter((m) => m.isMajorOrHighlighted).length;

      const payload: EsportsPayload = {
        source: 'Liquipedia Counter-Strike 2',
        fetchedAt,
        liveCount,
        majorCount,
        liveAndUpcoming: liveAndUpcoming.slice(0, 16),
        recent: recent.slice(0, 16),
      };

      liquipediaRateLimitedUntil = 0;
      esportsCache = {
        data: payload,
        expiresAt: fetchedAt + 180_000,
        lastFetchedAt: fetchedAt,
      };

      return payload;
    } catch (err) {
      console.warn('Liquipedia fetch failed; serving cached/snapshot feed:', err instanceof Error ? err.message : err);
      return await getEsportsFallback(err instanceof Error ? err.message : 'Liquipedia fetch error');
    } finally {
      esportsInFlight = null;
    }
  })();

  return esportsInFlight;
}

function cleanSteamBbCode(raw: string): string[] {
  const normalized = raw
    .replace(/\\\[/g, '[')
    .replace(/\\\]/g, ']')
    .replace(/\[url=[^\]]*\](.*?)\[\/url\]/gi, '$1')
    .replace(/\[b\](.*?)\[\/b\]/gi, '$1')
    .replace(/\[i\](.*?)\[\/i\]/gi, '$1')
    .replace(/\[\/?(?:list|p|h1|h2|h3|code|quote|img|\*)[^\]]*\]/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\r/g, '');

  const lines = normalized
    .split('\n')
    .map((line) => decodeHtmlEntities(line).replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0);

  const highlights: string[] = [];
  for (const line of lines) {
    const cleaned = line.replace(/^•\s*/, '').trim();
    if (!cleaned) continue;
    if (/^\[.*\]$/.test(cleaned)) {
      highlights.push(cleaned);
    } else if (cleaned.length > 4) {
      highlights.push(cleaned);
    }
    if (highlights.length >= 4) break;
  }

  return highlights;
}

async function getPatchNotesFallback(reason: string): Promise<PatchNotesPayload> {
  if (patchNotesCache) {
    return patchNotesCache.data;
  }
  const snapshot = await readSnapshotJson<PatchNotesPayload>('patch-notes.json');
  if (snapshot) {
    const now = Date.now();
    patchNotesCache = {
      data: snapshot,
      expiresAt: now + 120_000,
      lastFetchedAt: now,
    };
    return snapshot;
  }
  throw new Error(reason);
}

async function fetchSteamPatchNotes(): Promise<PatchNotesPayload> {
  const now = Date.now();
  if (patchNotesCache && now < patchNotesCache.expiresAt) {
    return patchNotesCache.data;
  }

  if (patchNotesInFlight) {
    return patchNotesInFlight;
  }

  patchNotesInFlight = (async (): Promise<PatchNotesPayload> => {
    try {
      const res = await fetch(STEAM_NEWS_API_URL);
      if (!res.ok) {
        console.warn(`Steam News HTTP ${res.status}; falling back to cached/snapshot notes.`);
        return await getPatchNotesFallback(`Steam News HTTP ${res.status}`);
      }

      const json = (await res.json()) as {
        appnews?: {
          newsitems?: Array<{
            gid: string;
            title: string;
            url: string;
            author: string;
            contents: string;
            date: number;
          }>;
        };
      };

      const items = json?.appnews?.newsitems || [];
      const fetchedAt = Date.now();
      const notes: PatchNoteItem[] = items.slice(0, 4).map((item) => ({
        id: item.gid,
        title: item.title,
        date: item.date,
        url: item.url,
        author: item.author || 'Valve',
        highlights: cleanSteamBbCode(item.contents || ''),
      }));

      const payload: PatchNotesPayload = {
        source: 'Steam Official Announcements (AppID 730)',
        fetchedAt,
        notes,
      };

      patchNotesCache = {
        data: payload,
        expiresAt: fetchedAt + 300_000,
        lastFetchedAt: fetchedAt,
      };

      return payload;
    } catch (err) {
      console.warn('Steam News fetch failed; serving cached/snapshot notes:', err instanceof Error ? err.message : err);
      return await getPatchNotesFallback(err instanceof Error ? err.message : 'Steam News fetch error');
    } finally {
      patchNotesInFlight = null;
    }
  })();

  return patchNotesInFlight;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.get('/api/esports', async (req: Request, res: Response) => {
    try {
      const forceRefresh = req.query.refresh === '1';
      const data = await fetchLiquipediaMatches(forceRefresh);
      res.json(data);
    } catch (err) {
      console.error('Failed to fetch Liquipedia matches:', err);
      res.status(502).json({
        error: 'Liquipedia 실시간 경기 데이터를 불러오지 못했습니다.',
      });
    }
  });

  app.get('/api/patch-notes', async (_req: Request, res: Response) => {
    try {
      const data = await fetchSteamPatchNotes();
      res.json(data);
    } catch (err) {
      console.error('Failed to fetch Steam CS2 patch notes:', err);
      res.status(502).json({
        error: 'Steam 공식 패치노트를 불러오지 못했습니다.',
      });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`CS2 Hub server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
