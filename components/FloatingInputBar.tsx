'use client';

import React, { useRef, useState } from 'react';
import { ArrowUp, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface FloatingInputBarProps {
  mode: 'schedule' | 'health';
  isLoading: boolean;
  onSubmit: (text: string) => Promise<boolean>;
  showSuggestions?: boolean;
}

const SCHEDULE_PROMPTS = [
  '明天下午3点开会1小时，另外安排2小时看书和40分钟运动',
  '刚才临时和朋友喝了1小时咖啡，帮我记录一下',
  '把今天下午的弹性任务整体顺延1小时',
];

const HEALTH_PROMPTS = [
  '中午吃了一碗牛肉面和一个卤蛋，晚上慢跑35分钟5公里',
  '今早空腹体重 63.5kg，帮我分析一下最近进度',
  '帮我商讨一个今天40分钟的居家燃脂训练计划',
];

export function FloatingInputBar({
  mode,
  isLoading,
  onSubmit,
  showSuggestions = false,
}: FloatingInputBarProps) {
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const handleSend = async () => {
    const trimmed = value.trim();
    if (!trimmed || isLoading) return;
    const ok = await onSubmit(trimmed);
    if (ok) {
      setValue('');
      if (inputRef.current) {
        inputRef.current.style.height = 'auto';
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Respect IME composition for Chinese/Japanese/Korean input
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setValue(e.target.value);
    const el = e.target;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  };

  const prompts = mode === 'health' ? HEALTH_PROMPTS : SCHEDULE_PROMPTS;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 bg-gradient-to-t from-zinc-50 via-zinc-50/95 to-transparent px-3 pt-6 pb-16 sm:px-6 sm:pb-16">
      <div className="pointer-events-auto mx-auto max-w-2xl">
        {/* Subtle example chips */}
        {showSuggestions && !value && !isLoading && (
          <div className="mb-2 flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {prompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => {
                  setValue(prompt);
                  inputRef.current?.focus();
                }}
                className="shrink-0 rounded-full border border-zinc-200/90 bg-white/90 px-3 py-1 text-[11px] text-zinc-600 shadow-2xs backdrop-blur-xs transition-colors hover:border-zinc-300 hover:bg-white hover:text-zinc-900"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Input Card */}
        <div
          className={`flex items-end gap-2 rounded-2xl border bg-white/95 p-2 shadow-[0_8px_30px_rgba(0,0,0,0.08)] backdrop-blur-md transition-all ${
            isLoading
              ? 'border-zinc-300 ring-2 ring-zinc-900/5'
              : 'border-zinc-200/90 focus-within:border-zinc-400 focus-within:ring-4 focus-within:ring-zinc-900/5'
          }`}
        >
          <div className="flex size-8 shrink-0 items-center justify-center rounded-xl text-zinc-400">
            {isLoading ? (
              <Loader2 className="size-4 animate-spin text-zinc-700" />
            ) : (
              <Sparkles className="size-4 text-zinc-500" />
            )}
          </div>

          <textarea
            ref={inputRef}
            rows={1}
            value={value}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            disabled={isLoading}
            placeholder={
              isLoading
                ? mode === 'health'
                  ? 'AI 正在记录与分析...'
                  : 'AI 正在为你智能排期...'
                : mode === 'health'
                  ? '记录饮食/健身/体重，或商讨今日训练计划'
                  : '输入日程想法或调整，如“明天下午3点开会1小时”'
            }
            className="max-h-30 min-h-8 flex-1 resize-none bg-transparent py-1.5 text-sm leading-5 text-zinc-900 placeholder:truncate placeholder:text-zinc-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          />

          <Button
            type="button"
            size="icon-sm"
            disabled={isLoading || !value.trim()}
            onClick={() => void handleSend()}
            aria-label="发送"
            className="size-8 shrink-0 rounded-xl bg-zinc-900 text-white hover:bg-zinc-800 disabled:bg-zinc-200 disabled:text-zinc-400"
          >
            {isLoading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ArrowUp className="size-4" />
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
