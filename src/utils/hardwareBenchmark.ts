export interface HardwareOption {
  id: string;
  label: string;
  cap: number;
  note: string;
}

export interface RamOption {
  id: string;
  label: string;
  multiplier: number;
  low1Factor: number;
  note: string;
}

export interface PresetOption {
  id: string;
  label: string;
  multiplier: number;
  gpuScale: number;
}

export const CPU_OPTIONS: HardwareOption[] = [
  { id: 'i5_7th', label: 'Intel Core i5-7500 / 8400 (최소 사양)', cap: 85, note: '4~6코어 구형 CPU' },
  { id: 'i5_10th', label: 'Intel Core i5-10400F (10세대)', cap: 120, note: '5v5 교전/연막 기준 ~120 FPS 상한' },
  { id: 'r5_5600', label: 'AMD Ryzen 5 5600 / i5-12400F', cap: 165, note: '메인스트림 144Hz 방어' },
  { id: 'i5_13th', label: 'Intel Core i5-13600K / Ryzen 5 7600', cap: 235, note: '고클럭/대용량 캐시 게이밍' },
  { id: 'i7_14th', label: 'Intel Core i7-14700K', cap: 295, note: '하이엔드 경쟁전 240Hz+' },
  { id: 'r7_x3d', label: 'AMD Ryzen 7 7800X3D / 9800X3D', cap: 390, note: '3D V-Cache CS2 최상위' },
];

export const GPU_OPTIONS: HardwareOption[] = [
  { id: 'gtx1060', label: 'NVIDIA GTX 1060 6GB', cap: 88, note: '1080p 최소/중옵 구동' },
  { id: 'gtx1660s', label: 'NVIDIA GTX 1660 SUPER', cap: 112, note: '엔트리 1080p 게이밍' },
  { id: 'rtx3060', label: 'NVIDIA RTX 3060 12GB', cap: 145, note: '1080p High 표준 GPU' },
  { id: 'rtx4060', label: 'NVIDIA RTX 4060 / 3070', cap: 205, note: '고주사율 1080p/1440p 대응' },
  { id: 'rtx4070', label: 'NVIDIA RTX 4070 SUPER', cap: 290, note: '240Hz+ QHD/FHD 하이엔드' },
  { id: 'rtx4080', label: 'NVIDIA RTX 4080 / 4090', cap: 420, note: 'GPU 병목 없음' },
];

export const RAM_OPTIONS: RamOption[] = [
  { id: '8gb', label: '8 GB (싱글 채널 · 스터터링 주의)', multiplier: 0.78, low1Factor: 0.52, note: '메모리 부족으로 1% Low 급락' },
  { id: '16gb', label: '16 GB Dual-Channel (DDR4/DDR5)', multiplier: 1.0, low1Factor: 0.68, note: 'CS2 권장 듀얼 채널 구성' },
  { id: '32gb', label: '32 GB Dual-Channel (고클럭 튜닝)', multiplier: 1.04, low1Factor: 0.72, note: '안정적인 1% Low 프레임 유지' },
];

export const PRESET_OPTIONS: PresetOption[] = [
  { id: '1080p_high', label: '1080p High (높음)', multiplier: 1.0, gpuScale: 1.0 },
  { id: '1080p_low', label: '1080p Low (프로 경쟁)', multiplier: 1.12, gpuScale: 1.25 },
  { id: '1440p_high', label: '1440p QHD High', multiplier: 0.94, gpuScale: 0.72 },
];

export interface BenchmarkEstimate {
  avgFps: number;
  low1Fps: number;
  bottleneck: 'CPU' | 'GPU' | 'RAM' | 'BALANCED';
  bottleneckDetail: string;
  monitorTier: string;
  monitorColor: string;
}

export function estimateCs2Performance(
  cpuId: string,
  gpuId: string,
  ramId: string,
  presetId: string = '1080p_high'
): BenchmarkEstimate {
  const cpu = CPU_OPTIONS.find((c) => c.id === cpuId) ?? CPU_OPTIONS[1];
  const gpu = GPU_OPTIONS.find((g) => g.id === gpuId) ?? GPU_OPTIONS[2];
  const ram = RAM_OPTIONS.find((r) => r.id === ramId) ?? RAM_OPTIONS[1];
  const preset = PRESET_OPTIONS.find((p) => p.id === presetId) ?? PRESET_OPTIONS[0];

  const effectiveCpuCap = cpu.cap * preset.multiplier;
  const effectiveGpuCap = gpu.cap * preset.gpuScale;
  const baseFps = Math.min(effectiveCpuCap, effectiveGpuCap);
  const avgFps = Math.max(30, Math.round(baseFps * ram.multiplier));
  const low1Fps = Math.max(20, Math.round(avgFps * ram.low1Factor));

  let bottleneck: BenchmarkEstimate['bottleneck'] = 'BALANCED';
  let bottleneckDetail = 'CPU·GPU 밸런스 양호';

  if (ram.id === '8gb') {
    bottleneck = 'RAM';
    bottleneckDetail = '8GB 싱글 채널 메모리 병목 (16GB 듀얼 권장)';
  } else if (effectiveCpuCap < effectiveGpuCap * 0.92) {
    bottleneck = 'CPU';
    bottleneckDetail = `CPU 제한 (${cpu.label.split(' (')[0]} 기준 5v5 교전 상한)`;
  } else if (effectiveGpuCap < effectiveCpuCap * 0.92) {
    bottleneck = 'GPU';
    bottleneckDetail = `GPU 제한 (${gpu.label.replace('NVIDIA ', '')} 렌더링 상한)`;
  }

  let monitorTier = '60Hz 구동';
  let monitorColor = 'text-yellow-400';

  if (avgFps >= 240) {
    monitorTier = '240Hz+ Ready';
    monitorColor = 'text-[#00FF00]';
  } else if (avgFps >= 144) {
    monitorTier = '144Hz 안정';
    monitorColor = 'text-[#00E5FF]';
  } else if (avgFps >= 110) {
    monitorTier = '120Hz 권장';
    monitorColor = 'text-[#FF9900]';
  } else if (avgFps < 75) {
    monitorTier = '60Hz 최소';
    monitorColor = 'text-red-400';
  }

  return {
    avgFps,
    low1Fps,
    bottleneck,
    bottleneckDetail,
    monitorTier,
    monitorColor,
  };
}
