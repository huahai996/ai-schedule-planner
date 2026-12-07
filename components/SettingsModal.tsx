'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Upload,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { UserPreferences } from '@/types/schedule';
import { isValidHHMM } from '@/lib/schedule-utils';

interface SettingsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preferences: UserPreferences;
  apiKey: string;
  onSave: (preferences: UserPreferences, apiKey: string) => void;
  onExportData: () => void;
  onImportData: (file: File) => void;
}

const BUFFER_PRESETS = [0, 10, 15, 30];

export function SettingsModal({
  open,
  onOpenChange,
  preferences,
  apiKey,
  onSave,
  onExportData,
  onImportData,
}: SettingsModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [wakeTime, setWakeTime] = useState(preferences.wakeTime);
  const [sleepTime, setSleepTime] = useState(preferences.sleepTime);
  const [bufferMinutes, setBufferMinutes] = useState(String(preferences.bufferMinutes));
  const [keyInput, setKeyInput] = useState(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setWakeTime(preferences.wakeTime);
      setSleepTime(preferences.sleepTime);
      setBufferMinutes(String(preferences.bufferMinutes));
      setKeyInput(apiKey);
      setShowKey(false);
      setError(null);
    }
  }, [open, preferences, apiKey]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidHHMM(wakeTime) || !isValidHHMM(sleepTime)) {
      setError('请输入合法的时间格式（HH:mm）');
      return;
    }
    const parsedBuffer = Number(bufferMinutes);
    if (!Number.isFinite(parsedBuffer) || parsedBuffer < 0 || parsedBuffer > 120) {
      setError('缓冲时间需在 0 到 120 分钟之间');
      return;
    }
    onSave(
      {
        wakeTime,
        sleepTime,
        bufferMinutes: Math.round(parsedBuffer),
      },
      keyInput.trim()
    );
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">偏好与 API 设置</DialogTitle>
          <DialogDescription className="text-xs text-zinc-500">
            AI 排期将严格参考你的作息边界与任务缓冲时间。
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 pt-1">
          {/* Sleep / Wake Preferences */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-700">
              <Clock className="size-3.5 text-zinc-500" />
              <span>作息偏好</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="wake-time" className="text-xs text-zinc-600">
                  起床时间
                </Label>
                <Input
                  id="wake-time"
                  type="time"
                  value={wakeTime}
                  onChange={(e) => setWakeTime(e.target.value)}
                  className="tabular-nums"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sleep-time" className="text-xs text-zinc-600">
                  入睡时间
                </Label>
                <Input
                  id="sleep-time"
                  type="time"
                  value={sleepTime}
                  onChange={(e) => setSleepTime(e.target.value)}
                  className="tabular-nums"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="buffer-minutes" className="text-xs text-zinc-600">
                任务间缓冲时间（分钟）
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  id="buffer-minutes"
                  type="number"
                  min={0}
                  max={120}
                  step={5}
                  value={bufferMinutes}
                  onChange={(e) => setBufferMinutes(e.target.value)}
                  className="w-24 tabular-nums"
                />
                <div className="flex flex-wrap gap-1">
                  {BUFFER_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBufferMinutes(String(preset))}
                      className={`rounded-md px-2 py-1 text-xs transition-colors ${
                        Number(bufferMinutes) === preset
                          ? 'bg-zinc-900 text-white'
                          : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                      }`}
                    >
                      {preset}m
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="h-px bg-zinc-100" />

          {/* DeepSeek API Key */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-700">
                <KeyRound className="size-3.5 text-zinc-500" />
                <span>DeepSeek API Key</span>
              </div>
              <a
                href="https://platform.deepseek.com/api_keys"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline"
              >
                <span>去获取 Key</span>
                <ExternalLink className="size-3" />
              </a>
            </div>
            <div className="relative">
              <Input
                id="deepseek-key"
                type={showKey ? 'text' : 'password'}
                placeholder="sk-..."
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                className="pr-9 font-mono text-xs"
                autoComplete="off"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
                aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
              >
                {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-zinc-400">
              仅保存在当前浏览器本地，不上传至第三方。分享给朋友时，每位朋友填自己的 Key 即可独立使用。
            </p>
          </div>

          <div className="h-px bg-zinc-100" />

          {/* Local Data Backup */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-zinc-700">本地数据备份</div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 flex-1 gap-1.5 text-xs"
                onClick={onExportData}
              >
                <Download className="size-3.5" />
                导出备份 (.json)
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 flex-1 gap-1.5 text-xs"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="size-3.5" />
                导入恢复
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onImportData(file);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <DialogFooter className="gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            <Button type="submit" size="sm">
              保存设置
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
