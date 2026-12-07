'use client';

import React, { useRef } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCcw,
  Settings,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { addDays, formatDisplayDate, getTodayDateStr } from '@/lib/schedule-utils';

interface HeaderBarProps {
  selectedDate: string;
  todayDate: string;
  viewMode: 'day' | 'month';
  onChangeViewMode: (mode: 'day' | 'month') => void;
  onSelectDate: (date: string) => void;
  onOpenSettings: () => void;
  onOpenAddModal: () => void;
  canUndo: boolean;
  onUndo: () => void;
  hasApiKey: boolean;
  dayItemCount: number;
  dayDoneCount: number;
}

export function HeaderBar({
  selectedDate,
  todayDate,
  viewMode,
  onChangeViewMode,
  onSelectDate,
  onOpenSettings,
  onOpenAddModal,
  canUndo,
  onUndo,
  hasApiKey,
  dayItemCount,
  dayDoneCount,
}: HeaderBarProps) {
  const dateInputRef = useRef<HTMLInputElement>(null);
  const { title, weekday, isToday } = formatDisplayDate(selectedDate, todayDate);

  const handleOpenPicker = () => {
    const input = dateInputRef.current;
    if (!input) return;
    if (typeof input.showPicker === 'function') {
      input.showPicker();
    } else {
      input.focus();
      input.click();
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-2 px-3 sm:h-16 sm:px-6">
        {/* Left: Brand + Current Date */}
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-zinc-900 text-white shadow-xs">
            <Sparkles className="size-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base font-semibold tracking-tight text-zinc-900 sm:text-lg">
                {title}
              </h1>
              <span className="text-xs font-medium text-zinc-500 sm:text-sm">
                {weekday}
              </span>
              {isToday && (
                <span className="hidden rounded-full bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-white sm:inline-block">
                  今天
                </span>
              )}
            </div>
            <p className="hidden text-[11px] text-zinc-400 sm:block">
              {dayItemCount > 0
                ? `${dayItemCount} 项日程 · 已完成 ${dayDoneCount} 项`
                : '今日暂无日程，试试在底部输入你的计划'}
            </p>
          </div>
        </div>

        {/* Right: View Toggle, Date Switcher & Actions */}
        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {/* Day / Month segmented switcher */}
          <div
            className="flex items-center rounded-lg border border-zinc-200/90 bg-zinc-50/80 p-0.5"
            role="tablist"
            aria-label="切换视图"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'day'}
              onClick={() => onChangeViewMode('day')}
              className={`h-7 rounded-md px-2 text-xs font-medium transition-all ${
                viewMode === 'day'
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-800'
              }`}
            >
              日
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'month'}
              onClick={() => onChangeViewMode('month')}
              className={`h-7 rounded-md px-2 text-xs font-medium transition-all ${
                viewMode === 'month'
                  ? 'bg-white text-zinc-900 shadow-2xs'
                  : 'text-zinc-500 hover:text-zinc-800'
              }`}
            >
              月
            </button>
          </div>

          {/* Date switcher pill (shown in day view) */}
          {viewMode === 'day' && (
            <div className="flex items-center rounded-lg border border-zinc-200/90 bg-zinc-50/80 p-0.5">
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-7 rounded-md text-zinc-600 hover:bg-white hover:text-zinc-900"
                onClick={() => selectedDate && onSelectDate(addDays(selectedDate, -1))}
                aria-label="前一天"
                title="前一天"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 rounded-md px-1.5 text-xs font-medium text-zinc-700 hover:bg-white hover:text-zinc-900 sm:px-2"
                onClick={() => onSelectDate(getTodayDateStr())}
              >
                今天
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-7 rounded-md text-zinc-600 hover:bg-white hover:text-zinc-900"
                onClick={() => selectedDate && onSelectDate(addDays(selectedDate, 1))}
                aria-label="后一天"
                title="后一天"
              >
                <ChevronRight className="size-4" />
              </Button>

              {/* Hidden/overlaid native date picker for reliable desktop & mobile support */}
              <div className="relative flex items-center">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="size-7 rounded-md text-zinc-600 hover:bg-white hover:text-zinc-900"
                  onClick={handleOpenPicker}
                  aria-label="选择日期"
                  title="选择日期"
                >
                  <CalendarIcon className="size-3.5" />
                </Button>
                <input
                  ref={dateInputRef}
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    if (e.target.value) onSelectDate(e.target.value);
                  }}
                  aria-label="日期选择器"
                  className="pointer-events-none absolute inset-0 size-full opacity-0"
                  tabIndex={-1}
                />
              </div>
            </div>
          )}

          {canUndo && (
            <Button
              variant="outline"
              size="icon-sm"
              className="size-8 rounded-lg border-zinc-200/90 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
              onClick={onUndo}
              aria-label="撤销上一次 AI 修改"
              title="撤销上一次 AI 修改"
            >
              <RotateCcw className="size-3.5" />
            </Button>
          )}

          <Button
            variant="outline"
            size="icon-sm"
            className="size-8 rounded-lg border-zinc-200/90 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            onClick={onOpenAddModal}
            aria-label="手动添加日程"
            title="手动添加日程"
          >
            <Plus className="size-4" />
          </Button>

          <Button
            variant="outline"
            size="icon-sm"
            className="relative size-8 rounded-lg border-zinc-200/90 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
            onClick={onOpenSettings}
            aria-label="设置"
            title="作息与 API Key 设置"
          >
            <Settings className="size-4" />
            {!hasApiKey && (
              <span
                className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-amber-500 ring-2 ring-white"
                title="可点击设置填入 DeepSeek API Key"
              />
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}
