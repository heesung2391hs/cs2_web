import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outDir = path.resolve(__dirname, '..', 'public', 'data');

const LIQUIPEDIA_API_URL =
  'https://liquipedia.net/counterstrike/api.php?action=parse&page=Liquipedia:Matches&prop=text&format=json';
const STEAM_NEWS_API_URL =
  'https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=730&count=5&feeds=steam_community_announcements&format=json';

function decodeHtmlEntities(input) {
  return String(input || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function normalizeLiquipediaUrl(url) {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/')) return `https://liquipedia.net${url}`;
  return null;
}

function parseTickerOpponentBlock(oppClasses, blockHtml) {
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

function parseMatchTickerCards(sectionHtml, sectionType, nowSec) {
  const normalizedHtml = sectionHtml.replace(/&#95;/g, '_');
  const cards = normalizedHtml.split(/<div class="match-ticker-card"[^>]*>/i).slice(1);
  const matches = [];

  for (let i = 0; i < cards.length; i++) {
    const block = cards[i];
    const timerMatch = block.match(/<span class="timer-object([^"]*)"[^>]*data-timestamp="(\d+)"/i);
    if (!timerMatch) continue;
    const timerClasses = timerMatch[1] || '';
    const timestamp = Number(timerMatch[2]);
    if (!Number.isFinite(timestamp)) continue;

    const isFinishedAttr =
      /data-finished="finished"/i.test(block) || /timer-object-datetime-only/i.test(timerClasses);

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

    let status = sectionType === 'recent' ? 'recent' : 'upcoming';
    if (sectionType === 'upcoming' && !isFinishedAttr) {
      const elapsedSec = nowSec - timestamp;
      if ((leftOpp.score !== null && rightOpp.score !== null) || (elapsedSec >= 0 && elapsedSec < 5 * 3600)) {
        status = 'live';
      }
    }

    const winner = leftOpp.isWinner ? 'A' : rightOpp.isWinner ? 'B' : null;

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

function parseOpponentBlock(blockHtml) {
  const parsed = parseTickerOpponentBlock('', blockHtml);
  return { team: parsed.team, isWinner: parsed.isWinner };
}

function parseMatchInfoBlocks(sectionHtml, sectionType, nowSec) {
  const tickerMatches = parseMatchTickerCards(sectionHtml, sectionType, nowSec);
  if (tickerMatches.length > 0) {
    return tickerMatches;
  }

  const blocks = sectionHtml.split('<div class="match-info"').slice(1);
  const matches = [];

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const timerMatch = block.match(/<span class="timer-object([^"]*)"[^>]*data-timestamp="(\d+)"/i);
    if (!timerMatch) continue;
    const timerClasses = timerMatch[1] || '';
    const timestamp = Number(timerMatch[2]);
    if (!Number.isFinite(timestamp)) continue;

    const isFinishedAttr =
      /data-finished="finished"/i.test(block) || /timer-object-datetime-only/i.test(timerClasses);

    const opponentMatches = [
      ...block.matchAll(
        /<div class="match-info-header-opponent([^"]*)">([\s\S]*?)(?=<div class="match-info-header-scoreholder">|<div class="match-info-header-opponent|<div class="match-info-tournament)/gi
      ),
    ];
    if (opponentMatches.length < 2) continue;

    const leftOpp = parseOpponentBlock(opponentMatches[0][1] + '">' + opponentMatches[0][2]);
    const rightOpp = parseOpponentBlock(opponentMatches[1][1] + '">' + opponentMatches[1][2]);

    const upperMatch = block.match(
      /<span class="match-info-header-scoreholder-upper">([\s\S]*?)<\/span>\s*<span class="match-info-header-scoreholder-lower">/i
    );
    const upperHtml = upperMatch?.[1] || '';
    const scoreMatches = [
      ...upperHtml.matchAll(/<span class="match-info-header-scoreholder-score[^"]*">(\d+)<\/span>/gi),
    ];
    const scoreA = scoreMatches.length >= 2 ? Number(scoreMatches[0][1]) : null;
    const scoreB = scoreMatches.length >= 2 ? Number(scoreMatches[1][1]) : null;

    const lowerMatch = block.match(/<span class="match-info-header-scoreholder-lower">\(([^)]+)\)<\/span>/i);
    const bestOf = decodeHtmlEntities(lowerMatch?.[1] || 'Bo3');

    const isHighlighted = /tournament-highlighted-bg/i.test(block);
    const tourneyMatch = block.match(
      /<span class="match-info-tournament-name">\s*<a[^>]*href="([^"]*)"[^>]*>(?:<span>)?([^<]+)(?:<\/span>)?<\/a>/i
    );
    const tournament = decodeHtmlEntities(tourneyMatch?.[2] || 'CS2 Tournament');
    const tournamentUrl =
      normalizeLiquipediaUrl(tourneyMatch?.[1]) || 'https://liquipedia.net/counterstrike/Liquipedia:Matches';

    const isMajorOrHighlighted =
      isHighlighted || /\b(major|blast|iem|esl|pgl|esports world cup)\b/i.test(tournament);

    let status = sectionType === 'recent' ? 'recent' : 'upcoming';
    if (sectionType === 'upcoming' && !isFinishedAttr) {
      const elapsedSec = nowSec - timestamp;
      if ((scoreA !== null && scoreB !== null) || (elapsedSec >= 0 && elapsedSec < 5 * 3600)) {
        status = 'live';
      }
    }

    const winner = leftOpp.isWinner ? 'A' : rightOpp.isWinner ? 'B' : null;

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

function cleanSteamBbCode(raw) {
  const normalized = String(raw || '')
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

  const highlights = [];
  for (const line of lines) {
    const cleaned = line.replace(/^•\s*/, '').trim();
    if (!cleaned) continue;
    if (/^\[.*\]$/.test(cleaned) || cleaned.length > 4) {
      highlights.push(cleaned);
    }
    if (highlights.length >= 4) break;
  }
  return highlights;
}

async function fetchEsports() {
  const res = await fetch(LIQUIPEDIA_API_URL, {
    headers: {
      'User-Agent': 'CS2TacticalHub/1.0 (https://counter-strike.net)',
      'Accept-Encoding': 'gzip',
    },
  });
  if (!res.ok) throw new Error(`Liquipedia HTTP ${res.status}`);
  const json = await res.json();
  const html = json?.parse?.text?.['*'];
  if (!html) throw new Error('Invalid Liquipedia payload');

  const recentMarkerIdx = html.indexOf('data-toggle-area-content="2"');
  const upcomingHtml = recentMarkerIdx > 0 ? html.slice(0, recentMarkerIdx) : html;
  const recentHtml = recentMarkerIdx > 0 ? html.slice(recentMarkerIdx) : '';

  const now = Date.now();
  const nowSec = Math.floor(now / 1000);
  const parsedUpcoming = parseMatchInfoBlocks(upcomingHtml, 'upcoming', nowSec);
  const parsedRecent = parseMatchInfoBlocks(recentHtml, 'recent', nowSec);

  const liveAndUpcoming = [...parsedUpcoming].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'live' ? -1 : 1;
    if (a.isMajorOrHighlighted !== b.isMajorOrHighlighted) return a.isMajorOrHighlighted ? -1 : 1;
    return a.timestamp - b.timestamp;
  });
  const recent = [...parsedRecent].sort((a, b) => b.timestamp - a.timestamp);

  return {
    source: 'Liquipedia Counter-Strike 2',
    fetchedAt: now,
    liveCount: liveAndUpcoming.filter((m) => m.status === 'live').length,
    majorCount: [...liveAndUpcoming, ...recent].filter((m) => m.isMajorOrHighlighted).length,
    liveAndUpcoming: liveAndUpcoming.slice(0, 16),
    recent: recent.slice(0, 16),
  };
}

async function fetchPatchNotes() {
  const res = await fetch(STEAM_NEWS_API_URL);
  if (!res.ok) throw new Error(`Steam News HTTP ${res.status}`);
  const json = await res.json();
  const items = json?.appnews?.newsitems || [];
  const notes = items.slice(0, 4).map((item) => ({
    id: item.gid,
    title: item.title,
    date: item.date,
    url: item.url,
    author: item.author || 'Valve',
    highlights: cleanSteamBbCode(item.contents || ''),
  }));
  return {
    source: 'Steam Official Announcements (AppID 730)',
    fetchedAt: Date.now(),
    notes,
  };
}

async function main() {
  await fs.mkdir(outDir, { recursive: true });

  try {
    const esports = await fetchEsports();
    await fs.writeFile(path.join(outDir, 'esports.json'), JSON.stringify(esports, null, 2));
    console.log(
      `Saved public/data/esports.json (${esports.liveAndUpcoming.length} upcoming/live, ${esports.recent.length} recent)`
    );
  } catch (err) {
    console.warn('Warning: Could not refresh esports.json:', err.message);
  }

  try {
    const patchNotes = await fetchPatchNotes();
    await fs.writeFile(path.join(outDir, 'patch-notes.json'), JSON.stringify(patchNotes, null, 2));
    console.log(`Saved public/data/patch-notes.json (${patchNotes.notes.length} notes)`);
  } catch (err) {
    console.warn('Warning: Could not refresh patch-notes.json:', err.message);
  }
}

main();
