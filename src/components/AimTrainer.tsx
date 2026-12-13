import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, RotateCcw, Volume2, VolumeX, Crosshair, Target, Flame, Trophy, MapPin, Download, Share2, X, Check } from 'lucide-react';
import { soundEngine } from '../utils/audio';
import { AK47_RECOIL_PATTERN, MAP_THEMES, MapTheme } from '../utils/recoilData';
import { generateAimReportImage, ReportTarget } from '../utils/aimReportCard';

interface FlickTarget {
  id: number;
  x: number;
  y: number;
  radius: number;
  spawnTime: number;
  color: string;
}

interface Decal {
  x: number;
  y: number;
  type: 'bullet' | 'hit';
  alpha: number;
  bulletIndex?: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

export const AimTrainer: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Mode & Map Settings
  const [mode, setMode] = useState<'flick' | 'spray'>('flick');
  const [currentMap, setCurrentMap] = useState<MapTheme>(MAP_THEMES.dust2);
  const [flickDuration, setFlickDuration] = useState<number>(10); // 10 seconds per user request
  const [showCrosshair, setShowCrosshair] = useState<boolean>(false); // Crosshair disabled by default

  // Crosshair geometry defaults
  const crosshairColor = '#00FF00';
  const crosshairLength = 6;
  const crosshairGap = 2;
  const crosshairThickness = 2;
  const [showRecoilGuide, setShowRecoilGuide] = useState<boolean>(true);

  // Audio state
  const [isMuted, setIsMuted] = useState<boolean>(false);

  // Game Run States
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [timeLeft, setTimeLeft] = useState<number>(10);
  const [isGameOver, setIsGameOver] = useState<boolean>(false);

  // Flick Metrics
  const [shotsFired, setShotsFired] = useState<number>(0);
  const [shotsHit, setShotsHit] = useState<number>(0);
  const [combo, setCombo] = useState<number>(0);
  const [maxCombo, setMaxCombo] = useState<number>(0);
  const [reactionTimes, setReactionTimes] = useState<number[]>([]);
  const [score, setScore] = useState<number>(0);

  // Spray Metrics
  const [sprayBulletIndex, setSprayBulletIndex] = useState<number>(0);
  const [sprayActive, setSprayActive] = useState<boolean>(false);
  const [sprayMatchScore, setSprayMatchScore] = useState<number>(0);
  const [sprayPixelVariance, setSprayPixelVariance] = useState<number>(0);
  const [sprayHitsOnTarget, setSprayHitsOnTarget] = useState<number>(0);
  const [sprayFinished, setSprayFinished] = useState<boolean>(false);

  // Result Report Image State
  const [showSprayReport, setShowSprayReport] = useState<boolean>(false);
  const [reportImageUrl, setReportImageUrl] = useState<string>('');
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  // Internal Game Engine Refs
  const canvasSize = useRef<{ width: number; height: number; dpr: number }>({ width: 900, height: 520, dpr: 1 });
  const mousePos = useRef<{ x: number; y: number }>({ x: 450, y: 260 });
  const targets = useRef<FlickTarget[]>([]);
  const targetHistory = useRef<ReportTarget[]>([]);
  const decals = useRef<Decal[]>([]);
  const sparks = useRef<Spark[]>([]);
  const sprayIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const sprayShotCount = useRef<number>(0);
  const sprayStartPosition = useRef<{ x: number; y: number }>({ x: 450, y: 260 });
  const sprayUserOffsets = useRef<{ x: number; y: number }[]>([]);
  const isMouseDown = useRef<boolean>(false);
  const muzzleFlash = useRef<number>(0);
  const screenShake = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Convert DOM client coordinates to 1:1 logical canvas coordinates
  const getCanvasCoords = useCallback((clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const { width, height } = canvasSize.current;
    return {
      x: ((clientX - rect.left) / Math.max(1, rect.width)) * width,
      y: ((clientY - rect.top) / Math.max(1, rect.height)) * height,
    };
  }, []);

  // Spawn target without overlapping existing targets
  const createNonOverlappingTarget = useCallback((existing: FlickTarget[], excludeIndex: number = -1): FlickTarget => {
    const { width, height } = canvasSize.current;
    const radius = 18;
    const padding = 48;
    const safeW = Math.max(radius * 2 + 10, width - padding * 2);
    const safeH = Math.max(radius * 2 + 10, height - padding * 2);

    let bestX = padding + Math.random() * safeW;
    let bestY = padding + Math.random() * safeH;

    for (let attempt = 0; attempt < 25; attempt++) {
      const candidateX = padding + Math.random() * safeW;
      const candidateY = padding + Math.random() * safeH;
      const overlaps = existing.some((t, idx) => {
        if (idx === excludeIndex) return false;
        return Math.hypot(candidateX - t.x, candidateY - t.y) < radius * 2.8;
      });
      if (!overlaps) {
        bestX = candidateX;
        bestY = candidateY;
        break;
      }
    }

    return {
      id: Math.random(),
      x: bestX,
      y: bestY,
      radius,
      spawnTime: performance.now(),
      color: '#FF9900',
    };
  }, []);

  // Initialize targets for Flick mode
  const initFlickTargets = useCallback(() => {
    const newTargets: FlickTarget[] = [];
    const count = 4; // 3~5 targets as per PDF specification

    for (let i = 0; i < count; i++) {
      newTargets.push(createNonOverlappingTarget(newTargets));
    }
    targets.current = newTargets;
    targetHistory.current = newTargets.map((t) => ({
      id: t.id,
      x: t.x,
      y: t.y,
      radius: t.radius,
      status: 'active',
    }));
  }, [createNonOverlappingTarget]);

  // Handle Mute toggle
  const toggleSound = () => {
    const muted = soundEngine.toggleMute();
    setIsMuted(muted);
  };

  // Start Grid Flick Mode
  const startFlickGame = useCallback(() => {
    setIsPlaying(true);
    setIsGameOver(false);
    setShowSprayReport(false);
    setReportImageUrl('');
    setShareFeedback(null);
    setTimeLeft(flickDuration);
    setShotsFired(0);
    setShotsHit(0);
    setCombo(0);
    setMaxCombo(0);
    setReactionTimes([]);
    setScore(0);
    decals.current = [];
    sparks.current = [];
    initFlickTargets();
  }, [flickDuration, initFlickTargets]);

  // Reset Spray Mode
  const resetSpray = useCallback(() => {
    if (sprayIntervalRef.current) clearInterval(sprayIntervalRef.current);
    sprayShotCount.current = 0;
    setSprayBulletIndex(0);
    setSprayActive(false);
    setSprayFinished(false);
    setShowSprayReport(false);
    setReportImageUrl('');
    setShareFeedback(null);
    setSprayMatchScore(0);
    setSprayPixelVariance(0);
    setSprayHitsOnTarget(0);
    sprayUserOffsets.current = [];
    decals.current = [];
    sparks.current = [];
    soundEngine.playReload();
  }, []);

  // Timer countdown for Flick Mode
  useEffect(() => {
    if (!isPlaying || mode !== 'flick') return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setIsPlaying(false);
          setIsGameOver(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isPlaying, mode]);

  // Add spark effect
  const addSparks = (x: number, y: number, color: string = '#FFCC00', count: number = 8) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 4;
      sparks.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: 15 + Math.random() * 15,
        color,
      });
    }
  };

  // Perform single AK47 Shot in Spray Mode
  const fireSprayBullet = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const bulletIdx = sprayShotCount.current;
    if (bulletIdx >= 30) {
      if (sprayIntervalRef.current) clearInterval(sprayIntervalRef.current);
      setSprayActive(false);
      setSprayFinished(true);
      calculateSprayMetrics();
      return;
    }

    soundEngine.playAK47Shot();
    muzzleFlash.current = 4;
    screenShake.current = {
      x: (Math.random() - 0.5) * 4,
      y: (Math.random() - 0.5) * 4,
    };

    const recoil = AK47_RECOIL_PATTERN[bulletIdx];
    const centerTargetX = canvasSize.current.width / 2;
    const centerTargetY = canvasSize.current.height / 2;

    // Actual bullet hit calculation:
    // If user held mouse still, bullet hits at center + recoil.
    // If user moved mouse by (userDx, userDy), impact is center + recoil - userCompensation.
    const userOffset = {
      x: mousePos.current.x - sprayStartPosition.current.x,
      y: mousePos.current.y - sprayStartPosition.current.y,
    };
    sprayUserOffsets.current.push(userOffset);

    // Bullet impact coordinates on screen:
    // User moves mouse opposite to recoil to cancel it out:
    const impactX = centerTargetX + recoil.x + userOffset.x;
    const impactY = centerTargetY + recoil.y + userOffset.y;

    // Check if bullet landed within target center (radius 35)
    const distFromCenter = Math.hypot(impactX - centerTargetX, impactY - centerTargetY);
    const isTargetHit = distFromCenter <= 45;

    if (isTargetHit) {
      if (distFromCenter <= 18) {
        soundEngine.playDink();
      } else {
        soundEngine.playBodyHit();
      }
      addSparks(impactX, impactY, '#00FF00', 6);
    } else {
      addSparks(impactX, impactY, '#FF9900', 5);
    }

    decals.current.push({
      x: impactX,
      y: impactY,
      type: isTargetHit ? 'hit' : 'bullet',
      alpha: 1,
      bulletIndex: bulletIdx + 1,
    });

    sprayShotCount.current += 1;
    setSprayBulletIndex(sprayShotCount.current);
  }, []);

  // Calculate final spray metrics after 30 rounds
  const calculateSprayMetrics = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const centerTargetX = canvasSize.current.width / 2;
    const centerTargetY = canvasSize.current.height / 2;

    let hitsOnTarget = 0;
    let totalDistVariance = 0;
    let recoilCompAlignment = 0;

    const recordedDecals = decals.current.slice(-30);
    recordedDecals.forEach((decal, i) => {
      const dist = Math.hypot(decal.x - centerTargetX, decal.y - centerTargetY);
      totalDistVariance += dist;
      if (dist <= 45) {
        hitsOnTarget++;
      }

      // Check user offset alignment with theoretical ideal compensation
      if (i < AK47_RECOIL_PATTERN.length && sprayUserOffsets.current[i]) {
        const ideal = AK47_RECOIL_PATTERN[i];
        const user = sprayUserOffsets.current[i];
        const compError = Math.hypot(user.x - ideal.compX, user.y - ideal.compY);
        // Inverse error mapping (0 error = 100%, 80px error = 0%)
        const bulletScore = Math.max(0, 100 - (compError / 80) * 100);
        recoilCompAlignment += bulletScore;
      }
    });

    const avgVariance = recordedDecals.length ? totalDistVariance / recordedDecals.length : 0;
    const finalAlignment = recordedDecals.length ? recoilCompAlignment / recordedDecals.length : 0;

    setSprayHitsOnTarget(hitsOnTarget);
    setSprayPixelVariance(Math.round(avgVariance));
    setSprayMatchScore(Math.round(finalAlignment));
  };

  // Canvas Mouse Click / Fire Handler
  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const { x, y } = getCanvasCoords(e.clientX, e.clientY);
    mousePos.current = { x, y };

    if (mode === 'flick') {
      if (!isPlaying) {
        startFlickGame();
        return;
      }

      setShotsFired((prev) => prev + 1);
      soundEngine.playAK47Shot();
      muzzleFlash.current = 3;

      // Check hit against active targets (closest target first if adjacent)
      let hitIndex = -1;
      let bestDist = Infinity;
      for (let i = 0; i < targets.current.length; i++) {
        const t = targets.current[i];
        const dist = Math.hypot(x - t.x, y - t.y);
        if (dist <= t.radius && dist < bestDist) {
          hitIndex = i;
          bestDist = dist;
        }
      }

      if (hitIndex !== -1) {
        const hitTarget = targets.current[hitIndex];
        const reaction = Math.round(performance.now() - hitTarget.spawnTime);
        setReactionTimes((prev) => [...prev, reaction]);
        setShotsHit((prev) => prev + 1);

        setCombo((prev) => {
          const next = prev + 1;
          setMaxCombo((m) => Math.max(m, next));
          return next;
        });

        // Score based on reaction speed & combo
        const speedBonus = Math.max(50, 400 - Math.min(350, reaction));
        setScore((prev) => prev + speedBonus * 2);

        soundEngine.playDink();
        addSparks(x, y, '#00FF00', 12);

        decals.current.push({
          x,
          y,
          type: 'hit',
          alpha: 1,
        });

        // Mark hit target in session history and record new respawned target
        const histEntry = targetHistory.current.find((h) => h.id === hitTarget.id);
        if (histEntry) {
          histEntry.status = 'hit';
        }

        // Respawn target in a new non-overlapping location
        const respawned = createNonOverlappingTarget(targets.current, hitIndex);
        targets.current[hitIndex] = respawned;
        targetHistory.current.push({
          id: respawned.id,
          x: respawned.x,
          y: respawned.y,
          radius: respawned.radius,
          status: 'active',
        });
      } else {
        // Missed shot
        setCombo(0);
        soundEngine.playBodyHit();
        addSparks(x, y, '#888888', 4);
        decals.current.push({
          x,
          y,
          type: 'bullet',
          alpha: 0.9,
        });
      }
    } else if (mode === 'spray') {
      // Start 30-round spray
      if (sprayActive) return;
      isMouseDown.current = true;
      sprayStartPosition.current = { x, y };
      sprayUserOffsets.current = [];
      decals.current = [];
      sprayShotCount.current = 0;
      setSprayBulletIndex(0);
      setSprayFinished(false);
      setSprayActive(true);

      // Fire first bullet immediately
      fireSprayBullet();

      // CS2 AK-47 fires at 600 RPM = 1 bullet every 100ms
      sprayIntervalRef.current = setInterval(() => {
        if (!isMouseDown.current || sprayShotCount.current >= 30) {
          if (sprayIntervalRef.current) clearInterval(sprayIntervalRef.current);
          setSprayActive(false);
          setSprayFinished(true);
          calculateSprayMetrics();
          return;
        }
        fireSprayBullet();
      }, 100);
    }
  };

  const handleCanvasMouseUp = () => {
    isMouseDown.current = false;
    if (mode === 'spray' && sprayActive) {
      if (sprayIntervalRef.current) clearInterval(sprayIntervalRef.current);
      setSprayActive(false);
      setSprayFinished(true);
      calculateSprayMetrics();
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    mousePos.current = getCanvasCoords(e.clientX, e.clientY);
  };

  // Sync Canvas Backing Resolution 1:1 with CSS Display Size (with DPR support)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const logicalW = Math.round(rect.width);
      const logicalH = Math.round(rect.height);

      canvas.width = Math.round(logicalW * dpr);
      canvas.height = Math.round(logicalH * dpr);
      canvasSize.current = { width: logicalW, height: logicalH, dpr };

      // Clamp active targets and history inside resized boundaries
      const padding = 48;
      targets.current = targets.current.map((t) => ({
        ...t,
        x: Math.min(Math.max(padding, t.x), Math.max(padding, logicalW - padding)),
        y: Math.min(Math.max(padding, t.y), Math.max(padding, logicalH - padding)),
      }));
      targetHistory.current = targetHistory.current.map((t) => ({
        ...t,
        x: Math.min(Math.max(padding, t.x), Math.max(padding, logicalW - padding)),
        y: Math.min(Math.max(padding, t.y), Math.max(padding, logicalH - padding)),
      }));
    };

    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(canvas);
    window.addEventListener('resize', syncSize);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', syncSize);
    };
  }, []);

  // Main Canvas Render Loop (60 FPS)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;

    const render = () => {
      const { width, height, dpr } = canvasSize.current;

      // Handle DPR Scaling & Screen Shake
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (screenShake.current.x !== 0 || screenShake.current.y !== 0) {
        ctx.translate(screenShake.current.x, screenShake.current.y);
        screenShake.current.x *= 0.7;
        screenShake.current.y *= 0.7;
        if (Math.abs(screenShake.current.x) < 0.1) screenShake.current.x = 0;
        if (Math.abs(screenShake.current.y) < 0.1) screenShake.current.y = 0;
      }

      // 1. Draw Map Background
      ctx.fillStyle = currentMap.bgColor;
      ctx.fillRect(0, 0, width, height);

      // Subtle Tactical Grid
      ctx.strokeStyle = currentMap.gridColor;
      ctx.lineWidth = 1;
      const gridSize = 40;
      for (let x = 0; x < width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Map Vignette & Border
      ctx.strokeStyle = '#1F293D';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, width, height);

      // 2. Draw Mode Specifics
      if (mode === 'flick') {
        // Draw Flick Targets
        if (isPlaying) {
          targets.current.forEach((t) => {
            const age = performance.now() - t.spawnTime;
            const pulse = 1 + Math.sin(age * 0.008) * 0.05;

            // Outer ring
            ctx.beginPath();
            ctx.arc(t.x, t.y, t.radius * pulse, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255, 153, 0, 0.2)';
            ctx.fill();
            ctx.strokeStyle = '#FF9900';
            ctx.lineWidth = 2;
            ctx.stroke();

            // Headshot core
            ctx.beginPath();
            ctx.arc(t.x, t.y, t.radius * 0.55, 0, Math.PI * 2);
            ctx.fillStyle = '#FF9900';
            ctx.fill();

            // Inner crosshair pip
            ctx.beginPath();
            ctx.arc(t.x, t.y, 2.5, 0, Math.PI * 2);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
          });
        }
      } else if (mode === 'spray') {
        // Draw Spray Target Silhouette in Center
        const cx = width / 2;
        const cy = height / 2;

        // Outer Torso / Target Rings
        ctx.beginPath();
        ctx.arc(cx, cy, 50, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(20, 24, 40, 0.7)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 153, 0, 0.3)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Chest Zone
        ctx.beginPath();
        ctx.arc(cx, cy, 32, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 153, 0, 0.08)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 153, 0, 0.6)';
        ctx.stroke();

        // Headshot Zone (Bullseye)
        ctx.beginPath();
        ctx.arc(cx, cy, 15, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 0, 60, 0.25)';
        ctx.fill();
        ctx.strokeStyle = '#FF003C';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Bullseye cross lines
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - 20, cy);
        ctx.lineTo(cx + 20, cy);
        ctx.moveTo(cx, cy - 20);
        ctx.lineTo(cx, cy + 20);
        ctx.stroke();

        // Recoil Trajectory Guide (Ghost Pattern / Counter-Recoil Guide)
        if (showRecoilGuide) {
          // 1. Natural Recoil Path (Where bullets go if no compensation)
          ctx.beginPath();
          AK47_RECOIL_PATTERN.forEach((p, idx) => {
            const rx = cx + p.x;
            const ry = cy + p.y;
            if (idx === 0) ctx.moveTo(rx, ry);
            else ctx.lineTo(rx, ry);
          });
          ctx.strokeStyle = 'rgba(255, 80, 80, 0.35)';
          ctx.lineWidth = 2;
          ctx.setLineDash([3, 4]);
          ctx.stroke();
          ctx.setLineDash([]);

          // 2. Counter-Recoil Mouse Inverted Path (Green compensation line)
          ctx.beginPath();
          AK47_RECOIL_PATTERN.forEach((p, idx) => {
            const ix = cx + p.compX;
            const iy = cy + p.compY;
            if (idx === 0) ctx.moveTo(ix, iy);
            else ctx.lineTo(ix, iy);
          });
          ctx.strokeStyle = 'rgba(0, 255, 0, 0.5)';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Highlight current active bullet step along compensation path
          if (sprayActive && sprayBulletIndex < AK47_RECOIL_PATTERN.length) {
            const cur = AK47_RECOIL_PATTERN[sprayBulletIndex];
            ctx.beginPath();
            ctx.arc(cx + cur.compX, cy + cur.compY, 5, 0, Math.PI * 2);
            ctx.fillStyle = '#00FF00';
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        }
      }

      // 3. Draw Decals (Bullet Holes & Hit Marks)
      decals.current.forEach((d) => {
        if (d.type === 'hit') {
          // Dink / Headshot Decal
          ctx.beginPath();
          ctx.arc(d.x, d.y, 6, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(0, 255, 0, ${d.alpha * 0.7})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(255, 255, 255, ${d.alpha})`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else {
          // Standard Bullet Hole with metallic rim
          ctx.beginPath();
          ctx.arc(d.x, d.y, 3.5, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(15, 15, 18, ${d.alpha})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(255, 153, 0, ${d.alpha * 0.8})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // In Spray mode, render bullet number badge next to hole
        if (mode === 'spray' && d.bulletIndex) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
          ctx.font = '9px monospace';
          ctx.fillText(`${d.bulletIndex}`, d.x + 5, d.y - 4);
        }
      });

      // 4. Draw Sparks
      for (let i = sparks.current.length - 1; i >= 0; i--) {
        const s = sparks.current[i];
        s.x += s.vx;
        s.y += s.vy;
        s.life++;
        const alpha = Math.max(0, 1 - s.life / s.maxLife);
        ctx.fillStyle = s.color;
        ctx.globalAlpha = alpha;
        ctx.fillRect(s.x, s.y, 2, 2);
        ctx.globalAlpha = 1;
        if (s.life >= s.maxLife) {
          sparks.current.splice(i, 1);
        }
      }

      // 5. Draw Muzzle Flash Effect
      if (muzzleFlash.current > 0) {
        ctx.fillStyle = `rgba(255, 200, 50, ${muzzleFlash.current * 0.08})`;
        ctx.fillRect(0, 0, width, height);
        muzzleFlash.current--;
      }

      // 6. Draw Standard CS2 Crosshair (+) only when enabled
      if (showCrosshair) {
        const mx = mousePos.current.x;
        const my = mousePos.current.y;
        const cLen = crosshairLength;
        const cGap = crosshairGap;
        const cThick = crosshairThickness;

      // Draw 1px black outline for contrast
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = cThick + 2;

      // Top line
      ctx.beginPath();
      ctx.moveTo(mx, my - cGap);
      ctx.lineTo(mx, my - cGap - cLen);
      ctx.stroke();

      // Bottom line
      ctx.beginPath();
      ctx.moveTo(mx, my + cGap);
      ctx.lineTo(mx, my + cGap + cLen);
      ctx.stroke();

      // Left line
      ctx.beginPath();
      ctx.moveTo(mx - cGap, my);
      ctx.lineTo(mx - cGap - cLen, my);
      ctx.stroke();

      // Right line
      ctx.beginPath();
      ctx.moveTo(mx + cGap, my);
      ctx.lineTo(mx + cGap + cLen, my);
      ctx.stroke();

      // Draw Colored Inner Crosshair Line
      ctx.strokeStyle = crosshairColor;
      ctx.lineWidth = cThick;

      // Top
      ctx.beginPath();
      ctx.moveTo(mx, my - cGap);
      ctx.lineTo(mx, my - cGap - cLen);
      ctx.stroke();

      // Bottom
      ctx.beginPath();
      ctx.moveTo(mx, my + cGap);
      ctx.lineTo(mx, my + cGap + cLen);
      ctx.stroke();

      // Left
      ctx.beginPath();
      ctx.moveTo(mx - cGap, my);
      ctx.lineTo(mx - cGap - cLen, my);
      ctx.stroke();

      // Right
      ctx.beginPath();
      ctx.moveTo(mx + cGap, my);
      ctx.lineTo(mx + cGap + cLen, my);
      ctx.stroke();
      }

      ctx.restore();
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [mode, currentMap, crosshairColor, crosshairLength, crosshairGap, crosshairThickness, showRecoilGuide, isPlaying, sprayActive, sprayBulletIndex, showCrosshair]);

  // Metric Computations
  const accuracy = shotsFired > 0 ? Math.round((shotsHit / shotsFired) * 100) : 0;
  const elapsedSec = flickDuration - timeLeft;
  const kps = elapsedSec > 0 ? (shotsHit / elapsedSec).toFixed(2) : '0.00';
  const avgReaction =
    reactionTimes.length > 0
      ? Math.round(reactionTimes.reduce((a, b) => a + b, 0) / reactionTimes.length)
      : 0;

  // Rank Calculation
  const getFlickRank = useCallback(() => {
    if (accuracy >= 92 && Number(kps) >= 2.2) return { title: 'THE GLOBAL ELITE', color: '#FFD700', tier: 'S+' };
    if (accuracy >= 85 && Number(kps) >= 1.8) return { title: 'SUPREME MASTER FIRST CLASS', color: '#FF9900', tier: 'S' };
    if (accuracy >= 75 && Number(kps) >= 1.4) return { title: 'LEGENDARY EAGLE', color: '#00E5FF', tier: 'A' };
    if (accuracy >= 65) return { title: 'MASTER GUARDIAN ELITE', color: '#A855F7', tier: 'B' };
    return { title: 'GOLD NOVA III', color: '#9CA3AF', tier: 'C' };
  }, [accuracy, kps]);

  const getSprayRank = useCallback(() => {
    if (sprayMatchScore >= 85 && sprayHitsOnTarget >= 24) return { title: 'AK-47 RECOIL MASTER', color: '#FFD700', tier: 'S+' };
    if (sprayMatchScore >= 70 && sprayHitsOnTarget >= 18) return { title: 'SPRAY SPECIALIST', color: '#38BDF8', tier: 'S' };
    if (sprayMatchScore >= 50 && sprayHitsOnTarget >= 12) return { title: 'RIFLE CONTROLLER', color: '#F59E0B', tier: 'A' };
    return { title: 'TACTICAL TRAINEE', color: '#9CA3AF', tier: 'B' };
  }, [sprayMatchScore, sprayHitsOnTarget]);

  const buildReportCard = useCallback(
    (targetMode: 'flick' | 'spray') => {
      const rank = targetMode === 'flick' ? getFlickRank() : getSprayRank();
      const url = generateAimReportImage({
        mode: targetMode,
        mapName: currentMap.name,
        accentColor: currentMap.accentColor,
        rankTitle: rank.title,
        rankTier: rank.tier,
        rankColor: rank.color,
        canvasWidth: canvasSize.current.width,
        canvasHeight: canvasSize.current.height,
        decals: decals.current.map((d) => ({
          x: d.x,
          y: d.y,
          type: d.type,
          bulletIndex: d.bulletIndex,
        })),
        targets: targetHistory.current.map((t) => ({
          id: t.id,
          x: t.x,
          y: t.y,
          radius: t.radius,
          status: t.status,
        })),
        durationSec: flickDuration,
        score,
        accuracy,
        shotsHit,
        shotsFired,
        kps,
        avgReaction,
        maxCombo,
        sprayMatchScore,
        sprayPixelVariance,
        sprayHitsOnTarget,
        sprayRoundsFired: sprayBulletIndex,
      });
      setReportImageUrl(url);
    },
    [
      getFlickRank,
      getSprayRank,
      currentMap.name,
      currentMap.accentColor,
      flickDuration,
      score,
      accuracy,
      shotsHit,
      shotsFired,
      kps,
      avgReaction,
      maxCombo,
      sprayMatchScore,
      sprayPixelVariance,
      sprayHitsOnTarget,
      sprayBulletIndex,
    ]
  );

  // Auto-generate PNG Result Sheet when Grid Flick finishes
  useEffect(() => {
    if (mode === 'flick' && isGameOver) {
      buildReportCard('flick');
    }
  }, [mode, isGameOver, buildReportCard]);

  // Auto-generate & display PNG Result Sheet when Spray finishes (>= 3 rounds)
  useEffect(() => {
    if (mode === 'spray' && sprayFinished && sprayBulletIndex >= 3) {
      buildReportCard('spray');
      setShowSprayReport(true);
    }
  }, [mode, sprayFinished, sprayBulletIndex, buildReportCard]);

  const handleDownloadReportImage = () => {
    const url = reportImageUrl;
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = `cs2-ak47-${mode}-report-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setShareFeedback('PNG 이미지로 저장되었습니다.');
  };

  const handleShareReportImage = async () => {
    if (!reportImageUrl) return;
    try {
      const res = await fetch(reportImageUrl);
      const blob = await res.blob();
      const file = new File([blob], `cs2-ak47-${mode}-report.png`, { type: 'image/png' });

      if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: 'CS2 AK-47 에임 트레이너 사격 결과지',
          text:
            mode === 'flick'
              ? `Grid Flick (${flickDuration}초) · 점수 ${score} · 명중률 ${accuracy}% · 평균 반응 ${avgReaction}ms`
              : `Spray Tracer (${sprayBulletIndex}발) · 반동 일치율 ${sprayMatchScore}% · 유효 타격 ${sprayHitsOnTarget}/${sprayBulletIndex}`,
          files: [file],
        });
        setShareFeedback('결과 이미지를 공유했습니다.');
        return;
      }

      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        setShareFeedback('결과 이미지가 클립보드에 복사되었습니다.');
        return;
      }
    } catch {
      // Fallback to text summary copy
    }

    try {
      const summary =
        mode === 'flick'
          ? `[CS2 AK-47 Grid Flick 결과] ${getFlickRank().title} (Tier ${getFlickRank().tier}) · 점수 ${score} · 명중률 ${accuracy}% · KPS ${kps} · 반응속도 ${avgReaction}ms`
          : `[CS2 AK-47 Spray Tracer 결과] ${getSprayRank().title} (Tier ${getSprayRank().tier}) · 반동 일치율 ${sprayMatchScore}% · 유효 타격 ${sprayHitsOnTarget}/${sprayBulletIndex}`;
      await navigator.clipboard.writeText(summary);
      setShareFeedback('사격 결과 요약이 클립보드에 복사되었습니다.');
    } catch {
      setShareFeedback('이미지 저장 버튼을 눌러 파일로 저장해 주세요.');
    }
  };

  return (
    <section id="aim-lab" className="scroll-mt-16 w-full bg-[#090B10] text-white py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-t border-white/[0.08]">
      <div className="max-w-7xl mx-auto">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-8 pb-6 border-b border-white/[0.08] gap-4">
          <div>
            <div className="text-xs font-mono text-[#F59E0B] mb-2">
              Interactive Aim Engine
            </div>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight font-display text-white">
              AK-47 2D 에임 트레이너
            </h2>
            <p className="text-sm text-gray-400 mt-1.5 max-w-2xl">
              초탄 반응 속도를 측정하는 Grid Flick(기본 10초)과 AK-47 30발 T자형 반동 보정 트레이서를 브라우저에서 즉시 훈련할 수 있습니다.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center bg-[#10131B] p-1 rounded-md border border-white/[0.08]">
              <button
                onClick={() => {
                  setMode('flick');
                  setIsPlaying(false);
                  setIsGameOver(false);
                }}
                className={`min-h-[44px] sm:min-h-0 flex items-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'flick'
                    ? 'bg-[#F59E0B] text-black'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <Target className="w-3.5 h-3.5" />
                <span>Grid Flick</span>
              </button>
              <button
                onClick={() => {
                  setMode('spray');
                  setIsPlaying(false);
                  setIsGameOver(false);
                  resetSpray();
                }}
                className={`min-h-[44px] sm:min-h-0 flex items-center gap-1.5 px-3.5 py-2.5 sm:py-2 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                  mode === 'spray'
                    ? 'bg-[#38BDF8] text-black'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <Flame className="w-3.5 h-3.5" />
                <span>Spray Tracer (30발)</span>
              </button>
            </div>

            <button
              onClick={toggleSound}
              aria-label={isMuted ? '음소거 해제' : '음소거'}
              className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 p-2.5 flex items-center justify-center bg-[#10131B] border border-white/[0.08] rounded-md text-gray-300 hover:text-[#F59E0B] transition-colors cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-[#F59E0B]" />}
            </button>
          </div>
        </div>

        {/* Unified Workstation Container */}
        <div className="bg-[#10131B] border border-white/[0.08] rounded-xl overflow-hidden">
          {/* Top Control Bar with Hairline Dividers */}
          <div className="grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-white/[0.07] border-b border-white/[0.07]">
            {/* Map Theme */}
            <div className="p-3.5">
              <span className="text-xs sm:text-[11px] font-mono text-gray-400 flex items-center gap-1.5 mb-2">
                <MapPin className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-[#F59E0B]" />
                <span>맵 배경 테마</span>
              </span>
              <div className="grid grid-cols-4 gap-1">
                {(Object.keys(MAP_THEMES) as Array<keyof typeof MAP_THEMES>).map((k) => {
                  const map = MAP_THEMES[k];
                  return (
                    <button
                      key={map.id}
                      onClick={() => setCurrentMap(map)}
                      className={`min-h-[44px] sm:min-h-0 py-2.5 sm:py-1.5 text-xs sm:text-[11px] font-medium rounded transition-colors cursor-pointer ${
                        currentMap.id === map.id
                          ? 'bg-[#F59E0B]/20 text-[#F59E0B] font-semibold'
                          : 'bg-black/30 text-gray-400 hover:text-white'
                      }`}
                    >
                      {map.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Crosshair Toggle */}
            <div className="p-3.5">
              <div className="flex items-center justify-between text-xs sm:text-[11px] font-mono text-gray-400 mb-2">
                <span className="flex items-center gap-1">
                  <Crosshair className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-gray-400" />
                  <span>조준선</span>
                </span>
                <span className={showCrosshair ? 'text-[#00FF00]' : 'text-gray-500'}>
                  {showCrosshair ? '십자가 ON' : '일반 커서'}
                </span>
              </div>
              <button
                onClick={() => setShowCrosshair(!showCrosshair)}
                className={`w-full min-h-[44px] sm:min-h-0 py-2.5 sm:py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  showCrosshair
                    ? 'bg-[#00FF00]/15 text-[#00FF00] border border-[#00FF00]/40'
                    : 'bg-black/30 text-gray-300 hover:text-white'
                }`}
              >
                {showCrosshair ? '십자가 조준선 끄기' : '십자가 조준선 켜기'}
              </button>
            </div>

            {/* Mode Config */}
            {mode === 'flick' ? (
              <div className="p-3.5">
                <span className="text-xs sm:text-[11px] font-mono text-gray-400 block mb-2">
                  제한 시간
                </span>
                <div className="flex items-center gap-1.5">
                  {[10, 30, 60].map((sec) => (
                    <button
                      key={sec}
                      onClick={() => {
                        setFlickDuration(sec);
                        setTimeLeft(sec);
                        setIsPlaying(false);
                      }}
                      className={`flex-1 min-h-[44px] sm:min-h-0 py-2.5 sm:py-1.5 text-xs font-mono rounded transition-colors cursor-pointer ${
                        flickDuration === sec
                          ? 'bg-[#F59E0B]/20 text-[#F59E0B] font-semibold'
                          : 'bg-black/30 text-gray-400 hover:text-white'
                      }`}
                    >
                      {sec}초{sec === 10 ? '(기본)' : ''}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-3.5">
                <span className="text-xs sm:text-[11px] font-mono text-gray-400 block mb-2">
                  반동 가이드 라인
                </span>
                <button
                  onClick={() => setShowRecoilGuide(!showRecoilGuide)}
                  className={`w-full min-h-[44px] sm:min-h-0 py-2.5 sm:py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                    showRecoilGuide
                      ? 'bg-[#38BDF8]/15 text-[#38BDF8]'
                      : 'bg-black/30 text-gray-400 hover:text-white'
                  }`}
                >
                  {showRecoilGuide ? '가이드 ON (역보정 선)' : '가이드 OFF (실전)'}
                </button>
              </div>
            )}

            {/* Start / Reload Action */}
            <div className="p-3.5 flex items-center">
              {mode === 'flick' ? (
                <button
                  onClick={isPlaying ? () => setIsPlaying(false) : startFlickGame}
                  className={`w-full min-h-[44px] sm:min-h-0 py-3 sm:py-2.5 px-4 text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                    isPlaying
                      ? 'bg-red-600 hover:bg-red-700 text-white'
                      : 'bg-[#F59E0B] hover:bg-[#D97706] text-black'
                  }`}
                >
                  {isPlaying ? (
                    <>
                      <RotateCcw className="w-4 h-4" />
                      <span>훈련 중단</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>Grid Flick 시작</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  onClick={resetSpray}
                  className="w-full min-h-[44px] sm:min-h-0 py-3 sm:py-2.5 px-4 text-xs font-semibold rounded-md bg-[#38BDF8] hover:bg-[#0EA5E9] text-black transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>탄창 재장전 (30/30)</span>
                </button>
              )}
            </div>
          </div>

          {/* Docked Real-Time Telemetry HUD Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 divide-x divide-white/[0.06] bg-[#0B0D14] border-b border-white/[0.07] font-mono-nums">
            {mode === 'flick' ? (
              <>
                <div className="px-4 py-3">
                  <span className="text-xs sm:text-[11px] font-mono text-gray-500 block">남은 시간</span>
                  <span className={`text-xl font-bold ${timeLeft <= 5 && isPlaying ? 'text-red-400' : 'text-white'}`}>
                    {timeLeft}s
                  </span>
                </div>
                <div className="px-4 py-3">
                  <span className="text-xs sm:text-[11px] font-mono text-gray-500 block">명중률</span>
                  <span className="text-xl font-bold text-[#F59E0B]">{accuracy}%</span>
                </div>
                <div className="px-4 py-3">
                  <span className="text-xs sm:text-[11px] font-mono text-gray-500 block">초당 타격 (KPS)</span>
                  <span className="text-xl font-bold text-[#38BDF8]">{kps}</span>
                </div>
                <div className="px-4 py-3">
                  <span className="text-xs sm:text-[11px] font-mono text-gray-500 block">평균 반응속도</span>
                  <span className="text-xl font-bold text-white">{avgReaction} ms</span>
                </div>
                <div className="px-4 py-3">
                  <span className="text-xs sm:text-[11px] font-mono text-gray-500 block">헤드샷 콤보</span>
                  <span className="text-xl font-bold text-white">{combo}x</span>
                </div>
                <div className="px-4 py-3">
                  <span className="text-xs sm:text-[11px] font-mono text-gray-500 block">총점</span>
                  <span className="text-xl font-bold text-white">{score}</span>
                </div>
              </>
            ) : (
              <>
                <div className="px-4 py-3">
                  <span className="text-xs sm:text-[11px] font-mono text-gray-500 block">남은 탄약</span>
                  <span className="text-xl font-bold text-[#F59E0B]">
                    {30 - sprayBulletIndex} / 30
                  </span>
                </div>
                <div className="px-4 py-3">
                  <span className="text-xs sm:text-[11px] font-mono text-gray-500 block">반동 일치율</span>
                  <span className="text-xl font-bold text-white">
                    {sprayFinished ? `${sprayMatchScore}%` : '대기'}
                  </span>
                </div>
                <div className="px-4 py-3">
                  <span className="text-xs sm:text-[11px] font-mono text-gray-500 block">탄착 오차</span>
                  <span className="text-xl font-bold text-[#38BDF8]">
                    {sprayFinished ? `±${sprayPixelVariance}px` : '-'}
                  </span>
                </div>
                <div className="px-4 py-3">
                  <span className="text-xs sm:text-[11px] font-mono text-gray-500 block">유효 타격</span>
                  <span className="text-xl font-bold text-white">
                    {sprayFinished ? `${sprayHitsOnTarget} / 30` : `${sprayShotCount.current}발`}
                  </span>
                </div>
                <div className="px-4 py-3 col-span-2 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs sm:text-[11px] font-mono text-gray-500 block">조작 안내</span>
                    <span className="text-xs text-gray-300">
                      좌클릭 홀드 후 녹색 보정선을 따라 당기세요.
                    </span>
                  </div>
                  {sprayFinished && sprayBulletIndex >= 3 && (
                    <button
                      onClick={() => {
                        buildReportCard('spray');
                        setShowSprayReport(true);
                      }}
                      className="min-h-[44px] sm:min-h-0 px-3 py-2 sm:py-1.5 bg-[#38BDF8]/15 hover:bg-[#38BDF8]/25 border border-[#38BDF8]/40 text-[#38BDF8] text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer"
                    >
                      결과지 보기
                    </button>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Canvas Viewport Container */}
          <div className="relative w-full bg-black">
            <canvas
              ref={canvasRef}
              width={900}
              height={520}
              onMouseDown={handleCanvasMouseDown}
              onMouseUp={handleCanvasMouseUp}
              onMouseMove={handleCanvasMouseMove}
              className={`w-full h-[450px] sm:h-[520px] block select-none ${showCrosshair ? 'cursor-none' : 'cursor-default'}`}
            />

            {/* Start Overlay */}
            {mode === 'flick' && !isPlaying && !isGameOver && (
              <div className="absolute inset-0 bg-[#090B10]/70 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center">
                <h3 className="text-2xl font-bold font-display text-white mb-2">
                  AK-47 Grid Flick ({flickDuration}초)
                </h3>
                <p className="text-sm text-gray-300 max-w-md mb-6 leading-relaxed">
                  캔버스 내 타겟을 정확한 커서 위치로 클릭해 격파하세요. 완료 시 이미지로 저장 및 공유할 수 있는 사격 결과지가 생성됩니다.
                </p>
                <button
                  onClick={startFlickGame}
                  className="min-h-[44px] px-7 py-3 bg-[#F59E0B] hover:bg-[#D97706] text-black font-semibold text-sm rounded-md transition-colors cursor-pointer"
                >
                  훈련 시작 ({flickDuration}초)
                </button>
              </div>
            )}

            {/* Shareable & Downloadable Result Sheet Overlay (Flick & Spray) */}
            {((mode === 'flick' && isGameOver) || (mode === 'spray' && showSprayReport)) && (
              <div className="absolute inset-0 bg-[#090B10]/92 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto">
                <div className="bg-[#10131B] border border-white/[0.12] rounded-xl p-4 sm:p-5 max-w-xl w-full shadow-2xl">
                  <div className="flex items-center justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2 text-xs font-mono text-gray-300">
                      <Trophy className="w-4 h-4 text-[#F59E0B]" />
                      <span>
                        {mode === 'flick' ? 'AK-47 GRID FLICK 사격 결과지' : 'AK-47 SPRAY TRACER 사격 결과지'}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        if (mode === 'flick') setIsGameOver(false);
                        else setShowSprayReport(false);
                      }}
                      aria-label="결과지 닫기"
                      className="min-w-[44px] min-h-[44px] sm:min-w-0 sm:min-h-0 flex items-center justify-center p-1 text-gray-400 hover:text-white rounded transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Generated 1200x675 PNG Result Card Preview */}
                  {reportImageUrl && (
                    <div className="w-full aspect-[16/9] rounded-lg overflow-hidden border border-white/[0.1] bg-[#07090D] mb-3.5">
                      <img
                        src={reportImageUrl}
                        alt="CS2 AK-47 사격 결과지"
                        className="w-full h-full object-contain block"
                      />
                    </div>
                  )}

                  {shareFeedback && (
                    <div className="mb-3 px-3 py-1.5 rounded bg-[#38BDF8]/12 border border-[#38BDF8]/30 text-[#38BDF8] text-xs font-medium flex items-center justify-center gap-1.5">
                      <Check className="w-3.5 h-3.5" />
                      <span>{shareFeedback}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      onClick={handleDownloadReportImage}
                      className="min-h-[44px] sm:min-h-0 py-2.5 px-3 bg-[#F59E0B] hover:bg-[#D97706] text-black font-semibold text-xs rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>이미지 저장</span>
                    </button>
                    <button
                      onClick={handleShareReportImage}
                      className="min-h-[44px] sm:min-h-0 py-2.5 px-3 bg-[#38BDF8] hover:bg-[#0EA5E9] text-black font-semibold text-xs rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>공유 / 복사</span>
                    </button>
                    <button
                      onClick={mode === 'flick' ? startFlickGame : resetSpray}
                      className="min-h-[44px] sm:min-h-0 py-2.5 px-3 bg-white/[0.08] hover:bg-white/[0.14] text-white font-semibold text-xs rounded-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>다시 도전</span>
                    </button>
                    <button
                      onClick={() => {
                        if (mode === 'flick') {
                          setMode('spray');
                          setIsGameOver(false);
                          resetSpray();
                        } else {
                          setMode('flick');
                          setShowSprayReport(false);
                          setIsPlaying(false);
                        }
                      }}
                      className="min-h-[44px] sm:min-h-0 py-2.5 px-3 bg-white/[0.05] hover:bg-white/[0.1] text-gray-200 font-semibold text-xs rounded-md transition-colors cursor-pointer"
                    >
                      {mode === 'flick' ? '스프레이 연습' : 'Flick 연습'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Spray Mode Guide Overlay */}
            {mode === 'spray' && !showSprayReport && (
              <div className="absolute top-4 left-4 bg-[#090B10]/85 backdrop-blur-sm border border-white/[0.08] rounded-lg p-3 text-xs font-mono pointer-events-none">
                <div className="text-[#F59E0B] font-semibold mb-1">
                  AK-47 30발 T자형 반동
                </div>
                <p className="text-gray-400 text-xs sm:text-[11px] leading-relaxed">
                  1~10발: 아래로 당김 · 11~20발: 좌측 보정 · 21~30발: 우측 보정
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="mt-3 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-500 gap-2">
          <span>Web Audio API 실시간 합성 사운드 적용</span>
          <span className="font-mono">1:1 Canvas Pointer Sync</span>
        </div>
      </div>
    </section>
  );
};
