export interface ClientEsportsTeam {
  name: string;
  fullName: string;
  logo: string | null;
}

export interface ClientEsportsMatch {
  id: string;
  status: 'live' | 'upcoming' | 'recent';
  teamA: ClientEsportsTeam;
  teamB: ClientEsportsTeam;
  scoreA: number | null;
  scoreB: number | null;
  bestOf: string;
  tournament: string;
  tournamentUrl: string;
  isMajorOrHighlighted: boolean;
  timestamp: number;
  winner: 'A' | 'B' | null;
}

export interface ClientEsportsPayload {
  source: string;
  fetchedAt: number;
  liveCount: number;
  majorCount: number;
  liveAndUpcoming: ClientEsportsMatch[];
  recent: ClientEsportsMatch[];
}

export function parseLiquipediaHtmlClient(rawHtml: string): ClientEsportsPayload {
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  const sec1 = doc.querySelector('[data-toggle-area-content="1"]') || doc.body;
  const sec2 = doc.querySelector('[data-toggle-area-content="2"]');
  const nowSec = Math.floor(Date.now() / 1000);

  function parseSection(root: Element | null, type: 'upcoming' | 'recent'): ClientEsportsMatch[] {
    if (!root) return [];
    const tickerCards = [...root.querySelectorAll('.match-ticker-card')];
    const blocks = tickerCards.length > 0 ? tickerCards : [...root.querySelectorAll('.match-info')];
    const isTicker = tickerCards.length > 0;

    return blocks
      .map((el, idx): ClientEsportsMatch | null => {
        const timer = el.querySelector('.timer-object');
        if (!timer) return null;
        const timestamp = Number(timer.getAttribute('data-timestamp'));
        if (!Number.isFinite(timestamp)) return null;

        const isFinished =
          timer.getAttribute('data-finished') === 'finished' ||
          timer.classList.contains('timer-object-datetime-only');

        const opps = isTicker
          ? el.querySelectorAll('.match-ticker-card__opponent')
          : el.querySelectorAll('.match-info-header-opponent');
        if (opps.length < 2) return null;

        const readOpp = (oppEl: Element) => {
          const shortName = oppEl.querySelector('.team-shortname')?.textContent?.trim();
          const fullDivName = oppEl.querySelector('.team-name')?.textContent?.trim();
          const anchor = oppEl.querySelector('.name a, a');
          const name = (
            shortName ||
            oppEl.querySelector('.name')?.textContent ||
            'TBD'
          ).trim();
          const fullName = (fullDivName || anchor?.getAttribute('title') || name)
            .replace(/\s*\(page does not exist\)\s*/i, '')
            .trim();

          const img =
            oppEl.querySelector('.team-template-darkmode img') ||
            oppEl.querySelector('.team-template-image-icon img') ||
            oppEl.querySelector('img');
          let logo = img?.getAttribute('src') || null;
          if (logo && logo.startsWith('/')) logo = `https://liquipedia.net${logo}`;

          const scoreDiv = isTicker ? oppEl.querySelector(':scope > div:last-child') : null;
          const scoreText = scoreDiv?.textContent?.trim() || '';
          const parsedScore = /^\d+$/.test(scoreText) ? Number(scoreText) : null;
          const isWinner =
            oppEl.className.includes('winner') ||
            Boolean(oppEl.querySelector('.match-info-header-winner'));

          return { name, fullName, logo, score: parsedScore, isWinner };
        };

        const teamA = readOpp(opps[0]);
        const teamB = readOpp(opps[1]);

        let scoreA = teamA.score;
        let scoreB = teamB.score;
        if (!isTicker) {
          const scoreEls = el.querySelectorAll('.match-info-header-scoreholder-score');
          scoreA = scoreEls.length >= 2 ? Number(scoreEls[0].textContent?.trim()) : null;
          scoreB = scoreEls.length >= 2 ? Number(scoreEls[1].textContent?.trim()) : null;
        }

        const rawBo = isTicker
          ? el.querySelector('.match-ticker-card__header > div')?.textContent || 'Bo3'
          : el.querySelector('.match-info-header-scoreholder-lower')?.textContent || '(Bo3)';
        const boMatch = rawBo.match(/\b(Bo\d+)\b/i);
        const bestOf = (boMatch ? boMatch[1] : rawBo.replace(/[()]/g, '')).trim();

        const tourneyAnchor = el.querySelector(
          '.match-ticker-card-tournament-name a, .match-info-tournament-name a'
        );
        const tournament = (tourneyAnchor?.textContent || 'CS2 Tournament').trim();
        let tournamentUrl = tourneyAnchor?.getAttribute('href') || '/counterstrike/Liquipedia:Matches';
        if (tournamentUrl.startsWith('/')) {
          tournamentUrl = `https://liquipedia.net${tournamentUrl}`;
        }

        const isMajorOrHighlighted =
          Boolean(el.querySelector('.tournament-highlighted-bg')) ||
          /\b(major|blast|iem|esl|pgl|esports world cup)\b/i.test(tournament);

        let status: 'live' | 'upcoming' | 'recent' = type === 'recent' ? 'recent' : 'upcoming';
        if (
          type === 'upcoming' &&
          !isFinished &&
          ((scoreA !== null && scoreB !== null) || (nowSec - timestamp >= 0 && nowSec - timestamp < 5 * 3600))
        ) {
          status = 'live';
        }

        const winner: 'A' | 'B' | null = teamA.isWinner ? 'A' : teamB.isWinner ? 'B' : null;

        return {
          id: `${timestamp}-${teamA.name}-${teamB.name}-${idx}`,
          status,
          teamA: { name: teamA.name, fullName: teamA.fullName, logo: teamA.logo },
          teamB: { name: teamB.name, fullName: teamB.fullName, logo: teamB.logo },
          scoreA: Number.isFinite(scoreA) ? scoreA : null,
          scoreB: Number.isFinite(scoreB) ? scoreB : null,
          bestOf,
          tournament,
          tournamentUrl,
          isMajorOrHighlighted,
          timestamp,
          winner,
        };
      })
      .filter((m): m is ClientEsportsMatch => m !== null);
  }

  const liveAndUpcoming = parseSection(sec1, 'upcoming').sort((a, b) => {
    if (a.status !== b.status) return a.status === 'live' ? -1 : 1;
    if (a.isMajorOrHighlighted !== b.isMajorOrHighlighted) return a.isMajorOrHighlighted ? -1 : 1;
    return a.timestamp - b.timestamp;
  });
  const recent = parseSection(sec2, 'recent').sort((a, b) => b.timestamp - a.timestamp);

  return {
    source: 'Liquipedia Counter-Strike 2',
    fetchedAt: Date.now(),
    liveCount: liveAndUpcoming.filter((m) => m.status === 'live').length,
    majorCount: [...liveAndUpcoming, ...recent].filter((m) => m.isMajorOrHighlighted).length,
    liveAndUpcoming: liveAndUpcoming.slice(0, 16),
    recent: recent.slice(0, 16),
  };
}
