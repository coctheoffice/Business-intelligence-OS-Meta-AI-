import { GnColormap, GnSwatchFinish } from '../types/os';

export interface SwatchSpec {
  id: GnSwatchFinish;
  label: string;
  hex: string;
  gradientCss: string;
  specularGain: number;
  deltaETolerance: number;
}

export const GN_SWATCHES: SwatchSpec[] = [
  {
    id: 'emerald',
    label: 'emerald',
    hex: '#0A5C3F',
    gradientCss: 'linear-gradient(135deg, #06402B 0%, #0A5C3F 60%, #107551 100%)',
    specularGain: 0.34,
    deltaETolerance: 0.45,
  },
  {
    id: 'gold',
    label: 'gold',
    hex: '#D4AF37',
    gradientCss: 'linear-gradient(135deg, #B89122 0%, #D4AF37 55%, #EAD06E 100%)',
    specularGain: 0.78,
    deltaETolerance: 0.55,
  },
  {
    id: 'silver',
    label: 'silver',
    hex: '#C0CBCE',
    gradientCss: 'linear-gradient(135deg, #98A5AA 0%, #C0CBCE 55%, #E4ECEE 100%)',
    specularGain: 0.85,
    deltaETolerance: 0.40,
  },
  {
    id: 'orange',
    label: 'orange',
    hex: '#FF5A00',
    gradientCss: 'linear-gradient(135deg, #D94800 0%, #FF5A00 60%, #FF7D33 100%)',
    specularGain: 0.48,
    deltaETolerance: 0.50,
  },
  {
    id: 'sapphire',
    label: 'sapphire',
    hex: '#0B1D4A',
    gradientCss: 'linear-gradient(135deg, #071333 0%, #0B1D4A 60%, #163278 100%)',
    specularGain: 0.42,
    deltaETolerance: 0.42,
  },
  {
    id: 'rose gold',
    label: 'rose gold',
    hex: '#C98E84',
    gradientCss: 'linear-gradient(135deg, #A96B62 0%, #D49B91 50%, #F1C9C1 100%)',
    specularGain: 0.72,
    deltaETolerance: 0.58,
  },
  {
    id: 'pearl white',
    label: 'pearl white',
    hex: '#F2EFE9',
    gradientCss: 'linear-gradient(135deg, #DEDAD1 0%, #F7F5F0 52%, #E8E3D9 100%)',
    specularGain: 0.65,
    deltaETolerance: 0.35,
  },
  {
    id: 'cyan',
    label: 'cyan',
    hex: '#00E5FF',
    gradientCss: 'linear-gradient(135deg, #00B8D4 0%, #00E5FF 60%, #6DF2FF 100%)',
    specularGain: 0.52,
    deltaETolerance: 0.48,
  },
];

// Lanczos approximation for Gamma(z), z > 0
export function gammaFn(z: number): number {
  const p = [
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.PI / (Math.sin(Math.PI * z) * gammaFn(1 - z));
  }
  let x = z - 1;
  let a = 0.99999999999980993;
  for (let i = 0; i < p.length; i++) {
    a += p[i] / (x + i + 1);
  }
  const t = x + p.length - 0.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a;
}

export function signedPow(val: number, exp: number): number {
  const s = val < 0 ? -1 : val > 0 ? 1 : 0;
  return s * Math.pow(Math.abs(val), exp);
}

export interface MotherGnMetrics {
  area2D: number;
  normalizedAreaFactor: number;
  volume3D: number;
  maxResidualError: number;
  th6Reference: number;
  s28Ratio: number;
  packingEfficiency: number;
}

export function computeMotherGnMetrics(
  nx: number,
  ny: number,
  nz: number,
  a: number,
  b: number,
  c: number
): MotherGnMetrics {
  const safeNx = Math.max(0.1, nx);
  const safeNy = Math.max(0.1, ny);
  const safeNz = Math.max(0.1, nz);
  const safeA = Math.max(0.1, a);
  const safeB = Math.max(0.1, b);
  const safeC = Math.max(0.1, c);

  // Exact Dirichlet integral for |x/a|^nx + |y/b|^ny <= 1
  const factor2D =
    (4 * gammaFn(1 + 1 / safeNx) * gammaFn(1 + 1 / safeNy)) /
    gammaFn(1 + 1 / safeNx + 1 / safeNy);
  const area2D = safeA * safeB * factor2D;

  // Exact Dirichlet integral for |x/a|^nx + |y/b|^ny + |z/c|^nz <= 1
  const factor3D =
    (8 * gammaFn(1 + 1 / safeNx) * gammaFn(1 + 1 / safeNy) * gammaFn(1 + 1 / safeNz)) /
    gammaFn(1 + 1 / safeNx + 1 / safeNy + 1 / safeNz);
  const volume3D = safeA * safeB * safeC * factor3D;

  // Boundary residual verification across 180 parametric sample points
  let maxResidualError = 0;
  const samples = 180;
  for (let i = 0; i < samples; i++) {
    const t = (i / samples) * Math.PI * 2;
    const cosT = Math.cos(t);
    const sinT = Math.sin(t);
    const x = safeA * signedPow(cosT, 2 / safeNx);
    const y = safeB * signedPow(sinT, 2 / safeNy);
    const lhs =
      Math.pow(Math.abs(x / safeA), safeNx) + Math.pow(Math.abs(y / safeB), safeNy);
    const err = Math.abs(lhs - 1);
    if (err > maxResidualError) {
      maxResidualError = err;
    }
  }

  return {
    area2D,
    normalizedAreaFactor: factor2D,
    volume3D,
    maxResidualError,
    th6Reference: 23.131455,
    s28Ratio: 22 / 28,
    packingEfficiency: factor2D / 4, // ratio vs bounding rectangle 4ab
  };
}

export function sampleSuperellipsePoints(
  nx: number,
  ny: number,
  a: number,
  b: number,
  steps = 160
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  const safeNx = Math.max(0.1, Math.min(80, nx));
  const safeNy = Math.max(0.1, Math.min(80, ny));
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = a * signedPow(Math.cos(t), 2 / safeNx);
    const y = b * signedPow(Math.sin(t), 2 / safeNy);
    pts.push({ x, y });
  }
  return pts;
}

type RgbStop = [number, [number, number, number]];

const COLORMAP_STOPS: Record<GnColormap, RgbStop[]> = {
  parula: [
    [0.0, [53, 42, 135]],
    [0.2, [2, 98, 224]],
    [0.45, [19, 159, 210]],
    [0.7, [102, 198, 128]],
    [0.88, [231, 189, 54]],
    [1.0, [249, 251, 14]],
  ],
  turbo: [
    [0.0, [48, 18, 59]],
    [0.2, [40, 188, 235]],
    [0.45, [162, 252, 60]],
    [0.72, [254, 185, 39]],
    [1.0, [122, 4, 3]],
  ],
  jet: [
    [0.0, [0, 0, 143]],
    [0.25, [0, 143, 255]],
    [0.5, [127, 255, 127]],
    [0.75, [255, 143, 0]],
    [1.0, [143, 0, 0]],
  ],
};

export function sampleColormapRgb(colormap: GnColormap, tRaw: number): string {
  const t = Math.max(0, Math.min(1, tRaw));
  const stops = COLORMAP_STOPS[colormap];
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (t >= t0 && t <= t1) {
      const f = t1 === t0 ? 0 : (t - t0) / (t1 - t0);
      const r = Math.round(c0[0] + (c1[0] - c0[0]) * f);
      const g = Math.round(c0[1] + (c1[1] - c0[1]) * f);
      const b = Math.round(c0[2] + (c1[2] - c0[2]) * f);
      return `rgb(${r}, ${g}, ${b})`;
    }
  }
  const last = stops[stops.length - 1][1];
  return `rgb(${last[0]}, ${last[1]}, ${last[2]})`;
}

export function getColormapGradientCss(colormap: GnColormap): string {
  const stops = COLORMAP_STOPS[colormap]
    .map(([pos, [r, g, b]]) => `rgb(${r}, ${g}, ${b}) ${Math.round(pos * 100)}%`)
    .join(', ');
  return `linear-gradient(90deg, ${stops})`;
}
