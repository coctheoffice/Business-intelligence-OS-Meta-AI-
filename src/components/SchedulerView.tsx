import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ListTodo,
  Plus,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import { Customer, TaskItem } from '../types/os';

interface SchedulerViewProps {
  customers: Customer[];
  tasks: TaskItem[];
  isRunningSchedule: boolean;
  scheduleInsight: { capacityInsight: string; utilizationForecastPercent: number } | null;
  globalSearch?: string;
  onRunPredictiveSchedule: () => Promise<void>;
  onCreateTask: (input: {
    customerId: string;
    customerName: string;
    title: string;
    description: string;
    priority: TaskItem['priority'];
    dueDate: string;
    durationMinutes: number;
  }) => Promise<void>;
  onToggleTaskStatus: (task: TaskItem, nextStatus: TaskItem['status']) => Promise<void>;
  onDeleteTask: (id: string) => Promise<void>;
  onJoinRoom?: (roomCode: string) => void;
}

const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

function parseTimeToHours(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr) || 0;
  if (Number.isNaN(h)) return 9;
  return Math.max(8, Math.min(17.5, h + m / 60));
}

const PRIORITY_STYLES: Record<TaskItem['priority'], { block: string; text: string }> = {
  urgent: {
    block: 'bg-red-50 dark:bg-red-950/50 border-red-300 dark:border-red-800 text-red-900 dark:text-red-100',
    text: 'text-red-600 dark:text-red-400',
  },
  high: {
    block: 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-100',
    text: 'text-amber-600 dark:text-amber-400',
  },
  medium: {
    block: 'bg-[#EBF3FC] dark:bg-blue-950/50 border-blue-300 dark:border-blue-800 text-slate-900 dark:text-slate-100',
    text: 'text-[#0F6CBD] dark:text-blue-400',
  },
  low: {
    block: 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100',
    text: 'text-slate-500 dark:text-slate-400',
  },
};

export const SchedulerView: React.FC<SchedulerViewProps> = ({
  customers,
  tasks,
  isRunningSchedule,
  scheduleInsight,
  globalSearch = '',
  onRunPredictiveSchedule,
  onCreateTask,
  onToggleTaskStatus,
  onDeleteTask,
  onJoinRoom,
}) => {
  const [viewMode, setViewMode] = useState<'calendar' | 'tasks'>('calendar');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));

  // New Task Form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [customerId, setCustomerId] = useState(customers[0]?.id || '');
  const [priority, setPriority] = useState<TaskItem['priority']>('high');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [submitting, setSubmitting] = useState(false);

  const effectiveCustomerId = customerId || customers[0]?.id || '';

  const filteredTasks = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q)
    );
  }, [tasks, globalSearch]);

  const scheduledBlocks = useMemo(
    () =>
      filteredTasks
        .filter((t) => t.status === 'scheduled' && t.scheduledStart)
        .sort((a, b) => a.scheduledStart.localeCompare(b.scheduledStart)),
    [filteredTasks]
  );

  const backlogTasks = useMemo(
    () => filteredTasks.filter((t) => t.status === 'todo' || t.status === 'in_progress'),
    [filteredTasks]
  );

  const selectedTask = tasks.find((t) => t.id === selectedTaskId) || null;

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      const cust = customers.find((c) => c.id === effectiveCustomerId);
      await onCreateTask({
        customerId: cust?.id || 'general',
        customerName: cust?.company || 'Internal Operations',
        title: title.trim(),
        description: description.trim(),
        priority,
        dueDate: selectedDate,
        durationMinutes,
      });
      setTitle('');
      setDescription('');
    } finally {
      setSubmitting(false);
    }
  };

  const shiftDate = (days: number) => {
    const d = new Date(`${selectedDate}T12:00:00`);
    d.setDate(d.getDate() + days);
    setSelectedDate(d.toISOString().slice(0, 10));
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col lg:flex-row min-h-[680px] lg:h-[calc(100vh-112px)]">
      {/* LEFT OUTLOOK CALENDAR SIDEBAR: Date Navigator + Quick Add + My Day To-Do */}
      <aside className="w-full lg:w-72 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 flex flex-col gap-5 overflow-y-auto shrink-0">
        <button
          type="button"
          onClick={onRunPredictiveSchedule}
          disabled={isRunningSchedule || tasks.filter((t) => t.status !== 'completed').length === 0}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isRunningSchedule ? 'Optimizing Schedule...' : 'Optimize Day with AI'}</span>
        </button>

        {/* Mini Date Picker Card */}
        <div className="space-y-2 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Schedule Date
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => shiftDate(-1)}
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded"
                aria-label="Previous day"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => shiftDate(1)}
                className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 rounded"
                aria-label="Next day"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full px-3 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md text-slate-900 dark:text-slate-100"
          />
          {scheduleInsight && (
            <p className="text-[11px] text-[#0F6CBD] dark:text-blue-300 leading-relaxed pt-1">
              {scheduleInsight.capacityInsight} ({scheduleInsight.utilizationForecastPercent}% load)
            </p>
          )}
        </div>

        {/* Quick Create Task */}
        <form onSubmit={handleAddTask} className="space-y-2.5 pb-4 border-b border-slate-200 dark:border-slate-800">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            New Event / Task
          </p>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g., QBR Call)"
            required
            className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
          />
          <select
            value={effectiveCustomerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
          >
            {customers.length === 0 ? (
              <option value="general">Internal Operations</option>
            ) : (
              customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.company}
                </option>
              ))
            )}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskItem['priority'])}
              className="px-2 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
            >
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <select
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="px-2 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md"
            >
              <option value={15}>15m</option>
              <option value={30}>30m</option>
              <option value={45}>45m</option>
              <option value={60}>60m</option>
              <option value={90}>90m</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={submitting || !title.trim()}
            className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add to Queue</span>
          </button>
        </form>

        {/* Unscheduled Backlog */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Unscheduled Queue ({backlogTasks.length})
            </span>
          </div>
          {backlogTasks.length === 0 ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              All open tasks are time-blocked on the calendar.
            </p>
          ) : (
            <div className="space-y-1.5">
              {backlogTasks.map((t) => (
                <div
                  key={t.id}
                  className="p-2.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1"
                >
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100 leading-snug">
                    {t.title}
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span className="truncate">{t.customerName}</span>
                    <span className={`font-mono ${PRIORITY_STYLES[t.priority].text}`}>
                      {t.durationMinutes}m · {t.priority}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* MAIN OUTLOOK CALENDAR / TO-DO SURFACE */}
      <section className="flex-1 flex flex-col min-w-0">
        {/* Calendar Toolbar */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-950/30">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono">
              {new Date(`${selectedDate}T12:00:00`).toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {scheduledBlocks.length} scheduled · {backlogTasks.length} queued
            </span>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded transition-colors ${
                viewMode === 'calendar'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>Day Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('tasks')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded transition-colors ${
                viewMode === 'tasks'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ListTodo className="w-3.5 h-3.5" />
              <span>All Tasks ({filteredTasks.length})</span>
            </button>
          </div>
        </div>

        {/* DAY GRID VIEW */}
        {viewMode === 'calendar' ? (
          <div className="flex-1 flex flex-col xl:flex-row overflow-hidden">
            <div className="flex-1 overflow-y-auto p-4">
              <div className="relative min-h-[700px]">
                {/* Hourly Grid Lines (70px per hour) */}
                {HOURS.map((hour) => (
                  <div
                    key={hour}
                    className="h-[70px] flex items-start border-t border-slate-200 dark:border-slate-800"
                  >
                    <span className="w-14 pr-3 -mt-2 text-right text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                      {`${hour.toString().padStart(2, '0')}:00`}
                    </span>
                    <div className="flex-1 h-full border-l border-slate-200 dark:border-slate-800" />
                  </div>
                ))}

                {/* Positioned Scheduled Blocks */}
                <div className="absolute top-0 left-14 right-2 bottom-0 pointer-events-none">
                  {scheduledBlocks.map((task) => {
                    const startHr = parseTimeToHours(task.scheduledStart);
                    const topPx = (startHr - 8) * 70 + 2;
                    const heightPx = Math.max(44, (task.durationMinutes / 60) * 70 - 4);
                    const isSelected = selectedTask?.id === task.id;
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        style={{ top: `${topPx}px`, height: `${heightPx}px` }}
                        className={`pointer-events-auto absolute left-2 right-2 rounded-md border px-3 py-1.5 text-left transition-shadow overflow-hidden flex flex-col justify-between ${
                          PRIORITY_STYLES[task.priority].block
                        } ${isSelected ? 'ring-2 ring-[#0F6CBD]' : 'hover:shadow-sm'}`}
                      >
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <span className="text-xs font-semibold truncate">{task.title}</span>
                          <span className="text-[11px] font-mono tabular-nums shrink-0 opacity-80">
                            {task.scheduledStart} · {task.durationMinutes}m
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] opacity-80 truncate">
                          <span className="truncate">{task.customerName}</span>
                          {task.aiConfidence > 0 && (
                            <span className="font-mono tabular-nums shrink-0">
                              {task.aiConfidence}% AI fit
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Selected Event Inspector Drawer */}
            {selectedTask && (
              <aside className="w-full xl:w-72 border-t xl:border-t-0 xl:border-l border-slate-200 dark:border-slate-800 p-5 space-y-4 bg-slate-50/40 dark:bg-slate-950/40 shrink-0">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {selectedTask.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSelectedTaskId(null)}
                    className="text-xs text-slate-400 hover:text-slate-700"
                  >
                    Close
                  </button>
                </div>

                <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <p className="font-medium text-slate-800 dark:text-slate-200">
                    {selectedTask.customerName}
                  </p>
                  <p className="font-mono tabular-nums flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      {selectedTask.scheduledStart || 'Unscheduled'} · {selectedTask.durationMinutes} min
                    </span>
                  </p>
                  <p className={`capitalize ${PRIORITY_STYLES[selectedTask.priority].text}`}>
                    {selectedTask.priority} priority
                  </p>
                </div>

                {selectedTask.aiRationale && (
                  <div className="p-3 rounded-md bg-[#EBF3FC] dark:bg-blue-950/40 text-xs text-slate-700 dark:text-slate-200 space-y-1">
                    <p className="font-semibold text-[#0F6CBD] dark:text-blue-300">
                      AI Scheduling Rationale ({selectedTask.aiConfidence}%)
                    </p>
                    <p>{selectedTask.aiRationale}</p>
                  </div>
                )}

                {selectedTask.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {selectedTask.description}
                  </p>
                )}

                <div className="flex flex-col gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  {onJoinRoom &&
                    (() => {
                      const match = `${selectedTask.description} ${selectedTask.aiRationale}`.match(
                        /OUT-[A-Z0-9]{4}-[A-Z0-9]{4}/
                      );
                      if (!match) return null;
                      return (
                        <button
                          type="button"
                          onClick={() => onJoinRoom(match[0])}
                          className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-white bg-[#0F6CBD] hover:bg-[#0c5aa3] rounded-md"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>Join Video Room ({match[0]})</span>
                        </button>
                      );
                    })()}
                  <button
                    type="button"
                    onClick={() => {
                      onToggleTaskStatus(selectedTask, 'completed');
                      setSelectedTaskId(null);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Mark Completed</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteTask(selectedTask.id);
                      setSelectedTaskId(null);
                    }}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-red-600 dark:text-red-400 border border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Event</span>
                  </button>
                </div>
              </aside>
            )}
          </div>
        ) : (
          /* ALL TASKS LIST VIEW (Outlook To-Do Style) */
          <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
            {filteredTasks.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                No tasks found.
              </div>
            ) : (
              filteredTasks.map((task) => (
                <div
                  key={task.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        onToggleTaskStatus(
                          task,
                          task.status === 'completed' ? 'todo' : 'completed'
                        )
                      }
                      className={`shrink-0 ${
                        task.status === 'completed'
                          ? 'text-emerald-600'
                          : 'text-slate-400 hover:text-[#0F6CBD]'
                      }`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium truncate ${
                          task.status === 'completed'
                            ? 'line-through text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {task.customerName} ·{' '}
                        <span className={PRIORITY_STYLES[task.priority].text}>
                          {task.priority}
                        </span>{' '}
                        · <span className="font-mono tabular-nums">{task.durationMinutes}m</span>
                        {task.scheduledStart && (
                          <span className="font-mono tabular-nums">
                            {' '}· Slot {task.scheduledStart}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Delete ${task.title}`}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
};
