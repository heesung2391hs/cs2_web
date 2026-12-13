import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Cpu, 
  ShieldCheck, 
  Download, 
  ExternalLink,
  Radio,
  Box,
  Compass, 
  CheckCircle2, 
  BarChart3, 
  Crosshair,
  Bomb,
  RefreshCw,
  Trophy,
  AlertTriangle,
  Clock
} from 'lucide-react';
import { soundEngine } from '../utils/audio';
import {
  CPU_OPTIONS,
  GPU_OPTIONS,
  RAM_OPTIONS,
  PRESET_OPTIONS,
  estimateCs2Performance,
} from '../utils/hardwareBenchmark';
import { parseLiquipediaHtmlClient } from '../utils/liquipediaClientParser';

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

interface EsportsData {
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

interface PatchNotesData {
  source: string;
  fetchedAt: number;
  notes: PatchNoteItem[];
}

function formatKstDateTime(unixSec: number): string {
  try {
    return new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(unixSec * 1000));
  } catch {
    return '-';
  }
}

function formatKstDateOnly(unixSec: number): string {
  try {
    return new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(unixSec * 1000));
  } catch {
    return '-';
  }
}

function formatRelativeMatchTime(match: EsportsMatch): string {
  if (match.status === 'live') return 'LIVE 진행 중';
  if (match.status === 'recent') return '경기 종료';
  const diffMin = Math.round((match.timestamp * 1000 - Date.now()) / 60000);
  if (diffMin <= 0) return '곧 시작';
  if (diffMin < 60) return `${diffMin}분 후`;
  const diffHour = Math.round(diffMin / 60);
  if (diffHour < 48) return `${diffHour}시간 후`;
  const diffDay = Math.round(diffHour / 24);
  return `${diffDay}일 후`;
}

const TeamBadge: React.FC<{ team: EsportsTeam; align?: 'left' | 'right' }> = ({ team, align = 'left' }) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [team.logo]);

  const initials = team.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || 'TBD';

  const logoEl =
    team.logo && !imgError ? (
      <img
        src={team.logo}
        alt={team.fullName}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-6 h-6 object-contain rounded bg-[#090B10] p-0.5 border border-white/[0.1] shrink-0"
      />
    ) : (
      <span className="w-6 h-6 rounded bg-[#090B10] border border-white/[0.1] text-xs sm:text-[9px] font-mono font-bold text-gray-300 flex items-center justify-center shrink-0">
        {initials}
      </span>
    );

  return (
    <div
      className={`flex items-center gap-1.5 min-w-0 ${align === 'right' ? 'flex-row-reverse text-right' : 'text-left'}`}
      title={team.fullName}
    >
      {logoEl}
      <span className="truncate font-bold font-display text-base text-white">{team.name}</span>
    </div>
  );
};

const BASE_URL = import.meta.env.BASE_URL;

const MAP_RADAR_IMAGES: Record<'dust2' | 'mirage' | 'inferno' | 'nuke', string> = {
  dust2: `${BASE_URL}maps/de_dust2_radar.png`,
  mirage: `${BASE_URL}maps/de_mirage_radar.png`,
  inferno: `${BASE_URL}maps/de_inferno_radar.png`,
  nuke: `${BASE_URL}maps/de_nuke_radar.png`,
};

// Map callout data calibrated to official 1:1 CS2 radar minimaps
const MAP_CALLOUTS = {
  dust2: [
    { name: 'A Long', x: 86, y: 48, tip: '교전 거리 최장 구역, 초탄 헤드샷 및 AWP 대치 유리' },
    { name: 'Catwalk (숏)', x: 64, y: 31, tip: 'A 사이트 진입 전 연막 차단 및 계단 플래시 필수' },
    { name: 'Mid Doors', x: 47, y: 40, tip: '미드 더블 도어 초반 AWP 픽 주의 구역' },
    { name: 'B Site', x: 20, y: 15, tip: '좁은 터널 진입로와 윈도우 리테이크 경계' },
  ],
  mirage: [
    { name: 'Mid Window', x: 37, y: 46, tip: '스폰 직후 정글/윈도우 연막탄 투척 1순위' },
    { name: 'A Palace', x: 75, y: 76, tip: '고지대 2층 수직 앵글 및 램프와 동시 압박' },
    { name: 'A Ramp', x: 67, y: 65, tip: 'T 진영 A 사이트 주요 러시 및 CT/정글 연막 라인업' },
    { name: 'B Apartments', x: 42, y: 19, tip: '근거리 교전 및 B 사이트 쇼트 연계 진입' },
  ],
  inferno: [
    { name: 'Banana', x: 45, y: 47, tip: '화염병·고폭 수류탄 전초전이 가장 치열한 핵심 통로' },
    { name: 'Apartments', x: 83, y: 60, tip: '보일러/발코니 연계로 A 사이트 2층 장악' },
    { name: 'A Site (Pit)', x: 81, y: 74, tip: '헤드 온리 수비 앵글 및 리테이크 저지 포지션' },
    { name: 'B Site', x: 48, y: 22, tip: 'CT/관짝 연막 차단 후 진입 용이' },
  ],
  nuke: [
    { name: 'Ramp', x: 56, y: 35, tip: 'B 사이트 직행 경사로, 빠른 회전 차단' },
    { name: 'A Site', x: 57, y: 51, tip: '사일로/허트 중심의 수직 다층 교전 구역' },
    { name: 'Outside (Yard)', x: 56, y: 70, tip: '장거리 AWP 견제 및 2~3중 연막벽 전개 필요' },
    { name: 'Secret', x: 71, y: 67, tip: '야드 돌파 후 지하 B 사이트 기습 루트' },
  ],
};

export const BentoGrid: React.FC = () => {
  // Block 1: Smoke canvas & Subtick visualizer
  const smokeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const smokeCanvasSize = useRef<{ width: number; height: number; dpr: number }>({ width: 360, height: 244, dpr: 1 });
  const subtickCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const subtickCanvasSize = useRef<{ width: number; height: number; dpr: number }>({ width: 360, height: 176, dpr: 1 });
  const [subtickMode, setSubtickMode] = useState<'compare' | 'subtick' | '64tick'>('compare');
  const [subtickOffsetMs, setSubtickOffsetMs] = useState<number>(9.4);
  const subtickCycleStartRef = useRef<number>(performance.now());
  const subtickFlashRef = useRef<number>(0);
  const smokeHoles = useRef<{ x: number; y: number; radius: number; life: number }[]>([]);

  // Block 2: Live Liquipedia Esports Hub
  const [esportsData, setEsportsData] = useState<EsportsData | null>(null);
  const [esportsLoading, setEsportsLoading] = useState<boolean>(true);
  const [esportsError, setEsportsError] = useState<string | null>(null);
  const [esportsTab, setEsportsTab] = useState<'upcoming' | 'recent'>('upcoming');
  const [majorOnly, setMajorOnly] = useState<boolean>(false);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [userMatchPicks, setUserMatchPicks] = useState<Record<string, 'A' | 'B'>>({});

  // Block 4: Maps callouts
  const [selectedMap, setSelectedMap] = useState<'dust2' | 'mirage' | 'inferno' | 'nuke'>('dust2');
  const [activeCallout, setActiveCallout] = useState<string>('A Long');

  // Block 5: Hardware benchmark (Default: i5-10400F + RTX 3060 + 16GB = 120 FPS)
  const [cpuTier, setCpuTier] = useState<string>('i5_10th');
  const [gpuTier, setGpuTier] = useState<string>('rtx3060');
  const [ramTier, setRamTier] = useState<string>('16gb');
  const [presetTier, setPresetTier] = useState<string>('1080p_high');

  // Block 6: Real Steam Valve Release Notes
  const [patchNotes, setPatchNotes] = useState<PatchNotesData | null>(null);
  const [patchLoading, setPatchLoading] = useState<boolean>(true);
  const [patchError, setPatchError] = useState<string | null>(null);

  const loadEsports = useCallback(async (forceRefresh = false) => {
    setEsportsLoading(true);
    setEsportsError(null);
    try {
      let loaded: EsportsData | null = null;

      try {
        const res = await fetch(forceRefresh ? '/api/esports?refresh=1' : '/api/esports');
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          loaded = (await res.json()) as EsportsData;
        }
      } catch {
        // Static hosting (GitHub Pages) has no /api backend; try direct CORS or snapshot below
      }

      if (!loaded) {
        try {
          const lqRes = await fetch(
            'https://liquipedia.net/counterstrike/api.php?action=parse&page=Liquipedia:Matches&prop=text&format=json&origin=*'
          );
          if (lqRes.ok) {
            const lqJson = (await lqRes.json()) as { parse?: { text?: { '*': string } } };
            const html = lqJson?.parse?.text?.['*'];
            if (html) {
              const parsed = parseLiquipediaHtmlClient(html);
              if (parsed.liveAndUpcoming.length > 0 || parsed.recent.length > 0) {
                loaded = parsed;
              }
            }
          }
        } catch {
          // Fall back to static snapshot bundled for GitHub Pages
        }
      }

      if (!loaded) {
        const snapRes = await fetch(`${BASE_URL}data/esports.json`);
        if (snapRes.ok) {
          loaded = (await snapRes.json()) as EsportsData;
        }
      }

      if (!loaded) {
        throw new Error('경기 데이터를 불러오지 못했습니다.');
      }
      setEsportsData(loaded);
    } catch (err) {
      setEsportsError(err instanceof Error ? err.message : 'Liquipedia 연결 실패');
    } finally {
      setEsportsLoading(false);
    }
  }, []);

  const loadPatchNotes = useCallback(async () => {
    setPatchLoading(true);
    setPatchError(null);
    try {
      let loaded: PatchNotesData | null = null;

      try {
        const res = await fetch('/api/patch-notes');
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/json')) {
          loaded = (await res.json()) as PatchNotesData;
        }
      } catch {
        // Static hosting fallback below
      }

      if (!loaded) {
        const snapRes = await fetch(`${BASE_URL}data/patch-notes.json`);
        if (snapRes.ok) {
          loaded = (await snapRes.json()) as PatchNotesData;
        }
      }

      if (!loaded) {
        throw new Error('Steam 패치노트를 불러오지 못했습니다.');
      }
      setPatchNotes(loaded);
    } catch (err) {
      setPatchError(err instanceof Error ? err.message : 'Steam 피드 연결 실패');
    } finally {
      setPatchLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEsports(false);
    loadPatchNotes();
  }, [loadEsports, loadPatchNotes]);

  // Interactive Dynamic Smoke WebGL-like Canvas Simulation
  useEffect(() => {
    const canvas = smokeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncSmokeSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      smokeCanvasSize.current = { width, height, dpr };
    };

    syncSmokeSize();
    const observer = new ResizeObserver(syncSmokeSize);
    observer.observe(canvas);

    let animId: number;

    const renderSmoke = () => {
      const { width: w, height: h, dpr } = smokeCanvasSize.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Dark background
      ctx.fillStyle = '#0B0E14';
      ctx.fillRect(0, 0, w, h);

      // Background scene (a tactical corridor)
      ctx.fillStyle = '#181E2E';
      ctx.fillRect(20, 20, w - 40, h - 40);
      ctx.strokeStyle = '#28324A';
      ctx.strokeRect(20, 20, w - 40, h - 40);

      // Target enemy behind smoke
      ctx.beginPath();
      ctx.arc(w / 2, h / 2 - 10, 18, 0, Math.PI * 2);
      ctx.fillStyle = '#FF9900';
      ctx.fill();
      ctx.fillRect(w / 2 - 12, h / 2 + 10, 24, 40);

      // Volumetric Smoke Layer
      ctx.save();
      ctx.fillStyle = 'rgba(70, 78, 95, 0.94)';
      ctx.fillRect(0, 0, w, h);

      // Puncture holes created by user cursor or HE grenade
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = smokeHoles.current.length - 1; i >= 0; i--) {
        const hole = smokeHoles.current[i];
        ctx.beginPath();
        ctx.arc(hole.x, hole.y, hole.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(0, 0, 0, ${hole.life})`;
        ctx.fill();

        hole.life -= 0.012; // Smoke slowly recovers / fills back in
        if (hole.life <= 0) {
          smokeHoles.current.splice(i, 1);
        }
      }
      ctx.restore();

      // Smoke swirl overlay
      ctx.fillStyle = 'rgba(100, 115, 140, 0.15)';
      ctx.beginPath();
      ctx.arc(w * 0.4, h * 0.5, 90, 0, Math.PI * 2);
      ctx.fill();

      animId = requestAnimationFrame(renderSmoke);
    };

    animId = requestAnimationFrame(renderSmoke);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(animId);
    };
  }, []);

  const handleSmokeInteraction = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = smokeCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const { width, height } = smokeCanvasSize.current;
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * width;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * height;

    smokeHoles.current.push({
      x,
      y,
      radius: 42,
      life: 1,
    });
    soundEngine.playAK47Shot();
  };

  const handleGrenadeClear = () => {
    const { width, height } = smokeCanvasSize.current;
    smokeHoles.current.push({
      x: width / 2,
      y: height / 2,
      radius: 120,
      life: 1.5,
    });
    soundEngine.playAK47Shot();
  };

  // Sub-Tick vs 64-Tick Dual-Track Moving Target Comparison
  useEffect(() => {
    const canvas = subtickCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncSubtickSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      subtickCanvasSize.current = { width, height, dpr };
    };

    syncSubtickSize();
    const observer = new ResizeObserver(syncSubtickSize);
    observer.observe(canvas);

    let animId: number;
    const LOOP_MS = 3200;

    const drawTargetHead = (
      x: number,
      y: number,
      radius: number,
      fill: string,
      stroke: string,
      dashed = false,
      lineWidth = 1.6
    ) => {
      ctx.save();
      if (dashed) ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
      ctx.restore();
    };

    const drawCrosshair = (x: number, y: number, color: string) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      const gap = 3;
      const arm = 7;
      ctx.beginPath();
      ctx.moveTo(x - arm, y);
      ctx.lineTo(x - gap, y);
      ctx.moveTo(x + gap, y);
      ctx.lineTo(x + arm, y);
      ctx.moveTo(x, y - arm);
      ctx.lineTo(x, y - gap);
      ctx.moveTo(x, y + gap);
      ctx.lineTo(x, y + arm);
      ctx.stroke();
      ctx.restore();
    };

    const renderSubtickGraphic = (now: number) => {
      const { width: w, height: h, dpr } = subtickCanvasSize.current;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = '#07090D';
      ctx.fillRect(0, 0, w, h);

      const padX = 20;
      const laneW = Math.max(140, w - padX * 2);
      const tickCount = 3; // 0.0ms, 15.6ms, 31.2ms, 46.8ms
      const tickSpacing = laneW / tickCount;

      const lane1Y = 52;  // Top track: CS2 Sub-Tick
      const lane2Y = 108; // Bottom track: Legacy 64-Tick
      const axisY = h - 24;

      const clickRatioInTick = Math.min(0.84, Math.max(0.2, subtickOffsetMs / 15.625));
      const delayMs = Number((15.625 - subtickOffsetMs).toFixed(1));
      const clickProgress = (1 + clickRatioInTick) / tickCount; // Somewhere between Tick 1 and Tick 2
      const nextTickProgress = 2 / tickCount; // Exactly Tick 2 (31.2ms)

      const clickX = padX + laneW * clickProgress;
      const nextTickX = padX + laneW * nextTickProgress;

      // Cycle timing: 0..0.40 -> live approach, 0.40..0.90 -> shot freeze comparison, 0.90..1.0 -> fade/reset
      const elapsed = (now - subtickCycleStartRef.current) % LOOP_MS;
      const phase = elapsed / LOOP_MS;
      const shotTriggered = phase >= 0.36;
      const approachP = Math.min(1, phase / 0.36);

      // Smooth enemy x-position corresponding directly to server timeline progress
      const liveX = padX + laneW * (0.06 + approachP * (clickProgress - 0.06));
      const waitProgress = shotTriggered ? Math.min(1, (phase - 0.36) / 0.14) : 0;
      const delayedX = clickX + (nextTickX - clickX) * waitProgress;

      // Vertical server tick grid lines across both lanes
      for (let i = 0; i <= tickCount; i++) {
        const tx = padX + tickSpacing * i;
        const isNextTick = i === 2 && shotTriggered;
        ctx.strokeStyle = isNextTick ? 'rgba(239, 68, 68, 0.55)' : 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = isNextTick ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(tx, 24);
        ctx.lineTo(tx, axisY);
        ctx.stroke();

        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = isNextTick ? '#F87171' : '#6B7280';
        ctx.fillText(`${(i * 15.6).toFixed(1)}ms`, tx, axisY + 14);
      }

      // Lane guide tracks & divider
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, (lane1Y + lane2Y) / 2);
      ctx.lineTo(w - padX, (lane1Y + lane2Y) / 2);
      ctx.stroke();

      const subtickAlpha = subtickMode === '64tick' ? 0.25 : 1;
      const legacyAlpha = subtickMode === 'subtick' ? 0.25 : 1;

      // --- TOP LANE: CS2 SUB-TICK ---
      ctx.save();
      ctx.globalAlpha = subtickAlpha;

      // Track baseline
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.15)';
      ctx.beginPath();
      ctx.moveTo(padX, lane1Y);
      ctx.lineTo(w - padX, lane1Y);
      ctx.stroke();

      // Label
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#38BDF8';
      ctx.fillText('CS2 SUB-TICK · 즉시 타임스탬프 판정', padX, 18);

      const subX = shotTriggered ? clickX : liveX;
      drawTargetHead(
        subX,
        lane1Y,
        10,
        shotTriggered ? 'rgba(56, 189, 248, 0.28)' : 'rgba(255, 255, 255, 0.1)',
        shotTriggered ? '#38BDF8' : 'rgba(255, 255, 255, 0.45)'
      );
      drawCrosshair(subX, lane1Y, '#F59E0B');

      if (shotTriggered) {
        // Dead-center hit spark
        ctx.beginPath();
        ctx.arc(clickX, lane1Y, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = '#F59E0B';
        ctx.fill();

        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#38BDF8';
        ctx.fillText(`HIT! +${subtickOffsetMs.toFixed(1)}ms`, Math.min(w - 92, clickX + 14), lane1Y + 3.5);
      }
      ctx.restore();

      // --- BOTTOM LANE: LEGACY 64-TICK ---
      ctx.save();
      ctx.globalAlpha = legacyAlpha;

      // Track baseline
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.15)';
      ctx.beginPath();
      ctx.moveTo(padX, lane2Y);
      ctx.lineTo(w - padX, lane2Y);
      ctx.stroke();

      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#F87171';
      ctx.fillText('LEGACY 64-TICK · 다음 서버 틱까지 대기', padX, 82);

      if (!shotTriggered) {
        drawTargetHead(liveX, lane2Y, 10, 'rgba(255, 255, 255, 0.1)', 'rgba(255, 255, 255, 0.45)');
        drawCrosshair(liveX, lane2Y, '#F59E0B');
      } else {
        // 1) Dashed silhouette where the enemy was when the user clicked
        drawTargetHead(clickX, lane2Y, 10, 'rgba(245, 158, 11, 0.06)', 'rgba(245, 158, 11, 0.55)', true, 1.2);
        drawCrosshair(clickX, lane2Y, 'rgba(245, 158, 11, 0.6)');

        // 2) Enemy continues moving to nextTickX while waiting for 64-tick server evaluation
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(clickX + 4, lane2Y);
        ctx.lineTo(Math.max(clickX + 5, delayedX - 11), lane2Y);
        ctx.stroke();

        drawTargetHead(delayedX, lane2Y, 10, 'rgba(239, 68, 68, 0.24)', '#EF4444');

        // 3) Delayed shot misses behind moved target
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(clickX - 3.5, lane2Y - 3.5);
        ctx.lineTo(clickX + 3.5, lane2Y + 3.5);
        ctx.moveTo(clickX + 3.5, lane2Y - 3.5);
        ctx.lineTo(clickX - 3.5, lane2Y + 3.5);
        ctx.stroke();

        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#F87171';
        ctx.fillText(`MISS (+${delayMs.toFixed(1)}ms)`, Math.min(w - 98, nextTickX + 12), lane2Y + 3.5);
      }
      ctx.restore();

      // --- SHARED CLICK MOMENT LINE & WAIT TIMELINE BAR ---
      if (shotTriggered) {
        ctx.save();
        ctx.setLineDash([2, 3]);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(clickX, 24);
        ctx.lineTo(clickX, axisY);
        ctx.stroke();
        ctx.restore();

        // Click dot on axis
        ctx.beginPath();
        ctx.arc(clickX, axisY, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = '#F59E0B';
        ctx.fill();

        // Queued wait highlight between clickX and nextTickX
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(clickX, axisY);
        ctx.lineTo(nextTickX, axisY);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(nextTickX, axisY, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = '#EF4444';
        ctx.fill();
      } else {
        // Live playhead dot on axis
        const axisPlayX = padX + laneW * (0.06 + approachP * (clickProgress - 0.06));
        ctx.beginPath();
        ctx.arc(axisPlayX, axisY, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#F59E0B';
        ctx.fill();
      }

      // Flash glow on manual shot trigger
      if (subtickFlashRef.current > 0.01) {
        ctx.fillStyle = `rgba(245, 158, 11, ${subtickFlashRef.current * 0.14})`;
        ctx.fillRect(0, 0, w, h);
        subtickFlashRef.current *= 0.88;
      }

      animId = requestAnimationFrame(renderSubtickGraphic);
    };

    animId = requestAnimationFrame(renderSubtickGraphic);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(animId);
    };
  }, [subtickMode, subtickOffsetMs]);

  const handleSubtickShotTest = () => {
    const nextOffset = Number((3.6 + Math.random() * 8.6).toFixed(1));
    setSubtickOffsetMs(nextOffset);
    // Jump straight to the shot-triggered freeze frame so the user immediately sees the comparison
    subtickCycleStartRef.current = performance.now() - 3200 * 0.36;
    subtickFlashRef.current = 1;
    soundEngine.playAK47Shot();
  };

  const benchmark = estimateCs2Performance(cpuTier, gpuTier, ramTier, presetTier);

  const rawMatchList =
    esportsTab === 'upcoming'
      ? esportsData?.liveAndUpcoming ?? []
      : esportsData?.recent ?? [];

  const visibleMatches = majorOnly
    ? rawMatchList.filter((m) => m.isMajorOrHighlighted)
    : rawMatchList;

  const featuredMatch =
    visibleMatches.find((m) => m.id === selectedMatchId) ?? visibleMatches[0] ?? null;

  return (
    <section className="w-full bg-[#090B10] py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        {/* Section Title */}
        <div className="mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
          <div>
            <div className="text-xs font-mono text-[#F59E0B] mb-2">
              Core Ecosystem
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight font-display text-white">
              Counter-Strike 2 핵심 시스템
            </h2>
          </div>
          <p className="text-sm text-gray-400 max-w-md leading-relaxed">
            소스 2 연막·서브틱, 실시간 프로 대회 일정, AK-47 3D 인스펙트, 공식 맵 레이더와 실전 프레임 분석을 한 화면에 담았습니다.
          </p>
        </div>

        {/* 6-Module Editorial Bento Grid (6 full-width Hero + 3+3 Spotlight + 2+2+2 Compact Strip) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-5">

          {/* 01. SOURCE 2 ENGINE: DYNAMIC SMOKE & SUB-TICK SPOTLIGHT */}
          <div id="game-tech" className="scroll-mt-20 md:col-span-2 lg:col-span-6 bg-[#121724] border border-white/[0.1] border-t-2 border-t-[#38BDF8] rounded-xl p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-4 border-b border-white/[0.08] mb-5">
                <div>
                  <div className="text-xs font-mono text-[#38BDF8] tracking-wide">
                    01. Core Engine Spotlight · 핵심 시스템
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-bold font-display text-white tracking-tight mt-1">
                    서브틱 (Sub-Tick) 정밀 판정 &amp; 반응형 연막탄
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-300 mt-1.5">
                    클릭 순간의 타임스탬프를 틱 대기 없이 직접 서버에 기록해 교전 판정과 물리 연막을 동기화합니다.
                  </p>
                </div>
                <button
                  onClick={handleGrenadeClear}
                  className="min-h-[44px] sm:min-h-0 px-3.5 py-2.5 sm:py-2 bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 border border-[#F59E0B]/40 text-[#F59E0B] text-xs font-semibold rounded-md transition-colors inline-flex items-center gap-1.5 self-start whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Bomb className="w-3.5 h-3.5" />
                  <span>HE 수류탄 투척</span>
                </button>
              </div>

              {/* Key Telemetry Highlight Strip */}
              <div className="grid grid-cols-3 divide-x divide-white/[0.08] bg-[#0B0E16] border border-white/[0.07] rounded-lg mb-5">
                <div className="px-3 sm:px-4 py-3">
                  <span className="text-xs sm:text-[11px] font-mono text-gray-400 block">Sub-Tick 판정 지연</span>
                  <span className="text-lg sm:text-xl font-bold font-mono-nums text-[#38BDF8]">0.0 ms</span>
                </div>
                <div className="px-3 sm:px-4 py-3">
                  <span className="text-xs sm:text-[11px] font-mono text-gray-400 block">64-Tick 대기 오차</span>
                  <span className="text-lg sm:text-xl font-bold font-mono-nums text-red-400">
                    +{(15.625 - subtickOffsetMs).toFixed(1)} ms
                  </span>
                </div>
                <div className="px-3 sm:px-4 py-3">
                  <span className="text-xs sm:text-[11px] font-mono text-gray-400 block">연막 탄도 반응</span>
                  <span className="text-lg sm:text-xl font-bold font-mono text-white">Volumetric 3D</span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                {/* Smoke Canvas */}
                <div className="lg:col-span-5 flex flex-col">
                  <div className="flex items-center justify-between text-xs text-gray-400 mb-2">
                    <span>캔버스 클릭 시 탄환 연막 관통</span>
                    <span className="font-mono text-xs sm:text-[11px] text-[#38BDF8]">Volumetric</span>
                  </div>
                  <div className="relative rounded-lg overflow-hidden h-[256px] bg-[#07090D] border border-white/[0.07]">
                    <canvas
                      ref={smokeCanvasRef}
                      width={360}
                      height={256}
                      onClick={handleSmokeInteraction}
                      className="w-full h-full cursor-crosshair block"
                    />
                    <div className="absolute bottom-2.5 left-2.5 text-xs sm:text-[11px] text-gray-300 bg-black/65 px-2 py-0.5 rounded pointer-events-none">
                      탄환·폭발 시 연막이 흩어져 시야 확보
                    </div>
                  </div>
                </div>

                {/* Sub-Tick Switch & Visual Comparison Graphic (Focused 7 cols) */}
                <div className="lg:col-span-7 flex flex-col justify-between lg:border-l lg:border-white/[0.08] lg:pl-7">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-gray-300 mb-2">
                      <span className="font-semibold text-white">서브틱 vs 64틱 판정 비교 스위치</span>
                      <button
                        onClick={handleSubtickShotTest}
                        className="min-h-[44px] sm:min-h-0 px-2 sm:px-0 inline-flex items-center gap-1 text-xs sm:text-[11px] font-mono text-[#F59E0B] hover:text-[#FBBF24] transition-colors cursor-pointer"
                      >
                        <Crosshair className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                        <span>테스트 격발</span>
                      </button>
                    </div>

                    {/* 3-Way Mode Switch Buttons */}
                    <div
                      role="tablist"
                      aria-label="네트워크 판정 방식 전환"
                      className="grid grid-cols-3 gap-1 bg-black/40 p-1 rounded-md border border-white/[0.06] mb-2.5"
                    >
                      <button
                        role="tab"
                        aria-selected={subtickMode === 'compare'}
                        onClick={() => setSubtickMode('compare')}
                        className={`min-h-[44px] sm:min-h-0 py-2.5 sm:py-1.5 text-xs sm:text-[11px] font-mono font-semibold rounded transition-colors cursor-pointer ${
                          subtickMode === 'compare'
                            ? 'bg-[#F59E0B] text-black'
                            : 'text-gray-400 hover:text-white'
                        }`}
                      >
                        동시 비교
                      </button>
                      <button
                        role="tab"
                        aria-selected={subtickMode === 'subtick'}
                        onClick={() => setSubtickMode('subtick')}
                        className={`min-h-[44px] sm:min-h-0 py-2.5 sm:py-1.5 text-xs sm:text-[11px] font-mono font-semibold rounded transition-colors cursor-pointer ${
                          subtickMode === 'subtick'
                            ? 'bg-[#38BDF8] text-black'
                            : 'text-gray-400 hover:text-white'
                        }`}
                      >
                        Sub-Tick
                      </button>
                      <button
                        role="tab"
                        aria-selected={subtickMode === '64tick'}
                        onClick={() => setSubtickMode('64tick')}
                        className={`min-h-[44px] sm:min-h-0 py-2.5 sm:py-1.5 text-xs sm:text-[11px] font-mono font-semibold rounded transition-colors cursor-pointer ${
                          subtickMode === '64tick'
                            ? 'bg-red-500/85 text-white'
                            : 'text-gray-400 hover:text-white'
                        }`}
                      >
                        64-Tick
                      </button>
                    </div>

                    {/* Dual-Track Moving Target Comparison Canvas */}
                    <div className="relative rounded-lg overflow-hidden h-[192px] bg-[#07090D] border border-white/[0.08] mb-2.5">
                      <canvas
                        ref={subtickCanvasRef}
                        width={540}
                        height={192}
                        onClick={handleSubtickShotTest}
                        className="w-full h-full cursor-pointer block"
                        title="클릭하여 틱 사이 격발 시점 테스트"
                      />
                    </div>

                    <div className="text-xs leading-relaxed">
                      {subtickMode === 'compare' ? (
                        <div className="flex items-start gap-1.5 text-gray-300">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#F59E0B] shrink-0 mt-0.5" />
                          <span>
                            같은 순간 클릭해도 <strong className="text-[#38BDF8]">Sub-Tick은 즉시 명중</strong>, <strong className="text-red-300">64-Tick은 다음 틱(+{(15.625 - subtickOffsetMs).toFixed(1)}ms) 대기 중 이동</strong>으로 빗나갑니다.
                          </span>
                        </div>
                      ) : subtickMode === 'subtick' ? (
                        <div className="flex items-start gap-1.5 text-gray-300">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#38BDF8] shrink-0 mt-0.5" />
                          <span>
                            틱 경계(<span className="font-mono text-gray-400">15.6ms</span>)를 기다리지 않고 <strong className="text-white">클릭 타임스탬프(+{subtickOffsetMs.toFixed(1)}ms)</strong> 그대로 명중 판정합니다.
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-start gap-1.5 text-gray-400">
                          <Clock className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                          <span>
                            다음 서버 틱까지 <strong className="text-red-300">+{(15.625 - subtickOffsetMs).toFixed(1)}ms 대기</strong>하는 동안 적이 이동해 조준점 뒤로 빗나갑니다.
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 mt-5 border-t border-white/[0.07] flex items-center justify-between text-xs text-gray-500">
              <span>Valve Source 2 Physically Based Rendering</span>
              <span className="font-mono text-gray-400">
                {subtickMode === 'compare'
                  ? `Sub-Tick (0ms Wait) vs 64-Tick (+${(15.625 - subtickOffsetMs).toFixed(1)}ms Wait)`
                  : subtickMode === 'subtick'
                  ? '0.0ms Tick Wait · Exact Timestamp'
                  : '15.6ms Fixed Tick Interval'}
              </span>
            </div>
          </div>

          {/* 02. AK-47 3D WEAPON INSPECT SPOTLIGHT (SKETCHFAB) */}
          <div id="arsenal-maps" className="scroll-mt-20 lg:col-span-3 bg-[#121724] border border-white/[0.1] border-t-2 border-t-[#F59E0B] rounded-xl p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-white/[0.08] mb-4">
                <div>
                  <div className="text-xs font-mono text-[#F59E0B] tracking-wide">
                    02. 3D Weapon Spotlight · 핵심 무기
                  </div>
                  <h3 className="text-2xl sm:text-[30px] font-bold font-display text-white tracking-tight flex items-center gap-2 mt-1 leading-tight">
                    <Box className="w-5 h-5 text-[#F59E0B] shrink-0" />
                    <span>AK-47 실시간 3D 모델</span>
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-300 mt-1.5">
                    360° 인스펙트와 실전 헤드샷·반동 스펙을 확인하는 CS2 대표 라이플.
                  </p>
                </div>
                <span className="text-xs sm:text-[11px] font-mono text-gray-400 shrink-0 mt-1">WebGL 360°</span>
              </div>

              <div className="w-full aspect-[16/10] rounded-lg overflow-hidden bg-[#07090D] border border-white/[0.08] mb-4">
                <iframe
                  title="AK47 Counter Strike 2 - 3D Model"
                  src="https://sketchfab.com/models/f61d46a3eee048999306017d8dd476b6/embed?autostart=1&ui_theme=dark&dnt=1"
                  className="w-full h-full border-0"
                  allow="autoplay; fullscreen; xr-spatial-tracking"
                  allowFullScreen
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] bg-[#0B0E16] border border-white/[0.07] rounded-lg">
                <div className="px-3 py-2.5">
                  <span className="text-xs sm:text-[11px] text-gray-400 block">기본 피해</span>
                  <span className="text-base sm:text-lg text-[#F59E0B] font-bold font-mono-nums">36 DMG</span>
                </div>
                <div className="px-3 py-2.5">
                  <span className="text-xs sm:text-[11px] text-gray-400 block">연사 속도</span>
                  <span className="text-base sm:text-lg text-white font-bold font-mono-nums">600 RPM</span>
                </div>
                <div className="px-3 py-2.5">
                  <span className="text-xs sm:text-[11px] text-gray-400 block">구매 · 장탄</span>
                  <span className="text-base sm:text-lg text-white font-bold font-mono-nums">$2,700</span>
                </div>
                <div className="px-3 py-2.5">
                  <span className="text-xs sm:text-[11px] text-gray-400 block">방탄 관통</span>
                  <span className="text-base sm:text-lg text-[#38BDF8] font-bold font-mono-nums">77.5%</span>
                </div>
              </div>
            </div>

            <div className="pt-3 mt-4 border-t border-white/[0.07] flex items-center justify-between text-xs text-gray-500">
              <span>Sketchfab 3D (by blazitt) · 드래그 회전 · 휠 줌</span>
              <a
                href="https://sketchfab.com/3d-models/ak47-counter-strike-2-f61d46a3eee048999306017d8dd476b6"
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 text-gray-300 hover:text-[#F59E0B] transition-colors shrink-0"
              >
                <span>원본 모델</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* 03. OFFICIAL TACTICAL MAP RADAR SPOTLIGHT */}
          <div className="lg:col-span-3 bg-[#121724] border border-white/[0.1] border-t-2 border-t-[#38BDF8] rounded-xl p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3 pb-3.5 border-b border-white/[0.08] mb-4">
                <div>
                  <div className="text-xs font-mono text-[#38BDF8] tracking-wide">
                    03. Official Map Radar · 핵심 전술 맵
                  </div>
                  <h3 className="text-2xl sm:text-[30px] font-bold font-display text-white tracking-tight flex items-center gap-2 mt-1 leading-tight">
                    <Compass className="w-5 h-5 text-[#38BDF8] shrink-0" />
                    <span>공식 맵 레이더 &amp; 콜아웃</span>
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-300 mt-1.5">
                    Active Duty 공식 1:1 미니맵 위 핵심 교전 지점과 포지션을 탐색합니다.
                  </p>
                </div>
                <span className="text-xs sm:text-[11px] font-mono text-gray-400 shrink-0 mt-1">Active Duty</span>
              </div>

              <div className="grid grid-cols-3 divide-x divide-white/[0.08] bg-[#0B0E16] border border-white/[0.07] rounded-lg mb-3.5">
                <div className="px-3 py-2">
                  <span className="text-xs sm:text-[10px] font-mono text-gray-400 block">지원 맵 풀</span>
                  <span className="text-sm sm:text-base font-bold font-mono text-white">4대 공식 맵</span>
                </div>
                <div className="px-3 py-2">
                  <span className="text-xs sm:text-[10px] font-mono text-gray-400 block">좌표 정밀도</span>
                  <span className="text-sm sm:text-base font-bold font-mono text-[#38BDF8]">1:1 레이더</span>
                </div>
                <div className="px-3 py-2">
                  <span className="text-xs sm:text-[10px] font-mono text-gray-400 block">선택 맵</span>
                  <span className="text-sm sm:text-base font-bold font-mono text-[#F59E0B] truncate block">de_{selectedMap} · 4핀</span>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1 bg-black/40 p-1 rounded-md mb-3">
                {(['dust2', 'mirage', 'inferno', 'nuke'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => {
                      setSelectedMap(m);
                      setActiveCallout(MAP_CALLOUTS[m][0].name);
                    }}
                    className={`min-h-[44px] sm:min-h-0 py-2.5 sm:py-1.5 text-xs font-medium rounded capitalize transition-colors cursor-pointer ${
                      selectedMap === m
                        ? 'bg-[#1D2230] text-[#38BDF8] font-semibold'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {/* Official 1:1 CS2 Radar Image (Expanded Spotlight Stage) */}
              <div className="w-full rounded-lg bg-[#07090D] p-2.5 flex items-center justify-center border border-white/[0.06]">
                <div className="relative w-full max-w-[292px] aspect-square overflow-hidden">
                  <img
                    src={MAP_RADAR_IMAGES[selectedMap]}
                    alt={`CS2 de_${selectedMap} tactical radar`}
                    className="w-full h-full object-contain select-none pointer-events-none"
                  />

                  {MAP_CALLOUTS[selectedMap].map((c) => (
                    <button
                      key={c.name}
                      onClick={() => setActiveCallout(c.name)}
                      style={{ left: `${c.x}%`, top: `${c.y}%` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 min-h-[36px] sm:min-h-0 px-2.5 py-1.5 sm:px-1.5 sm:py-0.5 rounded text-xs sm:text-[10px] font-mono font-semibold whitespace-nowrap transition-transform cursor-pointer ${
                        activeCallout === c.name
                          ? 'bg-[#F59E0B] text-black shadow-lg scale-105 z-10'
                          : 'bg-[#090B10]/90 text-gray-200 border border-white/[0.15] hover:border-[#F59E0B]'
                      }`}
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 pt-3 border-t border-white/[0.07]">
                <div className="flex items-center justify-between text-xs font-semibold text-white mb-1">
                  <span>{activeCallout}</span>
                  <span className="text-xs sm:text-[11px] font-mono text-gray-500">de_{selectedMap}</span>
                </div>
                <p className="text-gray-400 text-xs leading-relaxed">
                  {MAP_CALLOUTS[selectedMap].find((c) => c.name === activeCallout)?.tip || '전술 브리핑 확인'}
                </p>
              </div>
            </div>

            <div className="pt-3 mt-4 border-t border-white/[0.07] text-xs sm:text-[11px] text-gray-500">
              핀을 선택해 주요 교전 구역 포인트를 확인하세요.
            </div>
          </div>

          {/* 04. COMPACT LIVE ESPORTS HUB */}
          <div id="esports-hub" className="scroll-mt-20 lg:col-span-2 bg-[#0B0E14] border border-white/[0.05] rounded-xl p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.06] mb-3">
                <div>
                  <div className="text-xs sm:text-[10px] font-mono text-gray-500">04. Pro Esports</div>
                  <h3 className="text-sm sm:text-base font-semibold font-display text-gray-200 flex items-center gap-1.5">
                    {esportsData && esportsData.liveCount > 0 ? (
                      <>
                        <Radio className="w-3.5 h-3.5 text-red-400" />
                        <span className="text-red-400">Live ({esportsData.liveCount})</span>
                      </>
                    ) : (
                      <>
                        <Trophy className="w-3.5 h-3.5 text-[#F59E0B]" />
                        <span>경기 일정 &amp; 결과</span>
                      </>
                    )}
                  </h3>
                </div>
                <button
                  onClick={() => loadEsports(true)}
                  disabled={esportsLoading}
                  title="Liquipedia 최신 경기 새로고침"
                  className="min-h-[44px] sm:min-h-0 px-2 sm:px-0 inline-flex items-center gap-1 text-xs sm:text-[11px] text-gray-400 hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 sm:w-3 sm:h-3 ${esportsLoading ? 'animate-spin' : ''}`} />
                  <span>{esportsLoading ? '동기화' : '새로고침'}</span>
                </button>
              </div>

              {/* Compact Tabs */}
              <div className="flex items-center justify-between gap-1.5 mb-3">
                <div className="grid grid-cols-2 gap-1 bg-black/40 p-0.5 rounded flex-1">
                  <button
                    onClick={() => {
                      setEsportsTab('upcoming');
                      setSelectedMatchId(null);
                    }}
                    className={`min-h-[44px] sm:min-h-0 py-2.5 sm:py-1 text-xs sm:text-[11px] font-medium rounded transition-colors cursor-pointer ${
                      esportsTab === 'upcoming'
                        ? 'bg-[#1D2230] text-white font-semibold'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    예정/진행
                  </button>
                  <button
                    onClick={() => {
                      setEsportsTab('recent');
                      setSelectedMatchId(null);
                    }}
                    className={`min-h-[44px] sm:min-h-0 py-2.5 sm:py-1 text-xs sm:text-[11px] font-medium rounded transition-colors cursor-pointer ${
                      esportsTab === 'recent'
                        ? 'bg-[#1D2230] text-white font-semibold'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    최근 결과
                  </button>
                </div>

                <button
                  onClick={() => {
                    setMajorOnly((v) => !v);
                    setSelectedMatchId(null);
                  }}
                  className={`min-h-[44px] sm:min-h-0 px-3 sm:px-2 py-2.5 sm:py-1 text-xs sm:text-[10px] font-mono rounded border transition-colors whitespace-nowrap cursor-pointer ${
                    majorOnly
                      ? 'bg-[#F59E0B]/15 border-[#F59E0B]/50 text-[#F59E0B] font-semibold'
                      : 'bg-black/30 border-white/[0.08] text-gray-400 hover:text-white'
                  }`}
                >
                  Major
                </button>
              </div>

              {esportsLoading && !esportsData ? (
                <div className="py-5 text-center text-xs sm:text-[11px] text-gray-400">
                  Liquipedia 대진표 불러오는 중...
                </div>
              ) : esportsError && !esportsData ? (
                <div className="py-3 text-xs sm:text-[11px] text-red-300 flex flex-col gap-1.5">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                    <span>실시간 데이터 연동 오류</span>
                  </div>
                  <button
                    onClick={() => loadEsports(true)}
                    className="self-start min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1 rounded bg-red-500/15 border border-red-500/40 text-red-200 cursor-pointer"
                  >
                    다시 시도
                  </button>
                </div>
              ) : !featuredMatch ? (
                <div className="py-5 text-center text-xs sm:text-[11px] text-gray-400">
                  해당 조건의 경기가 없습니다.
                </div>
              ) : (
                <>
                  {/* Compact Featured Match */}
                  <div className="bg-black/35 rounded-lg p-2.5 mb-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs sm:text-[10px] mb-1.5">
                      <span
                        className={`truncate font-medium ${
                          featuredMatch.isMajorOrHighlighted ? 'text-[#F59E0B]' : 'text-[#38BDF8]'
                        }`}
                        title={featuredMatch.tournament}
                      >
                        {featuredMatch.tournament}
                      </span>
                      <span className="font-mono text-gray-400 shrink-0">{featuredMatch.bestOf}</span>
                    </div>

                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 py-0.5">
                      <TeamBadge team={featuredMatch.teamA} align="left" />
                      <div className="text-center px-1.5">
                        {featuredMatch.scoreA !== null && featuredMatch.scoreB !== null ? (
                          <span className="text-base font-bold font-mono-nums text-[#F59E0B]">
                            {featuredMatch.scoreA}:{featuredMatch.scoreB}
                          </span>
                        ) : (
                          <span className="text-xs sm:text-[11px] font-mono font-semibold text-gray-400">VS</span>
                        )}
                      </div>
                      <TeamBadge team={featuredMatch.teamB} align="right" />
                    </div>

                    <div className="mt-1.5 pt-1.5 border-t border-white/[0.06] flex items-center justify-between text-xs sm:text-[10px] text-gray-400">
                      <span className="flex items-center gap-1 font-mono">
                        <Clock className="w-3 h-3 sm:w-2.5 sm:h-2.5 text-gray-500" />
                        {formatKstDateTime(featuredMatch.timestamp)} KST
                      </span>
                      <span
                        className={`font-medium ${
                          featuredMatch.status === 'live'
                            ? 'text-red-400'
                            : featuredMatch.status === 'recent'
                              ? 'text-gray-400'
                              : 'text-[#38BDF8]'
                        }`}
                      >
                        {formatRelativeMatchTime(featuredMatch)}
                      </span>
                    </div>

                    {featuredMatch.status !== 'recent' && (
                      <div className="mt-2 pt-1.5 border-t border-white/[0.06] grid grid-cols-2 gap-1.5 sm:gap-1">
                        <button
                          onClick={() =>
                            setUserMatchPicks((prev) => ({ ...prev, [featuredMatch.id]: 'A' }))
                          }
                          className={`min-h-[44px] sm:min-h-0 py-2 sm:py-1 px-2 sm:px-1.5 text-xs sm:text-[10px] font-medium rounded transition-colors truncate cursor-pointer ${
                            userMatchPicks[featuredMatch.id] === 'A'
                              ? 'bg-[#F59E0B] text-black font-semibold'
                              : 'bg-white/[0.05] text-gray-300 hover:bg-white/[0.1]'
                          }`}
                        >
                          {featuredMatch.teamA.name} 승
                        </button>
                        <button
                          onClick={() =>
                            setUserMatchPicks((prev) => ({ ...prev, [featuredMatch.id]: 'B' }))
                          }
                          className={`min-h-[44px] sm:min-h-0 py-2 sm:py-1 px-2 sm:px-1.5 text-xs sm:text-[10px] font-medium rounded transition-colors truncate cursor-pointer ${
                            userMatchPicks[featuredMatch.id] === 'B'
                              ? 'bg-[#38BDF8] text-black font-semibold'
                              : 'bg-white/[0.05] text-gray-300 hover:bg-white/[0.1]'
                          }`}
                        >
                          {featuredMatch.teamB.name} 승
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Compact Divider List */}
                  <div className="divide-y divide-white/[0.05] max-h-40 sm:max-h-24 overflow-y-auto">
                    {visibleMatches.slice(0, 4).map((m) => {
                      const isSelected = m.id === featuredMatch.id;
                      return (
                        <button
                          key={m.id}
                          onClick={() => setSelectedMatchId(m.id)}
                          className={`w-full text-left min-h-[44px] sm:min-h-0 py-2.5 sm:py-1.5 px-1.5 sm:px-1 text-xs sm:text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            isSelected ? 'text-white bg-white/[0.04]' : 'text-gray-300 hover:bg-white/[0.02]'
                          }`}
                        >
                          <div className="min-w-0 flex-1 truncate">
                            {m.isMajorOrHighlighted && (
                              <span className="text-xs sm:text-[9px] font-mono text-[#F59E0B] mr-1">MAJOR</span>
                            )}
                            <span className="truncate">
                              {m.teamA.name} vs {m.teamB.name}
                            </span>
                          </div>
                          <div className="shrink-0 font-mono-nums text-xs sm:text-[11px]">
                            {m.scoreA !== null && m.scoreB !== null ? (
                              <span className="text-[#F59E0B] font-semibold">
                                {m.scoreA}:{m.scoreB}
                              </span>
                            ) : (
                              <span className="text-gray-400">
                                {formatKstDateTime(m.timestamp).split(' ').slice(-1)[0]}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <div className="pt-2.5 mt-3 border-t border-white/[0.06] flex items-center justify-between text-xs sm:text-[11px] text-gray-500">
              <span>Liquipedia CS2</span>
              <a
                href={featuredMatch?.tournamentUrl || 'https://liquipedia.net/counterstrike/Liquipedia:Matches'}
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] sm:min-h-0 px-2 sm:px-0 inline-flex items-center gap-1 text-gray-400 hover:text-[#F59E0B] transition-colors"
              >
                <span>원문</span>
                <ExternalLink className="w-3 h-3 sm:w-2.5 sm:h-2.5" />
              </a>
            </div>
          </div>

          {/* 05. COMPACT PC HARDWARE BENCHMARK ESTIMATOR */}
          <div className="lg:col-span-2 bg-[#0B0E14] border border-white/[0.05] rounded-xl p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.06] mb-3">
                <div>
                  <div className="text-xs sm:text-[10px] font-mono text-gray-500">05. Hardware Spec</div>
                  <h3 className="text-sm sm:text-base font-semibold font-display text-gray-200 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-[#F59E0B]" />
                    <span>프레임 &amp; 병목 진단</span>
                  </h3>
                </div>
                <span className="text-xs sm:text-[10px] font-mono text-gray-500">5v5 Real</span>
              </div>

              <div className="grid grid-cols-2 gap-2 mb-3 text-xs sm:text-[11px]">
                <div>
                  <label htmlFor="hw-cpu" className="text-gray-400 block mb-1">CPU</label>
                  <select
                    id="hw-cpu"
                    value={cpuTier}
                    onChange={(e) => setCpuTier(e.target.value)}
                    className="w-full min-h-[44px] sm:min-h-0 bg-[#090B10] border border-white/[0.09] rounded px-2 py-2 sm:p-1.5 text-white focus:border-[#F59E0B] outline-none font-mono text-xs sm:text-[11px]"
                  >
                    {CPU_OPTIONS.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="hw-gpu" className="text-gray-400 block mb-1">GPU</label>
                  <select
                    id="hw-gpu"
                    value={gpuTier}
                    onChange={(e) => setGpuTier(e.target.value)}
                    className="w-full min-h-[44px] sm:min-h-0 bg-[#090B10] border border-white/[0.09] rounded px-2 py-2 sm:p-1.5 text-white focus:border-[#F59E0B] outline-none font-mono text-xs sm:text-[11px]"
                  >
                    {GPU_OPTIONS.map((g) => (
                      <option key={g.id} value={g.id}>{g.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="hw-ram" className="text-gray-400 block mb-1">RAM</label>
                  <select
                    id="hw-ram"
                    value={ramTier}
                    onChange={(e) => setRamTier(e.target.value)}
                    className="w-full min-h-[44px] sm:min-h-0 bg-[#090B10] border border-white/[0.09] rounded px-2 py-2 sm:p-1.5 text-white focus:border-[#F59E0B] outline-none font-mono text-xs sm:text-[11px]"
                  >
                    {RAM_OPTIONS.map((r) => (
                      <option key={r.id} value={r.id}>{r.label.split(' (')[0]}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="hw-preset" className="text-gray-400 block mb-1">해상도/옵션</label>
                  <select
                    id="hw-preset"
                    value={presetTier}
                    onChange={(e) => setPresetTier(e.target.value)}
                    className="w-full min-h-[44px] sm:min-h-0 bg-[#090B10] border border-white/[0.09] rounded px-2 py-2 sm:p-1.5 text-white focus:border-[#F59E0B] outline-none font-mono text-xs sm:text-[11px]"
                  >
                    {PRESET_OPTIONS.map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="bg-black/35 p-3 rounded-lg">
                <div className="flex justify-between items-center text-xs sm:text-[11px] text-gray-400 mb-1">
                  <span>실전 평균 프레임</span>
                  <span className={`${benchmark.monitorColor} font-mono font-semibold`}>{benchmark.monitorTier}</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="text-2xl font-bold font-display text-white font-mono-nums">
                    ~{benchmark.avgFps} <span className="text-xs font-normal text-gray-400">FPS</span>
                  </div>
                  <div className="text-xs sm:text-[11px] font-mono text-gray-400 font-mono-nums">
                    1% Low <span className="text-gray-200 font-semibold">~{benchmark.low1Fps}</span>
                  </div>
                </div>
                <div className="mt-1.5 pt-1.5 border-t border-white/[0.06] text-xs sm:text-[10px] text-gray-400 truncate" title={benchmark.bottleneckDetail}>
                  병목: <span className="text-gray-300">{benchmark.bottleneckDetail}</span>
                </div>
              </div>
            </div>

            <div className="pt-2.5 mt-3 border-t border-white/[0.06]">
              <a
                href="https://store.steampowered.com/app/730/CounterStrike_2/"
                target="_blank"
                rel="noreferrer"
                className="w-full min-h-[44px] sm:min-h-0 py-2.5 sm:py-2 bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 border border-[#F59E0B]/35 text-[#F59E0B] font-semibold text-xs sm:text-[11px] rounded flex items-center justify-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                <span>Steam 무료 플레이</span>
              </a>
            </div>
          </div>

          {/* 06. COMPACT REAL VALVE RELEASE NOTES */}
          <div className="md:col-span-2 lg:col-span-2 bg-[#0B0E14] border border-white/[0.05] rounded-xl p-4 sm:p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-2.5 border-b border-white/[0.06] mb-3">
                <div>
                  <div className="text-xs sm:text-[10px] font-mono text-gray-500">06. Official Updates</div>
                  <h3 className="text-sm sm:text-base font-semibold font-display text-gray-200 flex items-center gap-1.5">
                    <BarChart3 className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>공식 패치노트</span>
                  </h3>
                </div>
                <span className="text-xs sm:text-[10px] font-mono text-gray-500">
                  {patchNotes?.notes[0] ? formatKstDateOnly(patchNotes.notes[0].date) : 'Steam'}
                </span>
              </div>

              {patchLoading && !patchNotes ? (
                <div className="py-5 text-xs sm:text-[11px] text-gray-400 text-center">
                  패치노트 동기화 중...
                </div>
              ) : patchError && !patchNotes ? (
                <div className="py-3 text-xs sm:text-[11px] text-red-300">
                  <p className="mb-1.5">{patchError}</p>
                  <button
                    onClick={loadPatchNotes}
                    className="min-h-[44px] sm:min-h-0 px-3 sm:px-2.5 py-2 sm:py-1 rounded bg-red-500/15 border border-red-500/40 text-red-200 cursor-pointer"
                  >
                    다시 시도
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.06]">
                  {(patchNotes?.notes || []).slice(0, 3).map((note, idx) => (
                    <a
                      key={note.id}
                      href={note.url}
                      target="_blank"
                      rel="noreferrer"
                      className="block py-3 sm:py-2 first:pt-0 last:pb-0 group/note min-h-[44px] sm:min-h-0"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-[11px] font-semibold mb-0.5">
                        <span className={`truncate ${idx === 0 ? 'text-[#F59E0B]' : 'text-white'} group-hover/note:underline`}>
                          {note.title}
                        </span>
                        <span className="text-xs sm:text-[10px] text-gray-500 font-mono shrink-0">
                          {formatKstDateOnly(note.date)}
                        </span>
                      </div>
                      <p className="text-xs sm:text-[11px] text-gray-400 leading-snug line-clamp-1">
                        {note.highlights.join(' · ') || 'Steam 공식 업데이트 원문 확인'}
                      </p>
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-2.5 mt-3 border-t border-white/[0.06] flex justify-between items-center text-xs sm:text-[11px] text-gray-500">
              <span>Steam App 730</span>
              <ShieldCheck className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-gray-500" />
            </div>
          </div>

        </div>
      </div>
    </section>
  );
};
