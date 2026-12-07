'use client';

import React, { useEffect, useState } from 'react';
import { Lock, Sparkles, Trash2 } from 'lucide-react';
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
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import type { ScheduleItem, TaskCategory } from '@/types/schedule';
import {
  CATEGORIES,
  CATEGORY_META,
  isValidTimeRange,
} from '@/lib/schedule-utils';

interface TaskModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** If provided, edits existing item; otherwise creates a new one. */
  item: ScheduleItem | null;
  defaultDate: string;
  defaultStartTime?: string;
  defaultEndTime?: string;
  onSave: (data: Omit<ScheduleItem, 'id'>, existingId?: string) => void;
  onDelete?: (id: string) => void;
}

export function TaskModal({
  open,
  onOpenChange,
  item,
  defaultDate,
  defaultStartTime = '09:00',
  defaultEndTime = '10:00',
  onSave,
  onDelete,
}: TaskModalProps) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState(defaultStartTime);
  const [endTime, setEndTime] = useState(defaultEndTime);
  const [category, setCategory] = useState<TaskCategory>('study');
  const [isFixed, setIsFixed] = useState(false);
  const [isUnplanned, setIsUnplanned] = useState(false);
  const [status, setStatus] = useState<'todo' | 'done'>('todo');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (item) {
      setTitle(item.title);
      setDate(item.date);
      setStartTime(item.startTime);
      setEndTime(item.endTime);
      setCategory(item.category);
      setIsFixed(item.isFixed);
      setIsUnplanned(Boolean(item.isUnplanned));
      setStatus(item.status);
      setNotes(item.notes ?? '');
    } else {
      setTitle('');
      setDate(defaultDate);
      setStartTime(defaultStartTime);
      setEndTime(defaultEndTime);
      setCategory('study');
      setIsFixed(false);
      setIsUnplanned(false);
      setStatus('todo');
      setNotes('');
    }
    setError(null);
  }, [open, item, defaultDate, defaultStartTime, defaultEndTime]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setError('请输入日程标题');
      return;
    }
    if (!date) {
      setError('请选择日期');
      return;
    }
    if (!isValidTimeRange(startTime, endTime)) {
      setError('结束时间必须晚于开始时间');
      return;
    }

    onSave(
      {
        title: trimmed,
        date,
        startTime,
        endTime,
        category,
        isFixed,
        isUnplanned: isUnplanned || undefined,
        status,
        notes: notes.trim() || undefined,
      },
      item?.id
    );
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base font-semibold">
            {item ? '编辑日程' : '新建日程'}
          </DialogTitle>
          <DialogDescription className="text-xs text-zinc-500">
            {item ? '手动调整时间、分类或标记为固定日程。' : '手动添加一条日程到时间轴。'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          <div className="space-y-1.5">
            <Label htmlFor="task-title" className="text-xs text-zinc-600">
              标题
            </Label>
            <Input
              id="task-title"
              placeholder="例如：产品评审会 / 深度阅读"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
              required
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-3 space-y-1.5 sm:col-span-1">
              <Label htmlFor="task-date" className="text-xs text-zinc-600">
                日期
              </Label>
              <Input
                id="task-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="tabular-nums"
                required
              />
            </div>
            <div className="col-span-1.5 space-y-1.5 sm:col-span-1">
              <Label htmlFor="task-start" className="text-xs text-zinc-600">
                开始
              </Label>
              <Input
                id="task-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="tabular-nums"
                required
              />
            </div>
            <div className="col-span-1.5 space-y-1.5 sm:col-span-1">
              <Label htmlFor="task-end" className="text-xs text-zinc-600">
                结束
              </Label>
              <Input
                id="task-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="tabular-nums"
                required
              />
            </div>
          </div>

          {/* Category pills */}
          <div className="space-y-1.5">
            <Label className="text-xs text-zinc-600">分类</Label>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => {
                const meta = CATEGORY_META[cat];
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    title={meta.hint}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all ${
                      active
                        ? `${meta.bg} ${meta.border} ${meta.text} ring-1 ring-zinc-900/10`
                        : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                    }`}
                  >
                    <span className={`size-2 rounded-full ${meta.dot}`} />
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Toggles */}
          <div className="flex flex-col gap-2.5 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-800">
                  <Lock className="size-3.5 text-zinc-500" />
                  <span>固定日程</span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  AI 排期时将严格避开此时间段，不会自动挪动。
                </p>
              </div>
              <Switch
                checked={isFixed}
                onCheckedChange={(checked) => setIsFixed(Boolean(checked))}
                aria-label="固定日程"
              />
            </div>

            <div className="h-px bg-zinc-200/70" />
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-800">
                  <Sparkles className="size-3.5 text-amber-500" />
                  <span>计划外实际记录</span>
                </div>
                <p className="text-[11px] text-zinc-500">
                  用于事后补录临时做的事情（默认标记为已完成）。
                </p>
              </div>
              <Switch
                checked={isUnplanned}
                onCheckedChange={(checked) => {
                  const next = Boolean(checked);
                  setIsUnplanned(next);
                  if (next && !item) setStatus('done');
                }}
                aria-label="计划外实际记录"
              />
            </div>

            {item && (
              <>
                <div className="h-px bg-zinc-200/70" />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-zinc-800">标记为已完成</span>
                  <Switch
                    checked={status === 'done'}
                    onCheckedChange={(checked) => setStatus(checked ? 'done' : 'todo')}
                    aria-label="标记为已完成"
                  />
                </div>
              </>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-notes" className="text-xs text-zinc-600">
              备注（可选）
            </Label>
            <Textarea
              id="task-notes"
              placeholder="补充地点、链接或准备事项..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="resize-none text-xs"
            />
          </div>

          {error && <p className="text-xs font-medium text-red-600">{error}</p>}

          <DialogFooter className="flex-row items-center justify-between gap-2 pt-1 sm:justify-between">
            {item && onDelete ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                onClick={() => {
                  onDelete(item.id);
                  onOpenChange(false);
                }}
              >
                <Trash2 className="mr-1 size-3.5" />
                删除
              </Button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                取消
              </Button>
              <Button type="submit" size="sm">
                {item ? '保存修改' : '添加日程'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
