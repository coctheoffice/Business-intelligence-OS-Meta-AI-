import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarPlus,
  Check,
  Database,
  Hexagon,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import {
  GnColormap,
  GnSwatchFinish,
  GnVerdict,
  GnVerificationRecord,
  GnVerificationScope,
  TaskItem,
} from '../types/os';
import {
  computeMotherGnMetrics,
  getColormapGradientCss,
  GN_SWATCHES,
  sampleColormapRgb,
  sampleSuperellipsePoints,
  signedPow,
} from '../lib/gnGeometryMath';
import { GnLabVerifyResponse, requestGnLabVerification } from '../lib/aiClient';

export interface CreateVerificationInput {
  certificateCode: string;
  sampleName: string;
  verificationScope: GnVerificationScope;
  exponentNx: number;
  exponentNy: number;
  exponentNz: number;
  semiAxisA: number;
  semiAxisB: number;
  semiAxisC: number;
  colormap: GnColormap;
  swatchFinish: GnSwatchFinish;
  viewAzimuth: number;
  viewElevation: number;
  computedArea: number;
  computedVolume: number;
  maxResidualError: number;
  verdict: GnVerdict;
  aiLabReport: string;
  notes: string;
}

interface GnLabViewProps {
  verifications: GnVerificationRecord[];
  globalSearch: string;
  onCreateVerification: (input: CreateVerificationInput) => Promise<void>;
  onUpdateVerification: (
    id: string,
    patch: Partial<Omit<GnVerificationRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteVerification: (id: string) => Promise<void>;
  onLoadBenchmarkSuite: () => Promise<void>;
  onCreateFollowUpTask: (input: {
    customerId: string;
    customerName: string;
    title: string;
    description: string;
    priority: TaskItem['priority'];
    dueDate: string;
    durationMinutes: number;
  }) => Promise<void>;
  onScheduleLabVideoReview: (record: {
    sampleName: string;
    certificateCode: string;
    summary: string;
  }) => Promise<void>;
}

const REFERENCE_PLATE_PATH =
  '/assets/aistudio/Meta_AI_914424222_1562444669251954_4825754901729901879_n_20261121_093824.webp_145ed694.jpg';

const SCOPES: GnVerificationScope[] = [
  '3D Superellipsoid',
  '2D Superellipse',
  'Colormap & Swatch',
  'Mother Gn Theorem',
];

const COLORMAPS: GnColormap[] = ['parula', 'turbo', 'jet'];

interface LabPreset {
  id: string;
  label: string;
  sampleName: string;
  scope: GnVerificationScope;
  nx: number;
  ny: number;
  nz: number;
  a: number;
  b: number;
  c: number;
  colormap: GnColormap;
  swatch: GnSwatchFinish;
}

const LAB_PRESETS: LabPreset[] = [
  {
    id: 'n2-superellipsoid',
    label: 'n=2 · 3D Superellipsoid',
    sampleName: '3D Superellipsoid Reference — n=2',
    scope: '3D Superellipsoid',
    nx: 2,
    ny: 2,
    nz: 2,
    a: 1.4,
    b: 1.15,
    c: 0.95,
    colormap: 'parula',
    swatch: 'sapphire',
  },
  {
    id: 'n1-diamond',
    label: 'n=1 · Diamond',
    sampleName: '2D Astroid Diamond Verification — n=1',
    scope: '2D Superellipse',
    nx: 1,
    ny: 1,
    nz: 1,
    a: 1.2,
    b: 1.2,
    c: 1.0,
    colormap: 'turbo',
    swatch: 'orange',
  },
  {
    id: 'th6-benchmark',
    label: 'Th6 · A(6) = 23.131',
    sampleName: 'Mother Gn Th6 Benchmark — n=6',
    scope: 'Mother Gn Theorem',
    nx: 6,
    ny: 6,
    nz: 6,
    a: 2.45,
    b: 2.45,
    c: 1.6,
    colormap: 'parula',
    swatch: 'cyan',
  },
  {
    id: 'n-inf-rect',
    label: 'n=∞ · Superbox',
    sampleName: 'Asymptotic Rectangle / Superbox — n=24',
    scope: 'Colormap & Swatch',
    nx: 24,
    ny: 24,
    nz: 24,
    a: 1.35,
    b: 1.1,
    c: 1.0,
    colormap: 'jet',
    swatch: 'gold',
  },
];

function computeLocalVerdict(residual: number, nx: number, ny: number): GnVerdict {
  if (residual > 0.01) return 'failed';
  if (residual > 1e-4 || Math.abs(nx - ny) > 8) return 'tolerance_warning';
  return 'verified';
}

export const GnLabView: React.FC<GnLabViewProps> = ({
  verifications,
  globalSearch,
  onCreateVerification,
  onUpdateVerification,
  onDeleteVerification,
  onLoadBenchmarkSuite,
  onCreateFollowUpTask,
  onScheduleLabVideoReview,
}) => {
  const [sampleName, setSampleName] = useState('3D Superellipsoid Reference — n=2');
  const [verificationScope, setVerificationScope] =
    useState<GnVerificationScope>('3D Superellipsoid');
  const [exponentNx, setExponentNx] = useState(2);
  const [exponentNy, setExponentNy] = useState(2);
  const [exponentNz, setExponentNz] = useState(2);
  const [semiAxisA, setSemiAxisA] = useState(1.4);
  const [semiAxisB, setSemiAxisB] = useState(1.15);
  const [semiAxisC, setSemiAxisC] = useState(0.95);
  const [colormap, setColormap] = useState<GnColormap>('parula');
  const [swatchFinish, setSwatchFinish] = useState<GnSwatchFinish>('sapphire');
  const [viewAzimuth, setViewAzimuth] = useState(35);
  const [viewElevation, setViewElevation] = useState(22);
  const [notes, setNotes] = useState(
    'Isometric view(35, 22) calibration against MATLAB parula reference and Mother Gn boundary.'
  );

  const [viewportTab, setViewportTab] = useState<'workbench' | 'plate'>('workbench');
  const [plateLoadFailed, setPlateLoadFailed] = useState(false);
  const [activeCertId, setActiveCertId] = useState<string | null>(null);
  const [verdictFilter, setVerdictFilter] = useState<'all' | GnVerdict>('all');
  const [probeCoords, setProbeCoords] = useState<{ x: number; y: number } | null>(null);

  const [isSaving, setIsSaving] = useState(false);
  const [isLoadingSuite, setIsLoadingSuite] = useState(false);
  const [isVerifyingAi, setIsVerifyingAi] = useState(false);
  const [aiResult, setAiResult] = useState<GnLabVerifyResponse | null>(null);
  const [addedTaskIdx, setAddedTaskIdx] = useState<Record<number, boolean>>({});
  const [labError, setLabError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStateRef = useRef<{ active: boolean; startX: number; startY: number; az: number; el: number }>({
    active: false,
    startX: 0,
    startY: 0,
    az: 35,
    el: 22,
  });

  const metrics = useMemo(
    () =>
      computeMotherGnMetrics(
        exponentNx,
        exponentNy,
        exponentNz,
        semiAxisA,
        semiAxisB,
        semiAxisC
      ),
    [exponentNx, exponentNy, exponentNz, semiAxisA, semiAxisB, semiAxisC]
  );

  const localVerdict = useMemo(
    () => computeLocalVerdict(metrics.maxResidualError, exponentNx, exponentNy),
    [metrics.maxResidualError, exponentNx, exponentNy]
  );

  const activeSwatch = useMemo(
    () => GN_SWATCHES.find((s) => s.id === swatchFinish) || GN_SWATCHES[0],
    [swatchFinish]
  );

  const activeCertificate = useMemo(
    () => verifications.find((v) => v.id === activeCertId) || null,
    [verifications, activeCertId]
  );

  const filteredCertificates = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return verifications.filter((item) => {
      if (verdictFilter !== 'all' && item.verdict !== verdictFilter) return false;
      if (!q) return true;
      return (
        item.sampleName.toLowerCase().includes(q) ||
        item.certificateCode.toLowerCase().includes(q) ||
        item.verificationScope.toLowerCase().includes(q) ||
        item.swatchFinish.toLowerCase().includes(q)
      );
    });
  }, [verifications, verdictFilter, globalSearch]);

  // Draw isometric 3D superellipsoid on Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || viewportTab !== 'workbench') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const cssW = 460;
    const cssH = 310;
    if (canvas.width !== cssW * dpr || canvas.height !== cssH * dpr) {
      canvas.width = cssW * dpr;
      canvas.height = cssH * dpr;
    }
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const az = (viewAzimuth * Math.PI) / 180;
    const el = (viewElevation * Math.PI) / 180;

    // Normalize display bounding radius so high semi-axes stay framed cleanly
    const maxAxis = Math.max(semiAxisA, semiAxisB, semiAxisC, 0.5);
    const sx = semiAxisA / maxAxis;
    const sy = semiAxisB / maxAxis;
    const sz = semiAxisC / maxAxis;

    const project = (x: number, y: number, z: number) => {
      // MATLAB view(az, el) projection convention
      const rx = x * Math.cos(az) + y * Math.sin(az);
      const ry = -x * Math.sin(az) + y * Math.cos(az);
      const py = ry * Math.sin(el) + z * Math.cos(el);
      const depth = ry * Math.cos(el) - z * Math.sin(el);
      const scale = 104;
      return {
        u: cssW / 2 + rx * scale,
        v: cssH / 2 - py * scale + 6,
        depth,
      };
    };

    // Subtle coordinate box & colored X (red), Y (green), Z (blue) axes
    const origin = project(-1.15, -1.15, -1.05);
    const xEnd = project(1.3, -1.15, -1.05);
    const yEnd = project(-1.15, 1.3, -1.05);
    const zEnd = project(-1.15, -1.15, 1.25);

    const drawAxis = (
      from: { u: number; v: number },
      to: { u: number; v: number },
      color: string,
      label: string
    ) => {
      ctx.beginPath();
      ctx.moveTo(from.u, from.v);
      ctx.lineTo(to.u, to.v);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.font = '600 11px JetBrains Mono, monospace';
      ctx.fillText(label, to.u + 4, to.v + 3);
    };

    drawAxis(origin, xEnd, '#DC2626', 'X');
    drawAxis(origin, yEnd, '#16A34A', 'Y');
    drawAxis(origin, zEnd, '#0F6CBD', 'Z');

    // Parametric superellipsoid grid
    const uSteps = 28;
    const vSteps = 18;
    const safeNx = Math.max(0.2, Math.min(28, exponentNx));
    const safeNy = Math.max(0.2, Math.min(28, exponentNy));
    const safeNz = Math.max(0.2, Math.min(28, exponentNz));

    const grid: Array<Array<{ u: number; v: number; depth: number; zNorm: number }>> = [];
    for (let i = 0; i <= vSteps; i++) {
      const phi = -Math.PI / 2 + (i / vSteps) * Math.PI;
      const cosPhi = Math.cos(phi);
      const sinPhi = Math.sin(phi);
      const row: Array<{ u: number; v: number; depth: number; zNorm: number }> = [];
      for (let j = 0; j <= uSteps; j++) {
        const theta = -Math.PI + (j / uSteps) * Math.PI * 2;
        const x = sx * signedPow(cosPhi, 2 / safeNz) * signedPow(Math.cos(theta), 2 / safeNx);
        const y = sy * signedPow(cosPhi, 2 / safeNz) * signedPow(Math.sin(theta), 2 / safeNy);
        const z = sz * signedPow(sinPhi, 2 / safeNz);
        const p = project(x, y, z);
        const zNorm = (z / sz + 1) / 2;
        row.push({ ...p, zNorm });
      }
      grid.push(row);
    }

    const quads: Array<{
      pts: Array<{ u: number; v: number }>;
      depth: number;
      zNorm: number;
    }> = [];

    for (let i = 0; i < vSteps; i++) {
      for (let j = 0; j < uSteps; j++) {
        const p00 = grid[i][j];
        const p10 = grid[i + 1][j];
        const p11 = grid[i + 1][j + 1];
        const p01 = grid[i][j + 1];
        const avgDepth = (p00.depth + p10.depth + p11.depth + p01.depth) / 4;
        const avgZ = (p00.zNorm + p10.zNorm + p11.zNorm + p01.zNorm) / 4;
        quads.push({
          pts: [p00, p10, p11, p01],
          depth: avgDepth,
          zNorm: avgZ,
        });
      }
    }

    // Painter's algorithm back-to-front
    quads.sort((q1, q2) => q1.depth - q2.depth);

    for (const q of quads) {
      ctx.beginPath();
      ctx.moveTo(q.pts[0].u, q.pts[0].v);
      ctx.lineTo(q.pts[1].u, q.pts[1].v);
      ctx.lineTo(q.pts[2].u, q.pts[2].v);
      ctx.lineTo(q.pts[3].u, q.pts[3].v);
      ctx.closePath();
      ctx.fillStyle = sampleColormapRgb(colormap, q.zNorm);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.42)';
      ctx.lineWidth = 0.65;
      ctx.stroke();
    }

    ctx.restore();
  }, [
    viewportTab,
    exponentNx,
    exponentNy,
    exponentNz,
    semiAxisA,
    semiAxisB,
    semiAxisC,
    colormap,
    viewAzimuth,
    viewElevation,
  ]);

  const applyPreset = (preset: LabPreset) => {
    setSampleName(preset.sampleName);
    setVerificationScope(preset.scope);
    setExponentNx(preset.nx);
    setExponentNy(preset.ny);
    setExponentNz(preset.nz);
    setSemiAxisA(preset.a);
    setSemiAxisB(preset.b);
    setSemiAxisC(preset.c);
    setColormap(preset.colormap);
    setSwatchFinish(preset.swatch);
    setViewAzimuth(35);
    setViewElevation(22);
    setAiResult(null);
    setActiveCertId(null);
  };

  const loadCertificateToConsole = (cert: GnVerificationRecord) => {
    setActiveCertId(cert.id);
    setSampleName(cert.sampleName);
    setVerificationScope(cert.verificationScope);
    setExponentNx(cert.exponentNx);
    setExponentNy(cert.exponentNy);
    setExponentNz(cert.exponentNz);
    setSemiAxisA(cert.semiAxisA);
    setSemiAxisB(cert.semiAxisB);
    setSemiAxisC(cert.semiAxisC);
    setColormap(cert.colormap);
    setSwatchFinish(cert.swatchFinish);
    setViewAzimuth(cert.viewAzimuth);
    setViewElevation(cert.viewElevation);
    setNotes(cert.notes);
    setAiResult(
      cert.aiLabReport
        ? { verdict: cert.verdict, aiLabReport: cert.aiLabReport, recommendedTasks: [] }
        : null
    );
  };

  const handleSaveCertificate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!sampleName.trim()) return;
    setLabError(null);
    setIsSaving(true);
    try {
      const code = `GNL-${Math.floor(1000 + Math.random() * 9000)}`;
      const verdictToSave = aiResult?.verdict || localVerdict;
      const reportToSave =
        aiResult?.aiLabReport ||
        `Verified ${verificationScope} (nx=${exponentNx}, ny=${exponentNy}, nz=${exponentNz}) with residual ${metrics.maxResidualError.toExponential(2)} under ${colormap} colormap and ${swatchFinish} swatch.`;

      await onCreateVerification({
        certificateCode: code,
        sampleName: sampleName.trim().slice(0, 160),
        verificationScope,
        exponentNx,
        exponentNy,
        exponentNz,
        semiAxisA,
        semiAxisB,
        semiAxisC,
        colormap,
        swatchFinish,
        viewAzimuth,
        viewElevation,
        computedArea: Number(metrics.area2D.toFixed(6)),
        computedVolume: Number(metrics.volume3D.toFixed(6)),
        maxResidualError: Number(metrics.maxResidualError.toFixed(8)),
        verdict: verdictToSave,
        aiLabReport: reportToSave.slice(0, 2000),
        notes: notes.trim().slice(0, 2000),
      });
    } catch (err) {
      setLabError(err instanceof Error ? err.message : 'Unable to save verification certificate.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRunAiVerification = async () => {
    setLabError(null);
    setIsVerifyingAi(true);
    setAddedTaskIdx({});
    try {
      const res = await requestGnLabVerification({
        sampleName: sampleName.trim() || 'Supertech Gn Specimen',
        verificationScope,
        exponentNx,
        exponentNy,
        exponentNz,
        semiAxisA,
        semiAxisB,
        semiAxisC,
        colormap,
        swatchFinish,
        viewAzimuth,
        viewElevation,
        computedArea: Number(metrics.area2D.toFixed(6)),
        computedVolume: Number(metrics.volume3D.toFixed(6)),
        maxResidualError: Number(metrics.maxResidualError.toFixed(8)),
        notes,
      });
      setAiResult(res);

      if (activeCertificate) {
        await onUpdateVerification(activeCertificate.id, {
          verdict: res.verdict,
          aiLabReport: res.aiLabReport.slice(0, 2000),
        });
      }
    } catch (err) {
      setLabError(err instanceof Error ? err.message : 'Meta AI lab verification failed.');
    } finally {
      setIsVerifyingAi(false);
    }
  };

  const handleLoadSuite = async () => {
    setLabError(null);
    setIsLoadingSuite(true);
    try {
      await onLoadBenchmarkSuite();
    } catch (err) {
      setLabError(err instanceof Error ? err.message : 'Unable to load benchmark suite.');
    } finally {
      setIsLoadingSuite(false);
    }
  };

  // Canonical 2D Superellipse Family SVG paths matching diagram quadrants + active specimen overlay
  const familyCurves = useMemo(() => {
    const mapPoints = (
      pts: Array<{ x: number; y: number }>,
      cx: number,
      cy: number,
      scalePx: number
    ) =>
      pts
        .map(
          (p, idx) =>
            `${idx === 0 ? 'M' : 'L'} ${(cx + p.x * scalePx).toFixed(1)} ${(cy - p.y * scalePx).toFixed(1)}`
        )
        .join(' ') + ' Z';

    const n1 = mapPoints(sampleSuperellipsePoints(1, 1, 1.0, 1.15, 120), 105, 76, 46);
    const n2 = mapPoints(sampleSuperellipsePoints(2, 2, 1.15, 0.85, 120), 255, 76, 46);
    const n6 = mapPoints(sampleSuperellipsePoints(6, 6, 1.15, 0.88, 140), 115, 198, 46);
    const nInf = mapPoints(sampleSuperellipsePoints(36, 36, 1.0, 1.0, 140), 268, 198, 42);

    const normA = semiAxisA / Math.max(semiAxisA, semiAxisB, 0.5);
    const normB = semiAxisB / Math.max(semiAxisA, semiAxisB, 0.5);
    const liveOverlay = mapPoints(
      sampleSuperellipsePoints(exponentNx, exponentNy, normA, normB, 140),
      190,
      138,
      54
    );

    return { n1, n2, n6, nInf, liveOverlay };
  }, [exponentNx, exponentNy, semiAxisA, semiAxisB]);

  const effectiveVerdict = aiResult?.verdict || localVerdict;
  const verdictDisplay =
    effectiveVerdict === 'verified'
      ? { label: '● Verified', cls: 'text-emerald-600 dark:text-emerald-400' }
      : effectiveVerdict === 'tolerance_warning'
      ? { label: '▲ Tolerance Warning', cls: 'text-amber-600 dark:text-amber-400' }
      : { label: '✖ Out of Spec', cls: 'text-rose-600 dark:text-rose-400' };

  return (
    <div className="space-y-5">
      {/* Top Telemetry Ribbon */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Supertech Gn LAB · Verification Services
            </h2>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
              ·
            </span>
            <span className={`text-xs font-mono font-semibold ${verdictDisplay.cls}`}>
              {verdictDisplay.label}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Gn nD Geometry Theory · view({viewAzimuth}, {viewElevation}) · {colormap} colormap · {swatchFinish} swatch
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {verifications.length === 0 && (
            <button
              type="button"
              onClick={handleLoadSuite}
              disabled={isLoadingSuite}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5 text-[#0F6CBD]" />
              <span>{isLoadingSuite ? 'Loading Suite...' : 'Load Benchmark Suite'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleSaveCertificate()}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5 text-[#0F6CBD]" />
            <span>{isSaving ? 'Saving...' : 'Issue Certificate'}</span>
          </button>
          <button
            type="button"
            onClick={handleRunAiVerification}
            disabled={isVerifyingAi}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isVerifyingAi ? 'Verifying...' : 'Meta AI Lab Certify'}</span>
          </button>
        </div>
      </div>

      {labError && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-center justify-between gap-4 text-xs text-red-700 dark:text-red-300">
          <span>{labError}</span>
          <button type="button" onClick={() => setLabError(null)} className="font-medium underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Asymmetric Split Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Calibration & Parameter Column */}
        <form
          onSubmit={handleSaveCertificate}
          className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Specimen Calibration Parameters
            </h3>
            <button
              type="button"
              onClick={() => applyPreset(LAB_PRESETS[0])}
              title="Reset to n=2 baseline"
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          {/* Preset Selector */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Reference Presets
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {LAB_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="px-2.5 py-1.5 text-left text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 truncate transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">Specimen Name</span>
            <input
              type="text"
              required
              value={sampleName}
              onChange={(e) => setSampleName(e.target.value)}
              className="w-full px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
            />
          </label>

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Verification Scope
            </span>
            <select
              value={verificationScope}
              onChange={(e) => setVerificationScope(e.target.value as GnVerificationScope)}
              className="w-full px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
            >
              {SCOPES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>

          {/* Exponents nx, ny, nz */}
          <div className="space-y-2.5 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Mother Gn Exponents (n_x, n_y, n_z)
            </span>
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1 text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-mono">n_x</span>
                <input
                  type="number"
                  min={0.2}
                  max={60}
                  step={0.2}
                  value={exponentNx}
                  onChange={(e) => setExponentNx(Math.max(0.2, Number(e.target.value) || 0.2))}
                  className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-mono">n_y</span>
                <input
                  type="number"
                  min={0.2}
                  max={60}
                  step={0.2}
                  value={exponentNy}
                  onChange={(e) => setExponentNy(Math.max(0.2, Number(e.target.value) || 0.2))}
                  className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-mono">n_z</span>
                <input
                  type="number"
                  min={0.2}
                  max={60}
                  step={0.2}
                  value={exponentNz}
                  onChange={(e) => setExponentNz(Math.max(0.2, Number(e.target.value) || 0.2))}
                  className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>
          </div>

          {/* Semi-axes a, b, c */}
          <div className="space-y-2.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Semi-Axes (a, b, c)
            </span>
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1 text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-mono">a</span>
                <input
                  type="number"
                  min={0.2}
                  max={50}
                  step={0.05}
                  value={semiAxisA}
                  onChange={(e) => setSemiAxisA(Math.max(0.2, Number(e.target.value) || 0.2))}
                  className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-mono">b</span>
                <input
                  type="number"
                  min={0.2}
                  max={50}
                  step={0.05}
                  value={semiAxisB}
                  onChange={(e) => setSemiAxisB(Math.max(0.2, Number(e.target.value) || 0.2))}
                  className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-500 dark:text-slate-400 font-mono">c</span>
                <input
                  type="number"
                  min={0.2}
                  max={50}
                  step={0.05}
                  value={semiAxisC}
                  onChange={(e) => setSemiAxisC(Math.max(0.2, Number(e.target.value) || 0.2))}
                  className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>
          </div>

          {/* Isometric View Sliders */}
          <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <label className="block space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Azimuth</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {viewAzimuth}°
                </span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                value={viewAzimuth}
                onChange={(e) => setViewAzimuth(Number(e.target.value))}
                className="w-full accent-[#0F6CBD]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">Elevation</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {viewElevation}°
                </span>
              </div>
              <input
                type="range"
                min={-90}
                max={90}
                value={viewElevation}
                onChange={(e) => setViewElevation(Number(e.target.value))}
                className="w-full accent-[#0F6CBD]"
              />
            </label>
          </div>

          {/* Colormap Selector */}
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              MATLAB Colormap
            </span>
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {COLORMAPS.map((cm) => (
                <button
                  key={cm}
                  type="button"
                  onClick={() => setColormap(cm)}
                  className={`flex-1 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap ${
                    colormap === cm
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {cm}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Metrology Inspection Notes
            </span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
            />
          </label>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-2 px-4 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-60 rounded-md transition-colors"
          >
            {isSaving ? 'Issuing Certificate...' : 'Save Verification Certificate'}
          </button>
        </form>

        {/* Main Interactive Viewport Stage */}
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Gn nD Geometry Theory - Isometric + Colors
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                |x/{semiAxisA}|^{exponentNx} + |y/{semiAxisB}|^{exponentNy} = 1 · Swatch {activeSwatch.label} ({activeSwatch.hex})
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setViewportTab('workbench')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewportTab === 'workbench'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Interactive Workbench
              </button>
              <button
                type="button"
                onClick={() => setViewportTab('plate')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  viewportTab === 'plate'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Reference Spec Plate
              </button>
            </div>
          </div>

          {viewportTab === 'workbench' ? (
            <>
              {/* Top Dual-Plot Canvas: 3D Superellipsoid + 2D Superellipse Family */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                {/* 3D Isometric Superellipsoid */}
                <div className="xl:col-span-6 border border-slate-200 dark:border-slate-800 rounded-lg p-4 bg-slate-50/50 dark:bg-slate-950/50 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 font-mono tabular-nums">
                      3D Superellipsoid — n=({exponentNx}, {exponentNy}, {exponentNz}) · {colormap} · view({viewAzimuth}, {viewElevation})
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <canvas
                      ref={canvasRef}
                      onMouseDown={(e) => {
                        dragStateRef.current = {
                          active: true,
                          startX: e.clientX,
                          startY: e.clientY,
                          az: viewAzimuth,
                          el: viewElevation,
                        };
                      }}
                      onMouseMove={(e) => {
                        if (!dragStateRef.current.active) return;
                        const dx = e.clientX - dragStateRef.current.startX;
                        const dy = e.clientY - dragStateRef.current.startY;
                        const nextAz = Math.max(-180, Math.min(180, Math.round(dragStateRef.current.az + dx * 0.6)));
                        const nextEl = Math.max(-90, Math.min(90, Math.round(dragStateRef.current.el + dy * 0.4)));
                        setViewAzimuth(nextAz);
                        setViewElevation(nextEl);
                      }}
                      onMouseUp={() => {
                        dragStateRef.current.active = false;
                      }}
                      onMouseLeave={() => {
                        dragStateRef.current.active = false;
                      }}
                      className="w-full h-[265px] cursor-grab active:cursor-grabbing select-none"
                    />
                    <div className="flex flex-col items-center gap-1 shrink-0 py-4">
                      <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        1.0
                      </span>
                      <div
                        className="w-3.5 h-44 rounded-xs border border-slate-300 dark:border-slate-700"
                        style={{
                          background: getColormapGradientCss(colormap).replace('90deg', '0deg'),
                        }}
                      />
                      <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        0.0
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {colormap}
                      </span>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Drag 3D viewport to inspect isometric view angle or scrub Azimuth / Elevation sliders.
                  </p>
                </div>

                {/* 2D Superellipse Family Plot */}
                <div className="xl:col-span-6 border border-slate-200 dark:border-slate-800 rounded-lg p-4 bg-slate-50/50 dark:bg-slate-950/50 flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 font-mono">
                      2D Superellipse Family — n = [1, 2, 6, ∞] + Active Overlay
                    </span>
                    {probeCoords && (
                      <span className="text-[11px] font-mono tabular-nums text-[#0F6CBD] dark:text-blue-400">
                        ({probeCoords.x.toFixed(2)}, {probeCoords.y.toFixed(2)})
                      </span>
                    )}
                  </div>

                  <svg
                    viewBox="0 0 380 265"
                    className="w-full h-[265px] cursor-crosshair select-none bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded"
                    onMouseMove={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const nxPos = ((e.clientX - rect.left) / rect.width) * 380;
                      const nyPos = ((e.clientY - rect.top) / rect.height) * 265;
                      setProbeCoords({
                        x: ((nxPos - 190) / 54) * semiAxisA,
                        y: ((138 - nyPos) / 54) * semiAxisB,
                      });
                    }}
                    onMouseLeave={() => setProbeCoords(null)}
                    role="img"
                    aria-label="2D Superellipse Family plot"
                  >
                    {/* Grid lines */}
                    {[40, 90, 140, 190, 240, 290, 340].map((gx) => (
                      <line
                        key={`gx-${gx}`}
                        x1={gx}
                        y1={12}
                        x2={gx}
                        y2={252}
                        className="stroke-slate-200 dark:stroke-slate-800"
                        strokeWidth={gx === 190 ? 1.4 : 0.8}
                      />
                    ))}
                    {[30, 84, 138, 192, 246].map((gy) => (
                      <line
                        key={`gy-${gy}`}
                        x1={16}
                        y1={gy}
                        x2={364}
                        y2={gy}
                        className="stroke-slate-200 dark:stroke-slate-800"
                        strokeWidth={gy === 138 ? 1.4 : 0.8}
                      />
                    ))}

                    {/* Canonical 4 Family Curves */}
                    <path d={familyCurves.n1} fill="none" stroke="#B91C1C" strokeWidth="2" />
                    <path d={familyCurves.n2} fill="none" stroke="#EA580C" strokeWidth="2" />
                    <path
                      d={familyCurves.n6}
                      fill="rgba(37, 99, 235, 0.25)"
                      stroke="#1D4ED8"
                      strokeWidth="2"
                    />
                    <path
                      d={familyCurves.nInf}
                      fill="rgba(126, 34, 206, 0.28)"
                      stroke="#7E22CE"
                      strokeWidth="2"
                    />

                    {/* Active Verified Specimen Overlay */}
                    <path
                      d={familyCurves.liveOverlay}
                      fill="rgba(0, 229, 255, 0.14)"
                      stroke="#0F6CBD"
                      strokeWidth="2.4"
                      strokeDasharray="5 3"
                    />

                    {/* Quadrant Labels */}
                    <text x="58" y="25" className="fill-red-700 dark:fill-red-400 text-[10px] font-mono">
                      n=1 · diamond
                    </text>
                    <text x="220" y="25" className="fill-orange-600 dark:fill-orange-400 text-[10px] font-mono">
                      n=2 · ellipse
                    </text>
                    <text x="54" y="255" className="fill-blue-700 dark:fill-blue-400 text-[10px] font-mono">
                      n=6 · superellipse
                    </text>
                    <text x="218" y="255" className="fill-purple-700 dark:fill-purple-400 text-[10px] font-mono">
                      n=∞ · rectangle
                    </text>
                  </svg>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                    Dashed cobalt contour = active specimen ({exponentNx}, {exponentNy})
                  </p>
                </div>
              </div>

              {/* Color Legends — Colormaps & Paint Swatches */}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Color Legends — Colormaps &amp; Paint Swatches
                  </h4>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    Active Swatch ΔE Tolerance: ≤ {activeSwatch.deltaETolerance.toFixed(2)}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  {/* Colormap Ramps */}
                  <div className="md:col-span-5 space-y-2">
                    {COLORMAPS.map((cm) => (
                      <button
                        key={cm}
                        type="button"
                        onClick={() => setColormap(cm)}
                        className={`w-full text-left p-1.5 rounded border transition-colors ${
                          colormap === cm
                            ? 'border-[#0F6CBD] bg-blue-50/40 dark:bg-blue-950/30'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[11px] font-mono mb-1 text-slate-700 dark:text-slate-300">
                          <span>{cm}</span>
                          <span>0.0 → 1.0</span>
                        </div>
                        <div
                          className="h-3 w-full rounded-xs"
                          style={{ background: getColormapGradientCss(cm) }}
                        />
                      </button>
                    ))}
                  </div>

                  {/* 8 Paint Swatches */}
                  <div className="md:col-span-7 grid grid-cols-4 gap-2">
                    {GN_SWATCHES.map((sw) => {
                      const active = swatchFinish === sw.id;
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() => setSwatchFinish(sw.id)}
                          className={`p-1.5 rounded border text-left transition-colors ${
                            active
                              ? 'border-[#0F6CBD] ring-1 ring-[#0F6CBD]'
                              : 'border-slate-200 dark:border-slate-700 hover:border-slate-400'
                          }`}
                        >
                          <div
                            className="h-6 w-full rounded-xs border border-black/10"
                            style={{ background: sw.gradientCss }}
                          />
                          <p className="text-[11px] font-medium text-slate-800 dark:text-slate-200 truncate mt-1">
                            {sw.label}
                          </p>
                          <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                            {sw.hex}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* Reference Specification Plate Tab */
            <div className="space-y-3">
              {!plateLoadFailed ? (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-white dark:bg-slate-950">
                  <img
                    src={REFERENCE_PLATE_PATH}
                    alt="Gn nD Geometry Theory - Isometric + Colors reference plate"
                    referrerPolicy="no-referrer"
                    onError={() => setPlateLoadFailed(true)}
                    className="w-full h-auto object-contain max-h-[520px] mx-auto"
                  />
                </div>
              ) : (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-10 text-center space-y-2 bg-slate-50 dark:bg-slate-950">
                  <Hexagon className="w-7 h-7 text-[#0F6CBD] mx-auto" />
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Gn nD Geometry Theory — Reference Plate
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    Mother Gn | |x/a|^nx + |y/b|^ny = 1 · Th6 A(6) = 23.131455 · S28 = 22/28
                  </p>
                </div>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Supertech Gn LAB baseline plate · MATLAB-style isometric mesh, 2D superellipse family, parula/turbo/jet ramps, and calibrated metallic/mineral paint swatches.
              </p>
            </div>
          )}

          {/* Mother Gn Formula Verification Bar */}
          <div className="px-4 py-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              Mother Gn | |x/a|^{exponentNx} + |y/b|^{exponentNy} = 1
            </span>
            <span className="text-slate-600 dark:text-slate-400">
              Th6 A(6) = {metrics.th6Reference.toFixed(6)} · S28 = 22/28 ({metrics.s28Ratio.toFixed(6)})
            </span>
          </div>
        </section>
      </div>

      {/* 4-Column Precision Metrology Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            2D Integral Area A(n)
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {metrics.area2D.toFixed(6)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Factor {metrics.normalizedAreaFactor.toFixed(5)} · Packing {(metrics.packingEfficiency * 100).toFixed(2)}%
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            3D Superellipsoid Volume V(n)
          </p>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {metrics.volume3D.toFixed(6)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Axes ({semiAxisA}, {semiAxisB}, {semiAxisC})
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Max Boundary Residual ε
          </p>
          <p className="text-2xl font-bold text-[#0F6CBD] dark:text-blue-400 font-mono tabular-nums">
            {metrics.maxResidualError.toExponential(2)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            180-pt contour convergence
          </p>
        </div>

        <div className="p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Lab Verification Status
          </p>
          <p className={`text-xl font-bold font-mono ${verdictDisplay.cls}`}>
            {verdictDisplay.label}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {verifications.length} certificates stored
          </p>
        </div>
      </div>

      {/* Meta AI Lab Certification Output */}
      {aiResult && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0F6CBD] dark:text-blue-400">
              <Sparkles className="w-4 h-4" />
              <span>Meta AI Supertech Gn LAB Certification Report</span>
            </div>
            <span className={`text-xs font-mono font-semibold ${verdictDisplay.cls}`}>
              {verdictDisplay.label}
            </span>
          </div>

          <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {aiResult.aiLabReport}
          </p>

          {aiResult.recommendedTasks.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Recommended Lab QA Actions
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {aiResult.recommendedTasks.map((t, idx) => (
                  <div
                    key={`${t.title}-${idx}`}
                    className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {t.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {t.priority} · {t.durationMinutes}m
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(addedTaskIdx[idx])}
                      onClick={async () => {
                        await onCreateFollowUpTask({
                          customerId: '',
                          customerName: `Supertech Gn LAB · ${sampleName.slice(0, 40)}`,
                          title: t.title,
                          description: `Gn LAB verification follow-up (${verificationScope}, ${colormap}/${swatchFinish})`,
                          priority: t.priority,
                          dueDate: new Date().toISOString().slice(0, 10),
                          durationMinutes: Math.min(480, Math.max(5, t.durationMinutes || 30)),
                        });
                        setAddedTaskIdx((prev) => ({ ...prev, [idx]: true }));
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F6CBD] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 disabled:text-emerald-600 rounded-md whitespace-nowrap shrink-0"
                    >
                      {addedTaskIdx[idx] ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Scheduled</span>
                        </>
                      ) : (
                        <>
                          <CalendarPlus className="w-3.5 h-3.5" />
                          <span>Add to Calendar</span>
                        </>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Verification Audit Certificates Ledger */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Supertech Gn LAB Verification Audit Ledger
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select a certificate to reload parameters into the 3D/2D workbench or start a lab review call
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['all', 'verified', 'tolerance_warning', 'failed'] as const).map((vf) => (
              <button
                key={vf}
                type="button"
                onClick={() => setVerdictFilter(vf)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  verdictFilter === vf
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {vf === 'all'
                  ? 'All'
                  : vf === 'verified'
                  ? 'Verified'
                  : vf === 'tolerance_warning'
                  ? 'Warning'
                  : 'Failed'}
              </button>
            ))}
          </div>
        </div>

        {filteredCertificates.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No verification certificates saved yet. Issue a certificate from the current specimen or load the Supertech Gn LAB benchmark suite.
            </p>
            <button
              type="button"
              onClick={handleLoadSuite}
              disabled={isLoadingSuite}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded-md"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{isLoadingSuite ? 'Loading Benchmark Suite...' : 'Load Benchmark Suite'}</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {filteredCertificates.map((cert) => {
              const isSelected = activeCertId === cert.id;
              const statusText =
                cert.verdict === 'verified'
                  ? '● Verified'
                  : cert.verdict === 'tolerance_warning'
                  ? '▲ Tolerance Warning'
                  : '✖ Out of Spec';
              const statusColor =
                cert.verdict === 'verified'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : cert.verdict === 'tolerance_warning'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-rose-600 dark:text-rose-400';

              return (
                <div
                  key={cert.id}
                  className={`px-6 py-4 flex flex-wrap items-center justify-between gap-4 transition-colors ${
                    isSelected
                      ? 'bg-blue-50/70 dark:bg-blue-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => loadCertificateToConsole(cert)}
                    className="text-left min-w-0 flex-1 space-y-1"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono font-semibold text-[#0F6CBD] dark:text-blue-400">
                        {cert.certificateCode}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                        ·
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {cert.sampleName}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                        ·
                      </span>
                      <span className={`text-xs font-mono font-medium ${statusColor}`}>
                        {statusText}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {cert.verificationScope} · n=({cert.exponentNx}, {cert.exponentNy}, {cert.exponentNz}) · A={cert.computedArea.toFixed(4)} · V={cert.computedVolume.toFixed(4)} · {cert.colormap} / {cert.swatchFinish}
                    </p>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onScheduleLabVideoReview({
                          sampleName: cert.sampleName,
                          certificateCode: cert.certificateCode,
                          summary:
                            cert.aiLabReport ||
                            `${cert.verificationScope} verification (${cert.colormap} / ${cert.swatchFinish})`,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F6CBD] dark:text-blue-400 border border-blue-200 dark:border-blue-900 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md whitespace-nowrap"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Lab Video Review</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteVerification(cert.id)}
                      title="Delete certificate"
                      className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
