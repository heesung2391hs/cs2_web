/**
 * CS2 AK-47 30-Bullet Recoil Pattern & Map Themes
 * Realistic CS2 spray pattern offset values (dx, dy in pixels from origin)
 * and corresponding compensation coordinates (pull mouse opposite).
 */

export interface BulletOffset {
  bullet: number;
  x: number; // Recoil offset X (relative to crosshair)
  y: number; // Recoil offset Y (relative to crosshair)
  compX: number; // Counter-recoil mouse movement X
  compY: number; // Counter-recoil mouse movement Y
}

// 30 rounds AK-47 pattern normalized to standard 500x500 canvas center
export const AK47_RECOIL_PATTERN: BulletOffset[] = [
  { bullet: 1,  x: 0,    y: 0,    compX: 0,    compY: 0 },
  { bullet: 2,  x: 0,    y: -14,  compX: 0,    compY: 14 },
  { bullet: 3,  x: 1,    y: -32,  compX: -1,   compY: 32 },
  { bullet: 4,  x: -2,   y: -54,  compX: 2,    compY: 54 },
  { bullet: 5,  x: -4,   y: -78,  compX: 4,    compY: 78 },
  { bullet: 6,  x: -7,   y: -104, compX: 7,    compY: 104 },
  { bullet: 7,  x: -8,   y: -128, compX: 8,    compY: 128 },
  { bullet: 8,  x: -6,   y: -148, compX: 6,    compY: 148 },
  { bullet: 9,  x: -2,   y: -164, compX: 2,    compY: 164 },
  { bullet: 10, x: 6,    y: -176, compX: -6,   compY: 176 },
  { bullet: 11, x: 16,   y: -180, compX: -16,  compY: 180 },
  { bullet: 12, x: 28,   y: -178, compX: -28,  compY: 178 },
  { bullet: 13, x: 42,   y: -172, compX: -42,  compY: 172 },
  { bullet: 14, x: 54,   y: -168, compX: -54,  compY: 168 },
  { bullet: 15, x: 63,   y: -166, compX: -63,  compY: 166 },
  { bullet: 16, x: 67,   y: -167, compX: -67,  compY: 167 },
  { bullet: 17, x: 62,   y: -172, compX: -62,  compY: 172 },
  { bullet: 18, x: 48,   y: -176, compX: -48,  compY: 176 },
  { bullet: 19, x: 28,   y: -180, compX: -28,  compY: 180 },
  { bullet: 20, x: 6,    y: -183, compX: -6,   compY: 183 },
  { bullet: 21, x: -16,  y: -184, compX: 16,   compY: 184 },
  { bullet: 22, x: -38,  y: -183, compX: 38,   compY: 183 },
  { bullet: 23, x: -56,  y: -181, compX: 56,   compY: 181 },
  { bullet: 24, x: -68,  y: -178, compX: 68,   compY: 178 },
  { bullet: 25, x: -74,  y: -175, compX: 74,   compY: 175 },
  { bullet: 26, x: -71,  y: -174, compX: 71,   compY: 174 },
  { bullet: 27, x: -58,  y: -176, compX: 58,   compY: 176 },
  { bullet: 28, x: -36,  y: -179, compX: 36,   compY: 179 },
  { bullet: 29, x: -14,  y: -181, compX: 14,   compY: 181 },
  { bullet: 30, x: 4,    y: -180, compX: -4,   compY: 180 },
];

export interface MapTheme {
  id: 'dust2' | 'mirage' | 'inferno' | 'nuke';
  name: string;
  nameKr: string;
  description: string;
  bgColor: string;
  gridColor: string;
  wallTexture: string;
  accentColor: string;
}

export const MAP_THEMES: Record<string, MapTheme> = {
  dust2: {
    id: 'dust2',
    name: 'Dust II',
    nameKr: '더스트 II',
    description: '황토색 모래사막과 석회암 건축물',
    bgColor: '#1c1813',
    gridColor: 'rgba(212, 172, 117, 0.12)',
    wallTexture: 'rgba(189, 143, 85, 0.25)',
    accentColor: '#FF9900',
  },
  mirage: {
    id: 'mirage',
    name: 'Mirage',
    nameKr: '미라지',
    description: '모로코풍 벽돌 모래색과 테라코타',
    bgColor: '#1d1512',
    gridColor: 'rgba(224, 130, 90, 0.12)',
    wallTexture: 'rgba(196, 102, 60, 0.25)',
    accentColor: '#FF6B4A',
  },
  inferno: {
    id: 'inferno',
    name: 'Inferno',
    nameKr: '인페르노',
    description: '어두운 이탈리아 돌길과 와인 저장고',
    bgColor: '#141416',
    gridColor: 'rgba(160, 160, 175, 0.1)',
    wallTexture: 'rgba(90, 90, 105, 0.3)',
    accentColor: '#EAB308',
  },
  nuke: {
    id: 'nuke',
    name: 'Nuke',
    nameKr: '누크',
    description: '원자력 발전소 철제 금속 & 방사능 옐로우',
    bgColor: '#0f171d',
    gridColor: 'rgba(0, 229, 255, 0.1)',
    wallTexture: 'rgba(40, 80, 100, 0.3)',
    accentColor: '#00E5FF',
  },
};
