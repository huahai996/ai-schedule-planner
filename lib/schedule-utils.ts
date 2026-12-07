import type {
  AIScheduleOperation,
  DailyDiary,
  DiaryMood,
  ScheduleItem,
  TaskCategory,
  UserPreferences,
} from '@/types/schedule';
import { DEFAULT_PREFERENCES } from '@/types/schedule';

export const STORAGE_KEYS = {
  SCHEDULE: 'ai-planner:schedule:v1',
  PREFERENCES: 'ai-planner:preferences:v1',
  API_KEY: 'ai-planner:deepseek-key:v1',
  DIARIES: 'ai-planner:diaries:v1',
} as const;

export const DIARY_MOODS: Array<{ id: DiaryMood; emoji: string; label: string }> = [
  { id: 'great', emoji: '😊', label: '开心' },
  { id: 'focused', emoji: '🔥', label: '专注' },
  { id: 'calm', emoji: '😌', label: '平静' },
  { id: 'tired', emoji: '😮‍💨', label: '有点累' },
  { id: 'meh', emoji: '🌙', label: '平淡' },
];

export interface CategoryMeta {
  label: string;
  hint: string;
  bg: string;
  bgHover: string;
  border: string;
  accent: string;
  text: string;
  subtext: string;
  badge: string;
  dot: string;
}

export const CATEGORY_META: Record<TaskCategory, CategoryMeta> = {
  study: {
    label: '学习',
    hint: '阅读、上课、工作、专业提升',
    bg: 'bg-violet-50/90 dark:bg-violet-950/40',
    bgHover: 'hover:bg-violet-100/80 dark:hover:bg-violet-950/60',
    border: 'border-violet-200/80 dark:border-violet-800/60',
    accent: 'bg-violet-500',
    text: 'text-violet-950 dark:text-violet-100',
    subtext: 'text-violet-700/80 dark:text-violet-300/80',
    badge: 'bg-violet-100 text-violet-700 dark:bg-violet-900/60 dark:text-violet-200',
    dot: 'bg-violet-500',
  },
  creative: {
    label: '创作',
    hint: '写作、设计、剪辑、做项目',
    bg: 'bg-amber-50/90 dark:bg-amber-950/40',
    bgHover: 'hover:bg-amber-100/80 dark:hover:bg-amber-950/60',
    border: 'border-amber-200/80 dark:border-amber-800/60',
    accent: 'bg-amber-500',
    text: 'text-amber-950 dark:text-amber-100',
    subtext: 'text-amber-700/80 dark:text-amber-300/80',
    badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-200',
    dot: 'bg-amber-500',
  },
  exercise: {
    label: '锻炼',
    hint: '跑步、健身、球类、拉伸',
    bg: 'bg-emerald-50/90 dark:bg-emerald-950/40',
    bgHover: 'hover:bg-emerald-100/80 dark:hover:bg-emerald-950/60',
    border: 'border-emerald-200/80 dark:border-emerald-800/60',
    accent: 'bg-emerald-500',
    text: 'text-emerald-950 dark:text-emerald-100',
    subtext: 'text-emerald-700/80 dark:text-emerald-300/80',
    badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-200',
    dot: 'bg-emerald-500',
  },
  relax: {
    label: '放松',
    hint: '摄影、散步、喝咖啡、冥想',
    bg: 'bg-sky-50/90 dark:bg-sky-950/40',
    bgHover: 'hover:bg-sky-100/80 dark:hover:bg-sky-950/60',
    border: 'border-sky-200/80 dark:border-sky-800/60',
    accent: 'bg-sky-500',
    text: 'text-sky-950 dark:text-sky-100',
    subtext: 'text-sky-700/80 dark:text-sky-300/80',
    badge: 'bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-200',
    dot: 'bg-sky-500',
  },
  entertainment: {
    label: '娱乐',
    hint: '刷视频、打游戏、看直播、追剧',
    bg: 'bg-rose-50/90 dark:bg-rose-950/40',
    bgHover: 'hover:bg-rose-100/80 dark:hover:bg-rose-950/60',
    border: 'border-rose-200/80 dark:border-rose-800/60',
    accent: 'bg-rose-500',
    text: 'text-rose-950 dark:text-rose-100',
    subtext: 'text-rose-700/80 dark:text-rose-300/80',
    badge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-200',
    dot: 'bg-rose-500',
  },
};

export const CATEGORIES: TaskCategory[] = [
  'study',
  'creative',
  'exercise',
  'relax',
  'entertainment',
];

/** Normalizes legacy categories from earlier localStorage versions */
export function normalizeCategory(cat: string): TaskCategory {
  if (
    cat === 'study' ||
    cat === 'creative' ||
    cat === 'exercise' ||
    cat === 'relax' ||
    cat === 'entertainment'
  ) {
    return cat;
  }
  if (cat === 'work') return 'study';
  if (cat === 'health') return 'exercise';
  if (cat === 'life') return 'relax';
  return 'study';
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatDateYYYYMMDD(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateYYYYMMDD(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getTodayDateStr(): string {
  return formatDateYYYYMMDD(new Date());
}

export function addDays(dateStr: string, delta: number): string {
  const date = parseDateYYYYMMDD(dateStr);
  date.setDate(date.getDate() + delta);
  return formatDateYYYYMMDD(date);
}

export function formatDisplayDate(
  dateStr: string,
  todayStr?: string
): {
  title: string;
  weekday: string;
  isToday: boolean;
} {
  if (!dateStr) {
    return { title: '加载中…', weekday: '', isToday: false };
  }
  const date = parseDateYYYYMMDD(dateStr);
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const weekday = weekdays[date.getDay()];
  const isToday = Boolean(todayStr && dateStr === todayStr);
  return {
    title: `${month}月${day}日`,
    weekday,
    isToday,
  };
}

export function isValidHHMM(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(time);
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.round(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

export function isValidTimeRange(startTime: string, endTime: string): boolean {
  if (!isValidHHMM(startTime) || !isValidHHMM(endTime)) return false;
  return timeToMinutes(endTime) > timeToMinutes(startTime);
}

export function formatMinutesLabel(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  if (mins === 0) return '0m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function formatDuration(startTime: string, endTime: string): string {
  const mins = timeToMinutes(endTime) - timeToMinutes(startTime);
  if (mins <= 0) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}小时`;
  return `${m}分钟`;
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `item_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function applyOperations(
  existing: ScheduleItem[],
  operations: AIScheduleOperation[]
): ScheduleItem[] {
  let next = existing.map((item) => ({ ...item }));

  for (const op of operations) {
    if (op.action === 'add') {
      if (!isValidTimeRange(op.item.startTime, op.item.endTime)) continue;
      next.push({
        ...op.item,
        id: generateId(),
        status: op.item.status ?? 'todo',
      });
    } else if (op.action === 'update') {
      next = next.map((item) => {
        if (item.id !== op.id) return item;
        const merged: ScheduleItem = {
          ...item,
          ...op.changes,
          id: item.id,
        };
        if (!isValidTimeRange(merged.startTime, merged.endTime)) {
          return item;
        }
        return merged;
      });
    } else if (op.action === 'delete') {
      next = next.filter((item) => item.id !== op.id);
    }
  }

  return next.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
  });
}

export interface PositionedScheduleItem {
  item: ScheduleItem;
  topPx: number;
  heightPx: number;
  column: number;
  totalColumns: number;
}

/**
 * Computes non-overlapping column layout for items on a single day's timeline.
 */
export function computeTimelineLayout(
  items: ScheduleItem[],
  hourHeightPx: number
): PositionedScheduleItem[] {
  const sorted = [...items]
    .filter((item) => isValidTimeRange(item.startTime, item.endTime))
    .sort((a, b) => {
      const diff = timeToMinutes(a.startTime) - timeToMinutes(b.startTime);
      if (diff !== 0) return diff;
      return timeToMinutes(b.endTime) - timeToMinutes(a.endTime);
    });

  // Group into connected overlapping clusters
  const clusters: ScheduleItem[][] = [];
  let currentCluster: ScheduleItem[] = [];
  let clusterEnd = -1;

  for (const item of sorted) {
    const start = timeToMinutes(item.startTime);
    const end = timeToMinutes(item.endTime);
    if (currentCluster.length === 0 || start < clusterEnd) {
      currentCluster.push(item);
      clusterEnd = Math.max(clusterEnd, end);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterEnd = end;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const result: PositionedScheduleItem[] = [];
  const pxPerMinute = hourHeightPx / 60;

  for (const cluster of clusters) {
    const columnEnds: number[] = [];
    const assigned: Array<{ item: ScheduleItem; col: number }> = [];

    for (const item of cluster) {
      const start = timeToMinutes(item.startTime);
      const end = timeToMinutes(item.endTime);
      let col = columnEnds.findIndex((endMin) => endMin <= start);
      if (col === -1) {
        col = columnEnds.length;
        columnEnds.push(end);
      } else {
        columnEnds[col] = end;
      }
      assigned.push({ item, col });
    }

    const totalColumns = Math.max(1, columnEnds.length);
    for (const { item, col } of assigned) {
      const start = timeToMinutes(item.startTime);
      const end = timeToMinutes(item.endTime);
      const topPx = start * pxPerMinute;
      const heightPx = Math.max((end - start) * pxPerMinute, 28);
      result.push({
        item,
        topPx,
        heightPx,
        column: col,
        totalColumns,
      });
    }
  }

  return result;
}

export function loadFromStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveToStorage<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota or privacy mode errors
  }
}

export function loadPreferences(): UserPreferences {
  const saved = loadFromStorage<Partial<UserPreferences>>(STORAGE_KEYS.PREFERENCES, {});
  return {
    wakeTime: saved.wakeTime && isValidHHMM(saved.wakeTime) ? saved.wakeTime : DEFAULT_PREFERENCES.wakeTime,
    sleepTime: saved.sleepTime && isValidHHMM(saved.sleepTime) ? saved.sleepTime : DEFAULT_PREFERENCES.sleepTime,
    bufferMinutes:
      typeof saved.bufferMinutes === 'number' && saved.bufferMinutes >= 0 && saved.bufferMinutes <= 120
        ? saved.bufferMinutes
        : DEFAULT_PREFERENCES.bufferMinutes,
  };
}

export function loadDiaries(): Record<string, DailyDiary> {
  const saved = loadFromStorage<Record<string, DailyDiary>>(STORAGE_KEYS.DIARIES, {});
  return saved && typeof saved === 'object' ? saved : {};
}

export function getMonthGridDays(year: number, monthIndex: number): Array<{
  dateStr: string;
  day: number;
  isCurrentMonth: boolean;
}> {
  const firstDay = new Date(year, monthIndex, 1);
  // Monday-first week: Mon=0 ... Sun=6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, monthIndex, 1 - startOffset);

  const cells: Array<{ dateStr: string; day: number; isCurrentMonth: boolean }> = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i
    );
    cells.push({
      dateStr: formatDateYYYYMMDD(d),
      day: d.getDate(),
      isCurrentMonth: d.getMonth() === monthIndex,
    });
  }
  return cells;
}
