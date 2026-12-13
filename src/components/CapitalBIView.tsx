import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  CalendarPlus,
  Check,
  Database,
  DollarSign,
  Edit3,
  Plus,
  Sliders,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  Video,
} from 'lucide-react';
import {
  InvestmentAsset,
  InvestmentSector,
  InvestmentStage,
  TaskItem,
} from '../types/os';
import {
  FitnessBiPortfolioResponse,
  requestFitnessBiAnalysis,
} from '../lib/aiClient';

export interface CreateInvestmentInput {
  assetName: string;
  sector: InvestmentSector;
  stage: InvestmentStage;
  location: string;
  capitalCommitted: number;
  annualRevenue: number;
  ebitdaMarginPercent: number;
  projectedIrrPercent: number;
  paybackMonths: number;
  activeMembers: number;
  monthlyChurnPercent: number;
  ltvCacRatio: number;
  notes: string;
}

interface CapitalBIViewProps {
  investments: InvestmentAsset[];
  globalSearch: string;
  onCreateInvestment: (input: CreateInvestmentInput) => Promise<void>;
  onUpdateInvestment: (
    id: string,
    patch: Partial<Omit<InvestmentAsset, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDeleteInvestment: (id: string) => Promise<void>;
  onLoadSamplePortfolio: () => Promise<void>;
  onCreateFollowUpTask: (input: {
    customerId: string;
    customerName: string;
    title: string;
    description: string;
    priority: TaskItem['priority'];
    dueDate: string;
    durationMinutes: number;
  }) => Promise<void>;
  onStartIcVideoCall: (deal: InvestmentAsset) => Promise<void>;
}

const SECTORS: InvestmentSector[] = [
  'Boutique Studio',
  'Multi-Site Gym',
  'Recovery & Longevity',
  'Connected Fitness Tech',
  'Real Estate Buildout',
];

const STAGES: Array<{ id: InvestmentStage; label: string }> = [
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'diligence', label: 'Diligence' },
  { id: 'approved', label: 'IC Approved' },
  { id: 'deployed', label: 'Deployed' },
  { id: 'exited', label: 'Exited' },
];

const STAGE_LABEL_MAP: Record<InvestmentStage, string> = {
  pipeline: 'Pipeline',
  diligence: 'Diligence',
  approved: 'IC Approved',
  deployed: 'Deployed',
  exited: 'Exited',
};

function formatCurrencyCompact(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}$${Math.round(abs / 1_000).toLocaleString()}K`;
  }
  return `${sign}$${Math.round(abs).toLocaleString()}`;
}

export const CapitalBIView: React.FC<CapitalBIViewProps> = ({
  investments,
  globalSearch,
  onCreateInvestment,
  onUpdateInvestment,
  onDeleteInvestment,
  onLoadSamplePortfolio,
  onCreateFollowUpTask,
  onStartIcVideoCall,
}) => {
  const [stageFilter, setStageFilter] = useState<'all' | InvestmentStage>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<'asset_ebitda' | 'trajectory'>('asset_ebitda');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [isEditingDeal, setIsEditingDeal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingSample, setIsLoadingSample] = useState(false);

  const [isRunningForecast, setIsRunningForecast] = useState(false);
  const [portfolioForecast, setPortfolioForecast] = useState<FitnessBiPortfolioResponse | null>(null);

  const [isRunningDiligence, setIsRunningDiligence] = useState(false);
  const [diligenceTasks, setDiligenceTasks] = useState<
    Array<{ title: string; priority: TaskItem['priority']; durationMinutes: number; added?: boolean }>
  >([]);
  const [biError, setBiError] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  // Sensitivity simulator state (pure React state; never writes to Firestore on slider drag)
  const [simChurn, setSimChurn] = useState(3.2);
  const [simMargin, setSimMargin] = useState(24);
  const [savingSim, setSavingSim] = useState(false);

  // Create / Edit form state
  const [formState, setFormState] = useState<CreateInvestmentInput>({
    assetName: '',
    sector: 'Boutique Studio',
    stage: 'diligence',
    location: '',
    capitalCommitted: 1500000,
    annualRevenue: 2400000,
    ebitdaMarginPercent: 24,
    projectedIrrPercent: 22.5,
    paybackMonths: 30,
    activeMembers: 1400,
    monthlyChurnPercent: 3.2,
    ltvCacRatio: 4.1,
    notes: '',
  });

  const filteredDeals = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return investments.filter((item) => {
      if (stageFilter !== 'all' && item.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        item.assetName.toLowerCase().includes(q) ||
        item.sector.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.notes.toLowerCase().includes(q)
      );
    });
  }, [investments, stageFilter, globalSearch]);

  const activeDeal = useMemo(() => {
    if (filteredDeals.length === 0) return null;
    if (selectedId) {
      const found = filteredDeals.find((d) => d.id === selectedId);
      if (found) return found;
    }
    return filteredDeals[0];
  }, [filteredDeals, selectedId]);

  useEffect(() => {
    if (activeDeal) {
      setSimChurn(activeDeal.monthlyChurnPercent);
      setSimMargin(activeDeal.ebitdaMarginPercent);
      setNotesDraft(activeDeal.notes || '');
      setDiligenceTasks([]);
    }
  }, [activeDeal?.id]);

  // Aggregate Portfolio KPIs
  const portfolioMetrics = useMemo(() => {
    const totalCapital = investments.reduce((acc, d) => acc + (d.capitalCommitted || 0), 0);
    const totalRevenue = investments.reduce((acc, d) => acc + (d.annualRevenue || 0), 0);
    const totalEbitda = investments.reduce(
      (acc, d) => acc + (d.annualRevenue || 0) * ((d.ebitdaMarginPercent || 0) / 100),
      0
    );
    const totalMembers = investments.reduce((acc, d) => acc + (d.activeMembers || 0), 0);
    const weightedIrr =
      totalCapital > 0
        ? investments.reduce(
            (acc, d) => acc + (d.projectedIrrPercent || 0) * (d.capitalCommitted || 0),
            0
          ) / totalCapital
        : 0;
    const avgPayback =
      investments.length > 0
        ? investments.reduce((acc, d) => acc + (d.paybackMonths || 0), 0) / investments.length
        : 0;
    const avgLtvCac =
      investments.length > 0
        ? investments.reduce((acc, d) => acc + (d.ltvCacRatio || 0), 0) / investments.length
        : 0;
    const avgChurn =
      investments.length > 0
        ? investments.reduce((acc, d) => acc + (d.monthlyChurnPercent || 0), 0) / investments.length
        : 0;
    const blendedMargin = totalRevenue > 0 ? (totalEbitda / totalRevenue) * 100 : 0;

    return {
      totalCapital,
      totalRevenue,
      totalEbitda,
      blendedMargin,
      weightedIrr,
      avgPayback,
      totalMembers,
      avgLtvCac,
      avgChurn,
    };
  }, [investments]);

  // Live sensitivity calculation for selected deal
  const sensitivityProjection = useMemo(() => {
    if (!activeDeal) return null;
    const baseEbitda = activeDeal.annualRevenue * (activeDeal.ebitdaMarginPercent / 100);
    const churnDelta = activeDeal.monthlyChurnPercent - simChurn;
    // Lower churn preserves recurring annual revenue (~4% revenue lift per 1% churn reduction)
    const retentionFactor = Math.max(0.45, Math.min(1.6, 1 + churnDelta * 0.045));
    const adjustedRevenue = activeDeal.annualRevenue * retentionFactor;
    const adjustedEbitda = adjustedRevenue * (simMargin / 100);
    const monthlyCashFlow = adjustedEbitda / 12;
    const adjustedPayback =
      monthlyCashFlow > 0
        ? Math.min(240, Math.max(1, Math.round(activeDeal.capitalCommitted / monthlyCashFlow)))
        : 240;
    const ebitdaDelta = adjustedEbitda - baseEbitda;

    return {
      adjustedRevenue,
      adjustedEbitda,
      ebitdaDelta,
      adjustedPayback,
    };
  }, [activeDeal, simChurn, simMargin]);

  // 12-Month portfolio EBITDA trajectory points
  const trajectorySeries = useMemo(() => {
    const monthlyBase = portfolioMetrics.totalEbitda / 12;
    const growthMultiplier = Math.max(0.008, (portfolioMetrics.weightedIrr || 18) / 1200);
    const months = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10', 'M11', 'M12'];
    return months.map((label, idx) => {
      const seasonal = idx === 0 || idx === 1 ? 1.07 : idx === 7 ? 0.96 : 1.0;
      const ebitda = Math.round(monthlyBase * Math.pow(1 + growthMultiplier, idx) * seasonal);
      const revenue = Math.round(
        (portfolioMetrics.totalRevenue / 12) * Math.pow(1 + growthMultiplier * 0.85, idx) * seasonal
      );
      return { label, ebitda, revenue };
    });
  }, [portfolioMetrics]);

  const handleLoadSample = async () => {
    setBiError(null);
    setIsLoadingSample(true);
    try {
      await onLoadSamplePortfolio();
    } catch (err) {
      setBiError(err instanceof Error ? err.message : 'Failed to load sample fitness portfolio.');
    } finally {
      setIsLoadingSample(false);
    }
  };

  const handleRunPortfolioForecast = async () => {
    if (investments.length === 0) return;
    setBiError(null);
    setIsRunningForecast(true);
    try {
      const result = await requestFitnessBiAnalysis({
        mode: 'portfolio_forecast',
        portfolio: investments,
      });
      setPortfolioForecast(result);
    } catch (err) {
      setBiError(err instanceof Error ? err.message : 'Meta AI portfolio forecast failed.');
    } finally {
      setIsRunningForecast(false);
    }
  };

  const handleRunDealDiligence = async () => {
    if (!activeDeal) return;
    setBiError(null);
    setIsRunningDiligence(true);
    try {
      const res = await requestFitnessBiAnalysis({
        mode: 'deal_diligence',
        deal: activeDeal,
      });
      await onUpdateInvestment(activeDeal.id, {
        aiThesis: res.aiThesis.slice(0, 2000),
        aiRiskVerdict: res.aiRiskVerdict.slice(0, 500),
      });
      setDiligenceTasks(res.recommendedTasks.map((t) => ({ ...t, added: false })));
    } catch (err) {
      setBiError(err instanceof Error ? err.message : 'Meta AI deal diligence failed.');
    } finally {
      setIsRunningDiligence(false);
    }
  };

  const handleAddDiligenceTask = async (idx: number) => {
    if (!activeDeal) return;
    const t = diligenceTasks[idx];
    if (!t || t.added) return;
    await onCreateFollowUpTask({
      customerId: '',
      customerName: activeDeal.assetName,
      title: t.title,
      description: `Fitness Capital BI Diligence (${activeDeal.sector} · ${activeDeal.location})`,
      priority: t.priority,
      dueDate: new Date().toISOString().slice(0, 10),
      durationMinutes: Math.min(480, Math.max(5, t.durationMinutes || 30)),
    });
    setDiligenceTasks((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, added: true } : item))
    );
  };

  const openCreateForm = () => {
    setIsEditingDeal(false);
    setFormState({
      assetName: '',
      sector: 'Boutique Studio',
      stage: 'pipeline',
      location: '',
      capitalCommitted: 1500000,
      annualRevenue: 2400000,
      ebitdaMarginPercent: 24,
      projectedIrrPercent: 22.5,
      paybackMonths: 30,
      activeMembers: 1400,
      monthlyChurnPercent: 3.2,
      ltvCacRatio: 4.1,
      notes: '',
    });
    setShowCreateForm(true);
  };

  const openEditForm = () => {
    if (!activeDeal) return;
    setFormState({
      assetName: activeDeal.assetName,
      sector: activeDeal.sector,
      stage: activeDeal.stage,
      location: activeDeal.location,
      capitalCommitted: activeDeal.capitalCommitted,
      annualRevenue: activeDeal.annualRevenue,
      ebitdaMarginPercent: activeDeal.ebitdaMarginPercent,
      projectedIrrPercent: activeDeal.projectedIrrPercent,
      paybackMonths: activeDeal.paybackMonths,
      activeMembers: activeDeal.activeMembers,
      monthlyChurnPercent: activeDeal.monthlyChurnPercent,
      ltvCacRatio: activeDeal.ltvCacRatio,
      notes: activeDeal.notes,
    });
    setShowCreateForm(false);
    setIsEditingDeal(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.assetName.trim() || !formState.location.trim()) return;
    setBiError(null);
    setIsSubmitting(true);
    try {
      const sanitized: CreateInvestmentInput = {
        ...formState,
        assetName: formState.assetName.trim().slice(0, 160),
        location: formState.location.trim().slice(0, 120),
        capitalCommitted: Math.min(500000000, Math.max(0, Number(formState.capitalCommitted) || 0)),
        annualRevenue: Math.min(500000000, Math.max(0, Number(formState.annualRevenue) || 0)),
        ebitdaMarginPercent: Math.min(100, Math.max(-100, Number(formState.ebitdaMarginPercent) || 0)),
        projectedIrrPercent: Math.min(500, Math.max(-100, Number(formState.projectedIrrPercent) || 0)),
        paybackMonths: Math.min(240, Math.max(0, Math.round(Number(formState.paybackMonths) || 0))),
        activeMembers: Math.min(10000000, Math.max(0, Math.round(Number(formState.activeMembers) || 0))),
        monthlyChurnPercent: Math.min(100, Math.max(0, Number(formState.monthlyChurnPercent) || 0)),
        ltvCacRatio: Math.min(100, Math.max(0, Number(formState.ltvCacRatio) || 0)),
        notes: formState.notes.trim().slice(0, 2000),
      };

      if (isEditingDeal && activeDeal) {
        await onUpdateInvestment(activeDeal.id, sanitized);
        setIsEditingDeal(false);
      } else {
        await onCreateInvestment(sanitized);
        setShowCreateForm(false);
      }
    } catch (err) {
      setBiError(err instanceof Error ? err.message : 'Unable to save fitness investment deal.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApplySensitivity = async () => {
    if (!activeDeal || !sensitivityProjection) return;
    setSavingSim(true);
    setBiError(null);
    try {
      await onUpdateInvestment(activeDeal.id, {
        monthlyChurnPercent: Number(simChurn.toFixed(1)),
        ebitdaMarginPercent: Number(simMargin.toFixed(1)),
        paybackMonths: sensitivityProjection.adjustedPayback,
      });
    } catch (err) {
      setBiError(err instanceof Error ? err.message : 'Unable to apply modeled metrics.');
    } finally {
      setSavingSim(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!activeDeal) return;
    setSavingNotes(true);
    try {
      await onUpdateInvestment(activeDeal.id, {
        notes: notesDraft.slice(0, 2000),
      });
    } finally {
      setSavingNotes(false);
    }
  };

  // Empty state when no investments exist yet
  if (investments.length === 0 && !showCreateForm) {
    return (
      <div className="space-y-5">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Fitness Capital Investment · Business Intelligence OS
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Institutional underwriting, unit economics modeling, and Meta AI portfolio forecasting
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Capital Deal</span>
          </button>
        </div>

        {biError && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {biError}
          </div>
        )}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center max-w-2xl mx-auto space-y-5">
          <div className="w-11 h-11 rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 flex items-center justify-center mx-auto">
            <TrendingUp className="w-5 h-5 text-[#0F6CBD] dark:text-blue-400" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Initialize Fitness Capital Portfolio
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-lg mx-auto">
              Track fitness studio buildouts, multi-site gym acquisitions, recovery centers, and connected fitness investments with real-time EBITDA sensitivity modeling and Meta AI diligence.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleLoadSample}
              disabled={isLoadingSample}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{isLoadingSample ? 'Loading Portfolio...' : 'Load Sample Fitness Portfolio'}</span>
            </button>
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add First Capital Deal</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // SVG chart dimensions
  const chartW = 680;
  const chartH = 210;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 30;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const assetChartItems = investments.slice(0, 7);
  const maxAssetDollar = Math.max(
    ...assetChartItems.map((d) =>
      Math.max(d.capitalCommitted, d.annualRevenue * (Math.max(0, d.ebitdaMarginPercent) / 100))
    ),
    100000
  );

  const maxTrajectoryDollar = Math.max(...trajectorySeries.map((t) => t.ebitda), 10000);

  return (
    <div className="space-y-5">
      {/* Header Ribbon */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Fitness Capital Investment · Business Intelligence OS
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Portfolio unit economics, churn-EBITDA sensitivity simulator, and Meta AI underwriting
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[#0F6CBD]" />
            <span>Add Capital Deal</span>
          </button>
          <button
            type="button"
            onClick={handleRunPortfolioForecast}
            disabled={isRunningForecast || investments.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isRunningForecast ? 'Forecasting...' : 'Meta AI Portfolio Forecast'}</span>
          </button>
        </div>
      </div>

      {biError && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 flex items-center justify-between gap-4 text-xs text-red-700 dark:text-red-300">
          <span>{biError}</span>
          <button type="button" onClick={() => setBiError(null)} className="font-medium underline">
            Dismiss
          </button>
        </div>
      )}

      {/* 4-Column Institutional KPI Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Total Capital Committed
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {formatCurrencyCompact(portfolioMetrics.totalCapital)}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {investments.length} assets
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {investments.filter((d) => d.stage === 'deployed').length} deployed ·{' '}
            {investments.filter((d) => d.stage === 'diligence' || d.stage === 'pipeline').length} active pipeline
          </p>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Annualized Portfolio EBITDA
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {formatCurrencyCompact(portfolioMetrics.totalEbitda)}
            </span>
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-mono tabular-nums font-semibold">
              {portfolioMetrics.blendedMargin.toFixed(1)}% margin
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {formatCurrencyCompact(portfolioMetrics.totalRevenue)} annual gross rev
          </p>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Weighted Projected IRR
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-[#0F6CBD] dark:text-blue-400 font-mono tabular-nums">
              {portfolioMetrics.weightedIrr.toFixed(1)}%
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {Math.round(portfolioMetrics.avgPayback)} mo payback
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Capital-weighted return target
          </p>
        </div>

        <div className="p-5 space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Active Members &amp; Retention
          </p>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
              {portfolioMetrics.totalMembers.toLocaleString()}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {portfolioMetrics.avgLtvCac.toFixed(1)}x LTV/CAC
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {portfolioMetrics.avgChurn.toFixed(1)}% avg monthly churn
          </p>
        </div>
      </div>

      {/* Meta AI Portfolio Forecast Strip */}
      {portfolioForecast && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 max-w-3xl">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0F6CBD] dark:text-blue-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Meta AI 12-Month Portfolio Forecast</span>
              </div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {portfolioForecast.portfolioHeadline}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {portfolioForecast.capitalAllocationInsight}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPortfolioForecast(null)}
              className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {portfolioForecast.scenarioProjections.map((sc) => (
              <div
                key={sc.label}
                className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {sc.label}
                  </span>
                  <span className="text-xs font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                    {sc.blendedIrrPercent.toFixed(1)}% IRR
                  </span>
                </div>
                <p className="text-lg font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                  {formatCurrencyCompact(sc.projectedPortfolioEbitda)} EBITDA
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {sc.keyDriver}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Interactive SVG BI Chart */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {chartMode === 'asset_ebitda'
                ? 'Capital Committed vs. Annual EBITDA by Fitness Asset'
                : '12-Month Projected Portfolio Monthly EBITDA Trajectory'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
              {chartMode === 'asset_ebitda'
                ? (() => {
                    const item =
                      hoveredIdx !== null && assetChartItems[hoveredIdx]
                        ? assetChartItems[hoveredIdx]
                        : assetChartItems[0];
                    if (!item) return 'Add assets to compare yield';
                    const ebitda = item.annualRevenue * (item.ebitdaMarginPercent / 100);
                    return `${item.assetName} · Capex ${formatCurrencyCompact(item.capitalCommitted)} · EBITDA ${formatCurrencyCompact(ebitda)} · ${item.projectedIrrPercent.toFixed(1)}% IRR`;
                  })()
                : (() => {
                    const pt =
                      hoveredIdx !== null && trajectorySeries[hoveredIdx]
                        ? trajectorySeries[hoveredIdx]
                        : trajectorySeries[trajectorySeries.length - 1];
                    return `${pt.label} · Monthly EBITDA ${formatCurrencyCompact(pt.ebitda)} · Gross Rev ${formatCurrencyCompact(pt.revenue)}`;
                  })()}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setChartMode('asset_ebitda');
                setHoveredIdx(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                chartMode === 'asset_ebitda'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Capital vs EBITDA
            </button>
            <button
              type="button"
              onClick={() => {
                setChartMode('trajectory');
                setHoveredIdx(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                chartMode === 'trajectory'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              12-Month Trajectory
            </button>
          </div>
        </div>

        <div className="w-full overflow-hidden">
          {chartMode === 'asset_ebitda' ? (
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-52 select-none"
              role="img"
              aria-label="Capital committed versus annual EBITDA by asset"
            >
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + plotH * (1 - t);
                return (
                  <g key={t}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      className="stroke-slate-200 dark:stroke-slate-800"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                    >
                      {formatCurrencyCompact(maxAssetDollar * t)}
                    </text>
                  </g>
                );
              })}

              {assetChartItems.map((deal, idx) => {
                const groupW = plotW / Math.max(1, assetChartItems.length);
                const barW = Math.min(24, groupW * 0.28);
                const centerX = padL + groupW * idx + groupW / 2;
                const capH = Math.max(2, (deal.capitalCommitted / maxAssetDollar) * plotH);
                const ebitdaVal = Math.max(
                  0,
                  deal.annualRevenue * (deal.ebitdaMarginPercent / 100)
                );
                const ebitdaH = Math.max(2, (ebitdaVal / maxAssetDollar) * plotH);
                const isSelectedOrHovered =
                  hoveredIdx === idx || (hoveredIdx === null && activeDeal?.id === deal.id);

                return (
                  <g
                    key={deal.id}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    onClick={() => setSelectedId(deal.id)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={padL + groupW * idx}
                      y={padT}
                      width={groupW}
                      height={plotH}
                      fill={isSelectedOrHovered ? 'rgba(15, 108, 189, 0.05)' : 'transparent'}
                    />
                    <rect
                      x={centerX - barW - 2}
                      y={padT + plotH - capH}
                      width={barW}
                      height={capH}
                      rx="3"
                      fill="#0F6CBD"
                      opacity={isSelectedOrHovered ? 1 : 0.78}
                    />
                    <rect
                      x={centerX + 2}
                      y={padT + plotH - ebitdaH}
                      width={barW}
                      height={ebitdaH}
                      rx="3"
                      fill="#16A34A"
                      opacity={isSelectedOrHovered ? 1 : 0.8}
                    />
                    <text
                      x={centerX}
                      y={chartH - 8}
                      textAnchor="middle"
                      className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                    >
                      {deal.assetName.length > 13
                        ? `${deal.assetName.slice(0, 12)}…`
                        : deal.assetName}
                    </text>
                  </g>
                );
              })}
            </svg>
          ) : (
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-52 select-none"
              role="img"
              aria-label="12-month projected monthly EBITDA trajectory"
            >
              <defs>
                <linearGradient id="fitnessEbitdaArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#16A34A" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#16A34A" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = padT + plotH * (1 - t);
                return (
                  <g key={t}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      className="stroke-slate-200 dark:stroke-slate-800"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
                    >
                      {formatCurrencyCompact(maxTrajectoryDollar * t)}
                    </text>
                  </g>
                );
              })}

              {(() => {
                const getX = (i: number) =>
                  padL + (i / Math.max(1, trajectorySeries.length - 1)) * plotW;
                const getY = (val: number) => padT + plotH - (val / maxTrajectoryDollar) * plotH;
                const linePath = trajectorySeries
                  .map(
                    (pt, i) =>
                      `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(pt.ebitda).toFixed(1)}`
                  )
                  .join(' ');
                const areaPath = `${linePath} L ${getX(trajectorySeries.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

                return (
                  <>
                    <path d={areaPath} fill="url(#fitnessEbitdaArea)" />
                    <path
                      d={linePath}
                      fill="none"
                      stroke="#16A34A"
                      strokeWidth="2.25"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {trajectorySeries.map((pt, i) => {
                      const cx = getX(i);
                      const cy = getY(pt.ebitda);
                      const isActive = hoveredIdx === i;
                      return (
                        <g
                          key={pt.label}
                          onMouseEnter={() => setHoveredIdx(i)}
                          onMouseLeave={() => setHoveredIdx(null)}
                          className="cursor-pointer"
                        >
                          <rect
                            x={cx - plotW / (trajectorySeries.length * 2)}
                            y={padT}
                            width={plotW / trajectorySeries.length}
                            height={plotH}
                            fill="transparent"
                          />
                          <circle
                            cx={cx}
                            cy={cy}
                            r={isActive ? 5 : 3.5}
                            className="fill-emerald-600 stroke-white dark:stroke-slate-900"
                            strokeWidth="2"
                          />
                          <text
                            x={cx}
                            y={chartH - 8}
                            textAnchor="middle"
                            className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                          >
                            {pt.label}
                          </text>
                        </g>
                      );
                    })}
                  </>
                );
              })()}
            </svg>
          )}
        </div>

        <div className="flex items-center gap-6 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
          {chartMode === 'asset_ebitda' ? (
            <>
              <span className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0F6CBD] inline-block" />
                Capital Committed
              </span>
              <span className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                Annualized EBITDA
              </span>
            </>
          ) : (
            <span className="flex items-center gap-2">
              <span className="w-3 h-0.5 bg-emerald-600 inline-block" />
              Projected Monthly Portfolio EBITDA (12-Month Run-Rate)
            </span>
          )}
        </div>
      </section>

      {/* 2-Pane Deal Pipeline & Unit Economics Modeler */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Pane: Pipeline List */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Fitness Investment Pipeline
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {filteredDeals.length} shown
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setStageFilter('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  stageFilter === 'all'
                    ? 'bg-[#0F6CBD] text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                All
              </button>
              {STAGES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStageFilter(st.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    stageFilter === st.id
                      ? 'bg-[#0F6CBD] text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[680px] overflow-y-auto">
            {filteredDeals.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No deals match this stage or search query.
              </div>
            ) : (
              filteredDeals.map((deal) => {
                const isSelected = activeDeal?.id === deal.id && !showCreateForm;
                const dealEbitda = deal.annualRevenue * (deal.ebitdaMarginPercent / 100);
                return (
                  <button
                    key={deal.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(deal.id);
                      setShowCreateForm(false);
                      setIsEditingDeal(false);
                    }}
                    className={`w-full text-left px-5 py-4 transition-colors space-y-1.5 ${
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {deal.assetName}
                      </span>
                      <span className="text-xs font-mono tabular-nums font-semibold text-[#0F6CBD] dark:text-blue-400 shrink-0">
                        {deal.projectedIrrPercent.toFixed(1)}% IRR
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                      <span>{deal.sector}</span>
                      <span aria-hidden="true">·</span>
                      <span>{deal.location}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {STAGE_LABEL_MAP[deal.stage]}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums pt-0.5 text-slate-600 dark:text-slate-300">
                      <span>Capex {formatCurrencyCompact(deal.capitalCommitted)}</span>
                      <span>EBITDA {formatCurrencyCompact(dealEbitda)}</span>
                      <span>{deal.activeMembers.toLocaleString()} members</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right Pane: Create/Edit Form OR Selected Deal BI Inspector */}
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          {showCreateForm || isEditingDeal ? (
            <form onSubmit={handleSubmitForm} className="space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {isEditingDeal ? `Edit Asset: ${activeDeal?.assetName}` : 'New Fitness Capital Deal'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateForm(false);
                    setIsEditingDeal(false);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Asset / Operator Name</span>
                  <input
                    type="text"
                    required
                    value={formState.assetName}
                    onChange={(e) => setFormState((s) => ({ ...s, assetName: e.target.value }))}
                    placeholder="e.g., Kinetic Reformer Collective"
                    className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Market / Location</span>
                  <input
                    type="text"
                    required
                    value={formState.location}
                    onChange={(e) => setFormState((s) => ({ ...s, location: e.target.value }))}
                    placeholder="e.g., Austin, TX (3 Studios)"
                    className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Fitness Sector</span>
                  <select
                    value={formState.sector}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, sector: e.target.value as InvestmentSector }))
                    }
                    className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
                  >
                    {SECTORS.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">IC Stage</span>
                  <select
                    value={formState.stage}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, stage: e.target.value as InvestmentStage }))
                    }
                    className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
                  >
                    {STAGES.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Capital Committed (USD)</span>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={formState.capitalCommitted}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, capitalCommitted: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Annual Revenue (USD)</span>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={formState.annualRevenue}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, annualRevenue: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">EBITDA Margin (%)</span>
                  <input
                    type="number"
                    min={-100}
                    max={100}
                    step={0.5}
                    value={formState.ebitdaMarginPercent}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, ebitdaMarginPercent: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Projected IRR (%)</span>
                  <input
                    type="number"
                    min={-100}
                    max={500}
                    step={0.5}
                    value={formState.projectedIrrPercent}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, projectedIrrPercent: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Payback (Months)</span>
                  <input
                    type="number"
                    min={0}
                    max={240}
                    value={formState.paybackMonths}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, paybackMonths: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Active Members</span>
                  <input
                    type="number"
                    min={0}
                    value={formState.activeMembers}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, activeMembers: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Monthly Churn (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={formState.monthlyChurnPercent}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, monthlyChurnPercent: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
                  />
                </label>

                <label className="space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">LTV / CAC Ratio</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.1}
                    value={formState.ltvCacRatio}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, ltvCacRatio: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Underwriting Notes</span>
                <textarea
                  rows={3}
                  value={formState.notes}
                  onChange={(e) => setFormState((s) => ({ ...s, notes: e.target.value }))}
                  placeholder="Lease terms, equipment capex schedule, local member demographics..."
                  className="w-full px-3 py-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0F6CBD]"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-60 rounded-md transition-colors"
                >
                  {isSubmitting
                    ? 'Saving...'
                    : isEditingDeal
                    ? 'Save Deal Changes'
                    : 'Create Capital Deal'}
                </button>
              </div>
            </form>
          ) : activeDeal ? (
            <>
              {/* Deal Header & Actions */}
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {activeDeal.assetName}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {activeDeal.sector} · {activeDeal.location}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <select
                    aria-label="Deal stage"
                    value={activeDeal.stage}
                    onChange={(e) =>
                      onUpdateInvestment(activeDeal.id, {
                        stage: e.target.value as InvestmentStage,
                      })
                    }
                    className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200"
                  >
                    {STAGES.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={openEditForm}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md whitespace-nowrap"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onStartIcVideoCall(activeDeal)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#0F6CBD] dark:text-blue-400 border border-blue-200 dark:border-blue-900 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-md whitespace-nowrap"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>IC Video Review</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteInvestment(activeDeal.id)}
                    title="Delete deal"
                    className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Unit Economics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-0.5">
                  <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <DollarSign className="w-3 h-3" />
                    <span>Committed</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                    {formatCurrencyCompact(activeDeal.capitalCommitted)}
                  </p>
                </div>

                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-0.5">
                  <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <BarChart3 className="w-3 h-3" />
                    <span>Annual EBITDA</span>
                  </div>
                  <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                    {formatCurrencyCompact(
                      activeDeal.annualRevenue * (activeDeal.ebitdaMarginPercent / 100)
                    )}{' '}
                    ({activeDeal.ebitdaMarginPercent}%)
                  </p>
                </div>

                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-0.5">
                  <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <Users className="w-3 h-3" />
                    <span>Rev / Member</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                    {activeDeal.activeMembers > 0
                      ? `$${Math.round(activeDeal.annualRevenue / activeDeal.activeMembers).toLocaleString()}/yr`
                      : 'SaaS / B2B'}
                  </p>
                </div>

                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-0.5">
                  <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                    <Activity className="w-3 h-3" />
                    <span>Payback · LTV/CAC</span>
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                    {activeDeal.paybackMonths}m · {activeDeal.ltvCacRatio.toFixed(1)}x
                  </p>
                </div>
              </div>

              {/* Interactive Sensitivity Simulator */}
              {sensitivityProjection && (
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                      <Sliders className="w-3.5 h-3.5 text-[#0F6CBD]" />
                      <span>Churn &amp; Margin Sensitivity Simulator</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleApplySensitivity}
                      disabled={
                        savingSim ||
                        (simChurn === activeDeal.monthlyChurnPercent &&
                          simMargin === activeDeal.ebitdaMarginPercent)
                      }
                      className="px-2.5 py-1 text-xs font-medium text-[#0F6CBD] dark:text-blue-400 border border-blue-200 dark:border-blue-900 hover:bg-blue-50 dark:hover:bg-blue-950/40 disabled:opacity-40 rounded-md transition-colors whitespace-nowrap"
                    >
                      {savingSim ? 'Saving...' : 'Commit Modeled Assumptions'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600 dark:text-slate-400">Monthly Churn</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {simChurn.toFixed(1)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={12}
                        step={0.1}
                        value={simChurn}
                        onChange={(e) => setSimChurn(Number(e.target.value))}
                        className="w-full accent-[#0F6CBD]"
                      />
                    </label>

                    <label className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600 dark:text-slate-400">EBITDA Margin</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                          {simMargin.toFixed(1)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-10}
                        max={55}
                        step={0.5}
                        value={simMargin}
                        onChange={(e) => setSimMargin(Number(e.target.value))}
                        className="w-full accent-[#0F6CBD]"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-700 text-xs font-mono tabular-nums">
                    <span>
                      Modeled EBITDA:{' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        {formatCurrencyCompact(sensitivityProjection.adjustedEbitda)}
                      </strong>
                    </span>
                    <span
                      className={
                        sensitivityProjection.ebitdaDelta >= 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }
                    >
                      Delta {sensitivityProjection.ebitdaDelta >= 0 ? '+' : ''}
                      {formatCurrencyCompact(sensitivityProjection.ebitdaDelta)}/yr
                    </span>
                    <span>
                      Adjusted Payback:{' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        {sensitivityProjection.adjustedPayback} mo
                      </strong>
                    </span>
                  </div>
                </div>
              )}

              {/* Meta AI Underwriting & Diligence */}
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <Sparkles className="w-3.5 h-3.5 text-[#0F6CBD]" />
                    <span>Meta AI Underwriting Thesis &amp; Diligence</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRunDealDiligence}
                    disabled={isRunningDiligence}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{isRunningDiligence ? 'Analyzing...' : 'Run Meta AI Diligence'}</span>
                  </button>
                </div>

                {activeDeal.aiThesis ? (
                  <div className="space-y-2 text-xs">
                    <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                      {activeDeal.aiThesis}
                    </p>
                    {activeDeal.aiRiskVerdict && (
                      <p className="text-amber-700 dark:text-amber-400 font-medium">
                        Risk Verdict: {activeDeal.aiRiskVerdict}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Run Meta AI Diligence to generate an underwriting thesis, risk verdict, and investment committee action items.
                  </p>
                )}

                {diligenceTasks.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Recommended IC Diligence Tasks
                    </p>
                    <div className="space-y-1.5">
                      {diligenceTasks.map((dt, idx) => (
                        <div
                          key={`${dt.title}-${idx}`}
                          className="flex items-center justify-between gap-3 text-xs p-2 rounded-md bg-slate-50 dark:bg-slate-800/50"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {dt.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              {dt.priority} · {dt.durationMinutes}m
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddDiligenceTask(idx)}
                            disabled={dt.added}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F6CBD] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 disabled:text-emerald-600 rounded-md whitespace-nowrap shrink-0"
                          >
                            {dt.added ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Added</span>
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
              </div>

              {/* Operator Notes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-400" />
                    <span>IC Memo &amp; Operator Notes</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleSaveNotes}
                    disabled={savingNotes || notesDraft === activeDeal.notes}
                    className="text-xs font-medium text-[#0F6CBD] dark:text-blue-400 hover:underline disabled:opacity-40"
                  >
                    {savingNotes ? 'Saving...' : 'Save Notes'}
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-[#0F6CBD]"
                />
              </div>
            </>
          ) : (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Select a fitness capital asset on the left to inspect unit economics.
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
