'use client';

import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp } from 'lucide-react';
import type { DailyDiary, DiaryMood } from '@/types/schedule';
import { DIARY_MOODS, formatDisplayDate } from '@/lib/schedule-utils';

interface DailyDiaryBoxProps {
  date: string;
  todayDate: string;
  diary: DailyDiary | undefined;
  onChange: (date: string, content: string, mood?: DiaryMood) => void;
}

export function DailyDiaryBox({
  date,
  todayDate,
  diary,
  onChange,
}: DailyDiaryBoxProps) {
  const [expanded, setExpanded] = useState(false);
  const { title, isToday } = formatDisplayDate(date, todayDate);
  const content = diary?.content ?? '';
  const mood = diary?.mood;
  const activeMoodObj = DIARY_MOODS.find((m) => m.id === mood);

  const handleMoodClick = (nextMood: DiaryMood) => {
    onChange(date, content, mood === nextMood ? undefined : nextMood);
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-2 pt-3 sm:px-6 sm:pt-4">
      <div className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all">
        {/* Header Row */}
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-zinc-50/70 sm:px-4"
        >
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex size-6 shrink-0 items-center justify-center rounded-md bg-amber-50 text-amber-600">
              <BookOpen className="size-3.5" />
            </div>
            <span className="shrink-0 text-xs font-semibold text-zinc-800">
              {isToday ? '今日随记' : `${title} 随记`}
            </span>
            {activeMoodObj && (
              <span
                className="shrink-0 rounded-full bg-zinc-100 px-1.5 py-0.5 text-[11px]"
                title={activeMoodObj.label}
              >
                {activeMoodObj.emoji}
              </span>
            )}
            {!expanded && (
              <span className="truncate text-xs text-zinc-400">
                {content.trim()
                  ? content.trim().replace(/\s+/g, ' ')
                  : '写点今天的想法、复盘或小确幸...'}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {content.trim() && (
              <span className="hidden text-[10px] text-zinc-400 sm:inline">
                {content.trim().length} 字
              </span>
            )}
            {expanded ? (
              <ChevronUp className="size-4 text-zinc-400" />
            ) : (
              <ChevronDown className="size-4 text-zinc-400" />
            )}
          </div>
        </button>

        {/* Expanded Writing Area */}
        {expanded && (
          <div className="border-t border-zinc-100 px-3.5 pt-2.5 pb-3 sm:px-4">
            {/* Mood Picker */}
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <span className="mr-1 text-[11px] text-zinc-400">心情</span>
                {DIARY_MOODS.map((m) => {
                  const selected = mood === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleMoodClick(m.id)}
                      title={m.label}
                      className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs transition-all ${
                        selected
                          ? 'bg-zinc-900 text-white shadow-2xs'
                          : 'bg-zinc-100/80 text-zinc-600 hover:bg-zinc-200/70'
                      }`}
                    >
                      <span>{m.emoji}</span>
                      <span className="hidden text-[11px] sm:inline">{m.label}</span>
                    </button>
                  );
                })}
              </div>
              <span className="text-[10px] text-zinc-400">自动保存</span>
            </div>

            <textarea
              value={content}
              onChange={(e) => onChange(date, e.target.value, mood)}
              placeholder="记录今天发生的有趣小事、状态复盘，或者任何想对自己说的话..."
              rows={3}
              className="w-full resize-y rounded-xl border border-zinc-200/80 bg-zinc-50/50 px-3 py-2 text-xs leading-relaxed text-zinc-800 placeholder:text-zinc-400 focus:border-zinc-300 focus:bg-white focus:outline-none sm:text-[13px]"
            />
          </div>
        )}
      </div>
    </div>
  );
}
