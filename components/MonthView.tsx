'use client';

import React, { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { TimeStatsCard } from '@/components/TimeStatsCard';
import type { DailyDiary, ScheduleItem } from '@/types/schedule';
import {
  CATEGORY_META,
  DIARY_MOODS,
  formatDisplayDate,
  getMonthGridDays,
  parseDateYYYYMMDD,
  timeToMinutes,
} from '@/lib/schedule-utils';

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

interface MonthViewProps {
  selectedDate: string;
  todayDate: string;
  items: ScheduleItem[];
  diaries: Record<string, DailyDiary>;
  onSelectDate: (date: string) => void;
  onOpenDayTimeline: (date: string) => void;
  onSelectItem: (item: ScheduleItem) => void;
}

export function MonthView({
  selectedDate,
  todayDate,
  items,
  diaries,
  onSelectDate,
  onOpenDayTimeline,
  onSelectItem,
}: MonthViewProps) {
  const baseDate = selectedDate ? parseDateYYYYMMDD(selectedDate) : new Date();
  const year = baseDate.getFullYear();
  const monthIndex = baseDate.getMonth();
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

  const gridDays = useMemo(() => getMonthGridDays(year, monthIndex), [year, monthIndex]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, ScheduleItem[]>();
    for (const item of items) {
      const list = map.get(item.date) ?? [];
      list.push(item);
      map.set(item.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
    }
    return map;
  }, [items]);

  const monthItems = useMemo(
    () => items.filter((item) => item.date.startsWith(monthPrefix)),
    [items, monthPrefix]
  );

  const monthStats = useMemo(() => {
    let total = 0;
    let done = 0;
    let unplanned = 0;
    for (const item of monthItems) {
      total++;
      if (item.status === 'done') done++;
      if (item.isUnplanned) unplanned++;
    }
    let diaryDays = 0;
    for (const [d, entry] of Object.entries(diaries)) {
      if (d.startsWith(monthPrefix) && (entry.content.trim() || entry.mood)) {
        diaryDays++;
      }
    }
    return { total, done, unplanned, diaryDays };
  }, [monthItems, diaries, monthPrefix]);

  const handleChangeMonth = (delta: number) => {
    const next = new Date(year, monthIndex + delta, 1);
    const y = next.getFullYear();
    const m = String(next.getMonth() + 1).padStart(2, '0');
    onSelectDate(`${y}-${m}-01`);
  };

  const selectedItems = itemsByDate.get(selectedDate) ?? [];
  const selectedDiary = diaries[selectedDate];
  const selectedMeta = formatDisplayDate(selectedDate, todayDate);
  const selectedMood = DIARY_MOODS.find((m) => m.id === selectedDiary?.mood);

  return (
    <div className="mx-auto w-full max-w-4xl px-2 pt-3 pb-48 sm:px-6 sm:pt-4">
      {/* Month Header & Stats */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-semibold tracking-tight text-zinc-900 sm:text-lg">
            {year}年{monthIndex + 1}月
          </h2>
          <div className="flex items-center rounded-lg border border-zinc-200/90 bg-white p-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-6 rounded-md text-zinc-600"
              onClick={() => handleChangeMonth(-1)}
              aria-label="上个月"
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 rounded-md px-2 text-[11px] font-medium text-zinc-700"
              onClick={() => todayDate && onSelectDate(todayDate)}
            >
              本月
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="size-6 rounded-md text-zinc-600"
              onClick={() => handleChangeMonth(1)}
              aria-label="下个月"
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500 tabular-nums">
          <span>
            日程 <strong className="font-semibold text-zinc-800">{monthStats.total}</strong>
          </span>
          <span>
            完成 <strong className="font-semibold text-emerald-600">{monthStats.done}</strong>
          </span>
          {monthStats.unplanned > 0 && (
            <span>
              临时记录{' '}
              <strong className="font-semibold text-amber-600">
                {monthStats.unplanned}
              </strong>
            </span>
          )}
          <span>
            随记 <strong className="font-semibold text-zinc-800">{monthStats.diaryDays}</strong> 天
          </span>
        </div>
      </div>

      {/* Monthly Time Statistics */}
      <TimeStatsCard
        title={`${monthIndex + 1}月时间统计`}
        items={monthItems}
        collapsible={false}
        defaultExpanded
        className="mb-3"
      />

      {/* Calendar Grid */}
      <div className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        {/* Weekday Header */}
        <div className="grid grid-cols-7 border-b border-zinc-100 bg-zinc-50/60">
          {WEEKDAYS.map((w) => (
            <div
              key={w}
              className="py-2 text-center text-[11px] font-medium text-zinc-400"
            >
              周{w}
            </div>
          ))}
        </div>

        {/* 6x7 Day Cells */}
        <div className="grid grid-cols-7 divide-x divide-y divide-zinc-100">
          {gridDays.map(({ dateStr, day, isCurrentMonth }) => {
            const dayList = itemsByDate.get(dateStr) ?? [];
            const dayDiary = diaries[dateStr];
            const hasDiary = Boolean(dayDiary?.content.trim() || dayDiary?.mood);
            const moodObj = DIARY_MOODS.find((m) => m.id === dayDiary?.mood);
            const isToday = dateStr === todayDate;
            const isSelected = dateStr === selectedDate;

            return (
              <button
                key={dateStr}
                type="button"
                onClick={() => {
                  if (isSelected) {
                    onOpenDayTimeline(dateStr);
                  } else {
                    onSelectDate(dateStr);
                  }
                }}
                className={`group relative flex min-h-17 flex-col items-stretch p-1.5 text-left transition-colors sm:min-h-24 sm:p-2 ${
                  isSelected
                    ? 'bg-zinc-900/[0.035] ring-1 ring-inset ring-zinc-900/20'
                    : 'hover:bg-zinc-50/90'
                } ${!isCurrentMonth ? 'opacity-40' : ''}`}
              >
                {/* Top row: day number + diary indicator */}
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`flex size-6 items-center justify-center rounded-full text-xs font-medium tabular-nums ${
                      isToday
                        ? 'bg-zinc-900 font-semibold text-white'
                        : isSelected
                          ? 'bg-zinc-200/80 font-semibold text-zinc-900'
                          : 'text-zinc-700'
                    }`}
                  >
                    {day}
                  </span>

                  {hasDiary && (
                    <span
                      className="text-[11px] leading-none"
                      title={dayDiary?.content.trim() || '已写随记'}
                    >
                      {moodObj ? (
                        moodObj.emoji
                      ) : (
                        <BookOpen className="size-3 text-amber-500" />
                      )}
                    </span>
                  )}
                </div>

                {/* Desktop event pills */}
                <div className="mt-1 hidden flex-col gap-0.5 sm:flex">
                  {dayList.slice(0, 3).map((item) => {
                    const meta = CATEGORY_META[item.category];
                    const isDone = item.status === 'done';
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-1 truncate rounded px-1 py-0.5 text-[10px] leading-tight ${
                          item.isUnplanned ? 'border border-dashed border-zinc-300/80' : ''
                        } ${
                          isDone
                            ? 'bg-zinc-100 text-zinc-400 line-through'
                            : `${meta.bg} ${meta.text}`
                        }`}
                      >
                        <span
                          className={`size-1.5 shrink-0 rounded-full ${
                            isDone ? 'bg-zinc-300' : meta.dot
                          }`}
                        />
                        <span className="truncate">{item.title}</span>
                      </div>
                    );
                  })}
                  {dayList.length > 3 && (
                    <span className="px-1 text-[10px] text-zinc-400">
                      +{dayList.length - 3} 项
                    </span>
                  )}
                </div>

                {/* Mobile compact dots */}
                {dayList.length > 0 && (
                  <div className="mt-auto flex flex-wrap items-center gap-1 pt-1 sm:hidden">
                    {dayList.slice(0, 4).map((item) => (
                      <span
                        key={item.id}
                        className={`size-1.5 rounded-full ${
                          item.status === 'done'
                            ? 'bg-zinc-300'
                            : CATEGORY_META[item.category].dot
                        }`}
                      />
                    ))}
                    {dayList.length > 4 && (
                      <span className="text-[9px] text-zinc-400">+</span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Preview Card */}
      <div className="mt-4 rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-zinc-900">
              {selectedMeta.title} {selectedMeta.weekday}
            </h3>
            {selectedMood && <span className="text-sm">{selectedMood.emoji}</span>}
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1 rounded-lg px-2.5 text-xs"
            onClick={() => onOpenDayTimeline(selectedDate)}
          >
            <span>进入时间轴</span>
            <ArrowRight className="size-3" />
          </Button>
        </div>

        {/* Diary preview if present */}
        {selectedDiary?.content.trim() && (
          <div className="mb-3 rounded-xl border border-amber-200/60 bg-amber-50/50 px-3 py-2 text-xs leading-relaxed text-zinc-700">
            <div className="mb-1 flex items-center gap-1 text-[11px] font-medium text-amber-700">
              <BookOpen className="size-3" />
              <span>当日随记</span>
            </div>
            <p className="whitespace-pre-wrap">{selectedDiary.content.trim()}</p>
          </div>
        )}

        {/* Day items list */}
        {selectedItems.length === 0 ? (
          <p className="py-4 text-center text-xs text-zinc-400">
            这一天还没有日程记录，点击「进入时间轴」或在底部直接输入安排。
          </p>
        ) : (
          <div className="space-y-1.5">
            {selectedItems.map((item) => {
              const meta = CATEGORY_META[item.category];
              const isDone = item.status === 'done';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                    item.isUnplanned ? 'border-dashed' : ''
                  } ${
                    isDone
                      ? 'border-zinc-200/80 bg-zinc-50/80 text-zinc-400'
                      : `${meta.bg} ${meta.border} ${meta.text}`
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`size-2 shrink-0 rounded-full ${
                        isDone ? 'bg-zinc-300' : meta.dot
                      }`}
                    />
                    <span
                      className={`truncate text-xs font-medium ${
                        isDone ? 'line-through' : ''
                      }`}
                    >
                      {item.title}
                    </span>
                    {item.isUnplanned && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-amber-100/90 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                        <Sparkles className="size-2.5" />
                        计划外
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-[11px] tabular-nums opacity-75">
                      {item.startTime}–{item.endTime}
                    </span>
                    {isDone && <CheckCircle2 className="size-3.5 text-emerald-500" />}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
