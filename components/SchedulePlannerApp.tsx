'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { HeaderBar, type AppViewMode } from '@/components/HeaderBar';
import { TimelineView } from '@/components/TimelineView';
import { MonthView } from '@/components/MonthView';
import { HealthView } from '@/components/HealthView';
import { DailyDiaryBox } from '@/components/DailyDiaryBox';
import { TimeStatsCard } from '@/components/TimeStatsCard';
import { FloatingInputBar } from '@/components/FloatingInputBar';
import { SettingsModal } from '@/components/SettingsModal';
import { TaskModal } from '@/components/TaskModal';
import type {
  AIScheduleOperation,
  AIScheduleResponse,
  DailyDiary,
  DiaryMood,
  ScheduleItem,
  UserPreferences,
} from '@/types/schedule';
import { DEFAULT_PREFERENCES } from '@/types/schedule';
import type {
  AIHealthResponse,
  FoodEntry,
  HealthChatMessage,
  HealthData,
  HealthProfile,
  WorkoutEntry,
} from '@/types/health';
import { DEFAULT_HEALTH_DATA } from '@/types/health';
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
import {
  applyHealthOperations,
  loadHealthData,
  saveHealthData,
} from '@/lib/health-utils';

function getLocalCurrentTimeLabel(): string {
  const now = new Date();
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  const dateStr = formatDateYYYYMMDD(now);
  const timeStr = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  return `${dateStr} ${timeStr} (${weekdays[now.getDay()]})`;
}

export function SchedulePlannerApp() {
  const [hydrated, setHydrated] = useState(false);
  const [viewMode, setViewMode] = useState<AppViewMode>('day');
  const [todayDate, setTodayDate] = useState<string>('');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [diaries, setDiaries] = useState<Record<string, DailyDiary>>({});
  const [healthData, setHealthData] = useState<HealthData>(DEFAULT_HEALTH_DATA);
  const [healthChat, setHealthChat] = useState<HealthChatMessage[]>([]);
  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [apiKey, setApiKey] = useState<string>('');
  const [historyStack, setHistoryStack] = useState<ScheduleItem[][]>([]);
  const [healthHistoryStack, setHealthHistoryStack] = useState<HealthData[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Modals
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ScheduleItem | null>(null);
  const [draftSlot, setDraftSlot] = useState<{ start: string; end: string }>({
    start: '09:00',
    end: '10:00',
  });

  // Ref mirrors for history stacks so Toast undo callbacks always read latest state
  const historyRef = useRef<ScheduleItem[][]>([]);
  historyRef.current = historyStack;

  const healthHistoryRef = useRef<HealthData[]>([]);
  healthHistoryRef.current = healthHistoryStack;

  // Hydrate from localStorage on client mount
  useEffect(() => {
    const today = getTodayDateStr();
    const savedSchedule = loadFromStorage<ScheduleItem[]>(STORAGE_KEYS.SCHEDULE, []);
    const savedDiaries = loadDiaries();
    const savedHealth = loadHealthData();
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
    setHealthData(savedHealth);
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

  // Persist health data
  useEffect(() => {
    if (!hydrated) return;
    saveHealthData(healthData);
  }, [healthData, hydrated]);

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

  const handleUndoSchedule = useCallback(() => {
    const stack = historyRef.current;
    if (stack.length === 0) return;
    const previousSnapshot = stack[stack.length - 1];
    const nextStack = stack.slice(0, -1);
    historyRef.current = nextStack;
    setHistoryStack(nextStack);
    setItems(previousSnapshot);
    toast.success('已撤销上一次 AI 排期变更');
  }, []);

  const handleUndoHealth = useCallback(() => {
    const stack = healthHistoryRef.current;
    if (stack.length === 0) return;
    const prevSnapshot = stack[stack.length - 1];
    const nextStack = stack.slice(0, -1);
    healthHistoryRef.current = nextStack;
    setHealthHistoryStack(nextStack);
    setHealthData(prevSnapshot);
    toast.success('已撤销上一次 AI 健康记录');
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

  // Manual Health handlers
  const handleUpdateHealthProfile = useCallback((profile: HealthProfile) => {
    setHealthData((prev) => ({ ...prev, profile }));
    toast.success('身体档案与目标已保存');
  }, []);

  const handleAddFood = useCallback((entry: Omit<FoodEntry, 'id'>) => {
    setHealthData((prev) => ({
      ...prev,
      foods: [...prev.foods, { ...entry, id: generateId() }],
    }));
    toast.success('饮食已记录');
  }, []);

  const handleDeleteFood = useCallback((id: string) => {
    setHealthData((prev) => ({
      ...prev,
      foods: prev.foods.filter((f) => f.id !== id),
    }));
  }, []);

  const handleAddWorkout = useCallback((entry: Omit<WorkoutEntry, 'id'>) => {
    setHealthData((prev) => ({
      ...prev,
      workouts: [...prev.workouts, { ...entry, id: generateId() }],
    }));
    toast.success('健身已记录');
  }, []);

  const handleDeleteWorkout = useCallback((id: string) => {
    setHealthData((prev) => ({
      ...prev,
      workouts: prev.workouts.filter((w) => w.id !== id),
    }));
  }, []);

  const handleSetWeight = useCallback((date: string, weightKg: number) => {
    setHealthData((prev) => {
      const nextWeights = prev.weights.filter((w) => w.date !== date);
      nextWeights.push({ date, weightKg: Number(weightKg.toFixed(1)) });
      nextWeights.sort((a, b) => a.date.localeCompare(b.date));
      return { ...prev, weights: nextWeights };
    });
    toast.success(`已记录体重 ${weightKg.toFixed(1)} kg`);
  }, []);

  const handleApplySuggestedSchedule = useCallback(
    (ops: AIScheduleOperation[]) => {
      if (ops.length === 0) return;
      const snapshot = items.map((it) => ({ ...it }));
      setHistoryStack((prev) => [...prev.slice(-19), snapshot]);
      setItems((prev) => applyOperations(prev, ops));
      toast.success('训练计划已加入时间轴', {
        duration: 8000,
        action: {
          label: '撤销',
          onClick: () => handleUndoSchedule(),
        },
      });
    },
    [items, handleUndoSchedule]
  );

  const handleExportData = useCallback(() => {
    const payload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      schedule: items,
      diaries,
      health: healthData,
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
  }, [items, diaries, healthData, preferences]);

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
        if (parsed.health && typeof parsed.health === 'object') {
          setHealthData({
            ...DEFAULT_HEALTH_DATA,
            ...parsed.health,
            profile: {
              ...DEFAULT_HEALTH_DATA.profile,
              ...(parsed.health.profile ?? {}),
            },
          });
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

  const handleHealthSubmit = useCallback(
    async (userInput: string): Promise<boolean> => {
      setIsLoading(true);
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (apiKey.trim()) {
          headers['x-deepseek-key'] = apiKey.trim();
        }

        const res = await fetch('/api/health', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            userInput,
            currentTime: getLocalCurrentTimeLabel(),
            selectedDate: selectedDate || getTodayDateStr(),
            healthData,
            preferences,
            existingSchedule: items,
            chatHistory: healthChat.slice(-6).map((m) => ({
              role: m.role,
              content: m.content,
            })),
          }),
        });

        const data = (await res.json().catch(() => null)) as
          | (AIHealthResponse & { error?: string })
          | null;

        if (!res.ok || !data || data.error) {
          const message = data?.error || `请求失败 (${res.status})`;
          toast.error(message, {
            action:
              res.status === 401
                ? { label: '去设置', onClick: () => setSettingsOpen(true) }
                : undefined,
          });
          return false;
        }

        const hasMutations =
          (data.foodOps?.length ?? 0) > 0 ||
          (data.workoutOps?.length ?? 0) > 0 ||
          (data.weightOps?.length ?? 0) > 0 ||
          Boolean(data.profileChanges && Object.keys(data.profileChanges).length > 0);

        if (hasMutations) {
          const snapshot: HealthData = JSON.parse(JSON.stringify(healthData));
          setHealthHistoryStack((prev) => [...prev.slice(-19), snapshot]);
          setHealthData((prev) => applyHealthOperations(prev, data));
          toast(data.reply, {
            duration: 9000,
            action: {
              label: '撤销',
              onClick: () => handleUndoHealth(),
            },
          });
        } else {
          toast.success('AI 教练已回复');
        }

        setHealthChat((prev) => [
          ...prev.slice(-10),
          { role: 'user', content: userInput },
          {
            role: 'assistant',
            content: data.reply,
            suggestedScheduleOps: data.suggestedScheduleOps,
          },
        ]);

        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '网络异常，请检查连接后重试';
        toast.error(`请求失败：${msg}`);
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [apiKey, handleUndoHealth, healthChat, healthData, items, preferences, selectedDate]
  );

  const handleScheduleSubmit = useCallback(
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
          const snapshot = items.map((it) => ({ ...it }));
          setHistoryStack((prev) => [...prev.slice(-19), snapshot]);

          const updated = applyOperations(items, ops);
          setItems(updated);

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
              onClick: () => handleUndoSchedule(),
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
    [apiKey, handleUndoSchedule, items, preferences, selectedDate]
  );

  const handleUnifiedSubmit = useCallback(
    async (text: string): Promise<boolean> => {
      if (viewMode === 'health') {
        return handleHealthSubmit(text);
      }
      return handleScheduleSubmit(text);
    },
    [viewMode, handleHealthSubmit, handleScheduleSubmit]
  );

  const canUndoCurrent =
    viewMode === 'health' ? healthHistoryStack.length > 0 : historyStack.length > 0;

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
        canUndo={canUndoCurrent}
        onUndo={viewMode === 'health' ? handleUndoHealth : handleUndoSchedule}
        hasApiKey={Boolean(apiKey.trim())}
        dayItemCount={dayItems.length}
        dayDoneCount={dayDoneCount}
      />

      <main className="flex-1">
        {viewMode === 'day' && (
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
        )}

        {viewMode === 'month' && (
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

        {viewMode === 'health' && (
          <HealthView
            selectedDate={selectedDate}
            todayDate={todayDate}
            healthData={healthData}
            chatMessages={healthChat}
            isLoading={isLoading}
            onUpdateProfile={handleUpdateHealthProfile}
            onAddFood={handleAddFood}
            onDeleteFood={handleDeleteFood}
            onAddWorkout={handleAddWorkout}
            onDeleteWorkout={handleDeleteWorkout}
            onSetWeight={handleSetWeight}
            onQuickPrompt={(prompt) => void handleHealthSubmit(prompt)}
            onApplySuggestedSchedule={handleApplySuggestedSchedule}
            onClearChat={() => setHealthChat([])}
          />
        )}
      </main>

      <FloatingInputBar
        mode={viewMode === 'health' ? 'health' : 'schedule'}
        isLoading={isLoading}
        onSubmit={handleUnifiedSubmit}
        showSuggestions={
          viewMode === 'health'
            ? healthData.foods.length === 0 && healthData.workouts.length === 0
            : items.length === 0
        }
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
