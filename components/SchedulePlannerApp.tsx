'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { HeaderBar } from '@/components/HeaderBar';
import { TimelineView } from '@/components/TimelineView';
import { MonthView } from '@/components/MonthView';
import { DailyDiaryBox } from '@/components/DailyDiaryBox';
import { TimeStatsCard } from '@/components/TimeStatsCard';
import { FloatingInputBar } from '@/components/FloatingInputBar';
import { SettingsModal } from '@/components/SettingsModal';
import { TaskModal } from '@/components/TaskModal';
import type {
  AIScheduleResponse,
  DailyDiary,
  DiaryMood,
  ScheduleItem,
  UserPreferences,
} from '@/types/schedule';
import { DEFAULT_PREFERENCES } from '@/types/schedule';
import {
  STORAGE_KEYS,
  applyOperations,
  formatDateYYYYMMDD,
  generateId,
  getTodayDateStr,
  loadDiaries,
  loadFromStorage,
  loadPreferences,
  normalizeCategory,
  pad2,
  saveToStorage,
  timeToMinutes,
} from '@/lib/schedule-utils';

function getLocalCurrentTimeLabel(): string {
  const now = new Date();
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const dateStr = formatDateYYYYMMDD(now);
  const timeStr = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  return `${dateStr} ${timeStr} (${weekdays[now.getDay()]})`;
}

export function SchedulePlannerApp() {
  const [hydrated, setHydrated] = useState(false);
  const [viewMode, setViewMode] = useState<'day' | 'month'>('day');
  const [todayDate, setTodayDate] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [diaries, setDiaries] = useState<Record<string, DailyDiary>>({});
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [apiKey, setApiKey] = useState<string>('');
  const [historyStack, setHistoryStack] = useState<ScheduleItem[][]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Modals
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ScheduleItem | null>(null);
  const [draftSlot, setDraftSlot] = useState<{ start: string; end: string }>({
    start: '09:00',
    end: '10:00',
  });

  // Ref mirror for history stack so Toast undo action always reads latest stack
  const historyRef = useRef<ScheduleItem[][]>([]);
  historyRef.current = historyStack;

  // Hydrate from localStorage on client mount
  useEffect(() => {
    const today = getTodayDateStr();
    const savedSchedule = loadFromStorage<ScheduleItem[]>(STORAGE_KEYS.SCHEDULE, []);
    const savedDiaries = loadDiaries();
    const savedPrefs = loadPreferences();
    const savedKey = loadFromStorage<string>(STORAGE_KEYS.API_KEY, '');

    setTodayDate(today);
    setSelectedDate(today);
    setItems(
      Array.isArray(savedSchedule)
        ? savedSchedule.map((it) => ({
            ...it,
            category: normalizeCategory(it.category),
          }))
        : []
    );
    setDiaries(savedDiaries);
    setPreferences(savedPrefs);
    setApiKey(typeof savedKey === 'string' ? savedKey : '');
    setHydrated(true);
  }, []);

  // Persist schedule changes
  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.SCHEDULE, items);
  }, [items, hydrated]);

  // Persist diaries
  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.DIARIES, diaries);
  }, [diaries, hydrated]);

  // Persist preferences
  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.PREFERENCES, preferences);
  }, [preferences, hydrated]);

  // Persist API key
  useEffect(() => {
    if (!hydrated) return;
    saveToStorage(STORAGE_KEYS.API_KEY, apiKey);
  }, [apiKey, hydrated]);

  const dayItems = useMemo(() => {
    return items
      .filter((item) => item.date === selectedDate)
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
  }, [items, selectedDate]);

  const dayDoneCount = useMemo(
    () => dayItems.filter((item) => item.status === 'done').length,
    [dayItems]
  );

  const handleUndo = useCallback(() => {
    const stack = historyRef.current;
    if (stack.length === 0) return;
    const previousSnapshot = stack[stack.length - 1];
    const nextStack = stack.slice(0, -1);
    historyRef.current = nextStack;
    setHistoryStack(nextStack);
    setItems(previousSnapshot);
    toast.success('已撤销上一次 AI 排期变更');
  }, []);

  const handleToggleStatus = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, status: item.status === 'done' ? 'todo' : 'done' }
          : item
      )
    );
  }, []);

  const handleDiaryChange = useCallback(
    (date: string, content: string, mood?: DiaryMood) => {
      if (!date) return;
      setDiaries((prev) => {
        const next = { ...prev };
        if (!content.trim() && !mood) {
          delete next[date];
        } else {
          next[date] = {
            date,
            content,
            mood,
            updatedAt: new Date().toISOString(),
          };
        }
        return next;
      });
    },
    []
  );

  const handleOpenAddModal = useCallback((start = '09:00', end = '10:00') => {
    setEditingItem(null);
    setDraftSlot({ start, end });
    setTaskModalOpen(true);
  }, []);

  const handleSelectItem = useCallback((item: ScheduleItem) => {
    setEditingItem(item);
    setTaskModalOpen(true);
  }, []);

  const handleSaveTask = useCallback(
    (data: Omit<ScheduleItem, 'id'>, existingId?: string) => {
      setItems((prev) => {
        if (existingId) {
          return prev.map((item) =>
            item.id === existingId ? { ...data, id: existingId } : item
          );
        }
        return [...prev, { ...data, id: generateId() }];
      });
      toast.success(existingId ? '日程已更新' : '日程已添加');
    },
    []
  );

  const handleDeleteTask = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    toast.success('日程已删除');
  }, []);

  const handleSaveSettings = useCallback(
    (nextPrefs: UserPreferences, nextKey: string) => {
      setPreferences(nextPrefs);
      setApiKey(nextKey);
      toast.success('偏好设置已保存');
    },
    []
  );

  const handleExportData = useCallback(() => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      schedule: items,
      diaries,
      preferences,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tempo-backup-${getTodayDateStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('已导出本地备份文件');
  }, [items, diaries, preferences]);

  const handleImportData = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.schedule)) {
          setItems(
            parsed.schedule.map((it: ScheduleItem) => ({
              ...it,
              category: normalizeCategory(it.category),
            }))
          );
        }
        if (parsed.diaries && typeof parsed.diaries === 'object') {
          setDiaries(parsed.diaries);
        }
        if (parsed.preferences && typeof parsed.preferences === 'object') {
          setPreferences({
            ...DEFAULT_PREFERENCES,
            ...parsed.preferences,
          });
        }
        toast.success('备份导入成功');
      } catch {
        toast.error('备份文件格式无效，请选择导出的 .json 文件');
      }
    };
    reader.readAsText(file);
  }, []);

  const handleAISubmit = useCallback(
    async (userInput: string): Promise<boolean> => {
      setIsLoading(true);
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (apiKey.trim()) {
          headers['x-deepseek-key'] = apiKey.trim();
        }

        const res = await fetch('/api/schedule', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            userInput,
            currentTime: getLocalCurrentTimeLabel(),
            preferences,
            existingSchedule: items,
          }),
        });

        const data = (await res.json().catch(() => null)) as
          | (AIScheduleResponse & { error?: string })
          | null;

        if (!res.ok || !data || data.error) {
          const message = data?.error || `请求失败 (${res.status})`;
          toast.error(message, {
            action:
              res.status === 401
                ? {
                    label: '去设置',
                    onClick: () => setSettingsOpen(true),
                  }
                : undefined,
          });
          return false;
        }

        const ops = data.operations ?? [];

        if (ops.length > 0) {
          // Push snapshot to history stack BEFORE applying AI operations
          const snapshot = items.map((it) => ({ ...it }));
          setHistoryStack((prev) => [...prev.slice(-19), snapshot]);

          const updated = applyOperations(items, ops);
          setItems(updated);

          // Auto-switch date if AI scheduled items on a different day than currently viewed
          const affectedDates = new Set<string>();
          for (const op of ops) {
            if (op.action === 'add') affectedDates.add(op.item.date);
            if (op.action === 'update' && op.changes.date) {
              affectedDates.add(op.changes.date);
            }
          }
          if (affectedDates.size > 0 && !affectedDates.has(selectedDate)) {
            const firstDate = Array.from(affectedDates).sort()[0];
            if (firstDate) setSelectedDate(firstDate);
          }

          toast(data.reply, {
            duration: 10000,
            action: {
              label: '撤销',
              onClick: () => handleUndo(),
            },
          });
        } else {
          toast.info(data.reply, { duration: 6000 });
        }

        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '网络异常，请检查连接后重试';
        toast.error(`请求失败：${msg}`);
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [apiKey, handleUndo, items, preferences, selectedDate]
  );

  return (
    <div className="flex min-h-screen flex-col">
      <HeaderBar
        selectedDate={selectedDate}
        todayDate={todayDate}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
        onSelectDate={setSelectedDate}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAddModal={() => handleOpenAddModal()}
        canUndo={historyStack.length > 0}
        onUndo={handleUndo}
        hasApiKey={Boolean(apiKey.trim())}
        dayItemCount={dayItems.length}
        dayDoneCount={dayDoneCount}
      />

      <main className="flex-1">
        {viewMode === 'day' ? (
          <>
            <DailyDiaryBox
              date={selectedDate}
              todayDate={todayDate}
              diary={diaries[selectedDate]}
              onChange={handleDiaryChange}
            />
            <div className="mx-auto w-full max-w-4xl px-2 pt-2.5 sm:px-6">
              <TimeStatsCard
                title={selectedDate === todayDate ? '今日时间统计' : '当日时间统计'}
                items={dayItems}
                collapsible
                defaultExpanded={false}
              />
            </div>
            <TimelineView
              selectedDate={selectedDate}
              todayDate={todayDate}
              items={dayItems}
              preferences={preferences}
              onToggleStatus={handleToggleStatus}
              onSelectItem={handleSelectItem}
              onClickEmptySlot={handleOpenAddModal}
            />
          </>
        ) : (
          <MonthView
            selectedDate={selectedDate}
            todayDate={todayDate}
            items={items}
            diaries={diaries}
            onSelectDate={setSelectedDate}
            onOpenDayTimeline={(date) => {
              setSelectedDate(date);
              setViewMode('day');
            }}
            onSelectItem={handleSelectItem}
          />
        )}
      </main>

      <FloatingInputBar
        isLoading={isLoading}
        onSubmit={handleAISubmit}
        showSuggestions={items.length === 0}
      />

      <SettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        preferences={preferences}
        apiKey={apiKey}
        onSave={handleSaveSettings}
        onExportData={handleExportData}
        onImportData={handleImportData}
      />

      <TaskModal
        open={taskModalOpen}
        onOpenChange={setTaskModalOpen}
        item={editingItem}
        defaultDate={selectedDate}
        defaultStartTime={draftSlot.start}
        defaultEndTime={draftSlot.end}
        onSave={handleSaveTask}
        onDelete={handleDeleteTask}
      />
    </div>
  );
}
