'use client';

import React, { useMemo, useState } from 'react';
import {
  Activity,
  CalendarPlus,
  Dumbbell,
  Flame,
  Plus,
  Scale,
  Settings2,
  Sparkles,
  Target,
  Trash2,
  Utensils,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type {
  ActivityLevel,
  FoodEntry,
  Gender,
  HealthChatMessage,
  HealthData,
  HealthProfile,
  MealType,
  WorkoutEntry,
} from '@/types/health';
import type { AIScheduleOperation } from '@/types/schedule';
import {
  ACTIVITY_META,
  MEAL_META,
  calculateBMR,
  calculateGoalPlan,
  calculateTDEE,
  getLatestWeightKg,
} from '@/lib/health-utils';

interface HealthViewProps {
  selectedDate: string;
  todayDate: string;
  healthData: HealthData;
  chatMessages: HealthChatMessage[];
  isLoading: boolean;
  onUpdateProfile: (profile: HealthProfile) => void;
  onAddFood: (entry: Omit<FoodEntry, 'id'>) => void;
  onDeleteFood: (id: string) => void;
  onAddWorkout: (entry: Omit<WorkoutEntry, 'id'>) => void;
  onDeleteWorkout: (id: string) => void;
  onSetWeight: (date: string, weightKg: number) => void;
  onQuickPrompt: (prompt: string) => void;
  onApplySuggestedSchedule: (ops: AIScheduleOperation[]) => void;
  onClearChat: () => void;
}

const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
const ACTIVITY_LEVELS: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active'];

export function HealthView({
  selectedDate,
  todayDate,
  healthData,
  chatMessages,
  isLoading,
  onUpdateProfile,
  onAddFood,
  onDeleteFood,
  onAddWorkout,
  onDeleteWorkout,
  onSetWeight,
  onQuickPrompt,
  onApplySuggestedSchedule,
  onClearChat,
}: HealthViewProps) {
  const [showProfileForm, setShowProfileForm] = useState(false);
  const [showFoodForm, setShowFoodForm] = useState(false);
  const [showWorkoutForm, setShowWorkoutForm] = useState(false);

  // Quick weight input
  const todayWeightEntry = healthData.weights.find((w) => w.date === selectedDate);
  const [weightInput, setWeightInput] = useState('');

  // Manual food form
  const [foodName, setFoodName] = useState('');
  const [foodCalories, setFoodCalories] = useState('');
  const [foodMeal, setFoodMeal] = useState<MealType>('lunch');

  // Manual workout form
  const [workoutName, setWorkoutName] = useState('');
  const [workoutDuration, setWorkoutDuration] = useState('30');
  const [workoutBurn, setWorkoutBurn] = useState('250');

  // Profile draft
  const [profileDraft, setProfileDraft] = useState<HealthProfile>(healthData.profile);

  const openProfileEditor = () => {
    setProfileDraft(healthData.profile);
    setShowProfileForm((v) => !v);
  };

  const dayFoods = useMemo(
    () => healthData.foods.filter((f) => f.date === selectedDate),
    [healthData.foods, selectedDate]
  );

  const dayWorkouts = useMemo(
    () => healthData.workouts.filter((w) => w.date === selectedDate),
    [healthData.workouts, selectedDate]
  );

  const latestWeight = useMemo(() => getLatestWeightKg(healthData), [healthData]);
  const bmr = useMemo(
    () => calculateBMR(healthData.profile, latestWeight),
    [healthData.profile, latestWeight]
  );
  const tdee = useMemo(
    () => calculateTDEE(healthData.profile, latestWeight),
    [healthData.profile, latestWeight]
  );
  const goalPlan = useMemo(
    () => calculateGoalPlan(healthData.profile, latestWeight, todayDate),
    [healthData.profile, latestWeight, todayDate]
  );

  const totalIntake = useMemo(
    () => dayFoods.reduce((sum, f) => sum + f.calories, 0),
    [dayFoods]
  );
  const totalProtein = useMemo(
    () => Math.round(dayFoods.reduce((sum, f) => sum + (f.proteinG ?? 0), 0)),
    [dayFoods]
  );
  const totalCarbs = useMemo(
    () => Math.round(dayFoods.reduce((sum, f) => sum + (f.carbsG ?? 0), 0)),
    [dayFoods]
  );
  const totalFat = useMemo(
    () => Math.round(dayFoods.reduce((sum, f) => sum + (f.fatG ?? 0), 0)),
    [dayFoods]
  );
  const totalWorkoutBurn = useMemo(
    () => dayWorkouts.reduce((sum, w) => sum + w.caloriesBurned, 0),
    [dayWorkouts]
  );

  const totalBurn = tdee + totalWorkoutBurn;
  const deficit = totalBurn - totalIntake;
  const recommendedIntake =
    goalPlan.recommendedDailyDeficit !== null
      ? Math.max(1200, totalBurn - Math.min(850, Math.max(-500, goalPlan.recommendedDailyDeficit)))
      : totalBurn;
  const intakeRatio = Math.min(100, Math.round((totalIntake / Math.max(1, recommendedIntake)) * 100));

  // Sorted weights for SVG line chart (last 14 entries)
  const chartWeights = useMemo(() => {
    return [...healthData.weights]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14);
  }, [healthData.weights]);

  const handleWeightSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(weightInput);
    if (!Number.isFinite(val) || val < 20 || val > 300) return;
    onSetWeight(selectedDate, val);
    setWeightInput('');
  };

  const handleFoodSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cal = Number(foodCalories);
    if (!foodName.trim() || !Number.isFinite(cal) || cal < 0) return;
    onAddFood({
      date: selectedDate,
      mealType: foodMeal,
      name: foodName.trim(),
      calories: Math.round(cal),
    });
    setFoodName('');
    setFoodCalories('');
    setShowFoodForm(false);
  };

  const handleWorkoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(workoutDuration);
    const burn = Number(workoutBurn);
    if (!workoutName.trim() || !Number.isFinite(mins) || mins <= 0 || !Number.isFinite(burn)) {
      return;
    }
    onAddWorkout({
      date: selectedDate,
      name: workoutName.trim(),
      durationMinutes: Math.round(mins),
      caloriesBurned: Math.max(0, Math.round(burn)),
    });
    setWorkoutName('');
    setShowWorkoutForm(false);
  };

  const handleProfileSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(profileDraft);
    setShowProfileForm(false);
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-3.5 px-2 pt-3 pb-48 sm:px-6 sm:pt-4">
      {/* 1. Calorie Deficit Dashboard */}
      <section className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <Flame className="size-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">今日热量缺口</h2>
              <p className="text-[11px] text-zinc-400 tabular-nums">
                基础代谢 {bmr} · 日常总消耗(TDEE) {tdee} kcal
              </p>
            </div>
          </div>
          <div className="text-right">
            <div
              className={`font-mono text-xl font-bold tabular-nums ${
                deficit >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {deficit >= 0 ? `+${deficit}` : deficit}
              <span className="ml-1 text-xs font-medium text-zinc-400">kcal</span>
            </div>
            <p className="text-[10px] text-zinc-400">
              {deficit >= 0 ? '热量缺口（消耗 > 摄入）' : '热量盈余（摄入 > 消耗）'}
            </p>
          </div>
        </div>

        {/* 3 Key Metrics */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-2.5">
            <div className="text-[11px] text-zinc-500">饮食摄入</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-900 tabular-nums">
              {totalIntake} <span className="text-[10px] font-normal text-zinc-400">kcal</span>
            </div>
          </div>
          <div className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-2.5">
            <div className="text-[11px] text-zinc-500">运动消耗</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-700 tabular-nums">
              +{totalWorkoutBurn}{' '}
              <span className="text-[10px] font-normal text-zinc-400">kcal</span>
            </div>
          </div>
          <div className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-2.5">
            <div className="text-[11px] text-zinc-500">总消耗</div>
            <div className="mt-0.5 font-mono text-sm font-semibold text-zinc-900 tabular-nums">
              {totalBurn} <span className="text-[10px] font-normal text-zinc-400">kcal</span>
            </div>
          </div>
        </div>

        {/* Intake Progress Bar + Macros */}
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-500 tabular-nums">
            <span>
              摄入进度（参考上限 {recommendedIntake} kcal）
            </span>
            <span>{intakeRatio}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100">
            <div
              style={{ width: `${intakeRatio}%` }}
              className={`h-full rounded-full transition-all duration-300 ${
                totalIntake > recommendedIntake ? 'bg-rose-500' : 'bg-emerald-500'
              }`}
            />
          </div>
          {(totalProtein > 0 || totalCarbs > 0 || totalFat > 0) && (
            <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-zinc-500 tabular-nums">
              <span>蛋白质 {totalProtein}g</span>
              <span>碳水 {totalCarbs}g</span>
              <span>脂肪 {totalFat}g</span>
            </div>
          )}
        </div>
      </section>

      {/* 2. Weight Management & Target Goal */}
      <section className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
              <Scale className="size-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">体重管理与目标</h2>
              <p className="text-[11px] text-zinc-400">
                当前 <strong className="text-zinc-700">{latestWeight} kg</strong> → 目标{' '}
                <strong className="text-zinc-700">{healthData.profile.targetWeightKg} kg</strong>
                {goalPlan.daysLeft !== null && (
                  <span> · 剩余 {goalPlan.daysLeft} 天</span>
                )}
              </p>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1 rounded-lg px-2.5 text-xs"
            onClick={openProfileEditor}
          >
            <Settings2 className="size-3.5" />
            <span>目标与档案</span>
          </Button>
        </div>

        {/* Target Summary Strip */}
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-zinc-100 px-2.5 py-1 text-zinc-700 tabular-nums">
            <Target className="size-3 text-sky-600" />
            {goalPlan.diffKg > 0
              ? `距离目标还需减 ${goalPlan.diffKg} kg`
              : goalPlan.diffKg < 0
                ? `距离目标还需增 ${Math.abs(goalPlan.diffKg)} kg`
                : '已达成目标体重 🎉'}
          </span>
          {goalPlan.recommendedDailyDeficit !== null && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 tabular-nums ${
                goalPlan.isAggressive
                  ? 'bg-amber-50 text-amber-800'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              建议日缺口 {goalPlan.recommendedDailyDeficit} kcal
              {goalPlan.isAggressive && '（偏激进，建议放宽日期）'}
            </span>
          )}
        </div>

        {/* Collapsible Profile & Goal Form */}
        {showProfileForm && (
          <form
            onSubmit={handleProfileSave}
            className="mb-3 space-y-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3"
          >
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="space-y-1">
                <Label className="text-[11px] text-zinc-600">性别</Label>
                <div className="flex rounded-lg border border-zinc-200 bg-white p-0.5 text-xs">
                  {(['male', 'female'] as Gender[]).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setProfileDraft((p) => ({ ...p, gender: g }))}
                      className={`flex-1 rounded-md py-1 font-medium ${
                        profileDraft.gender === g
                          ? 'bg-zinc-900 text-white'
                          : 'text-zinc-600'
                      }`}
                    >
                      {g === 'male' ? '男' : '女'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-zinc-600">年龄</Label>
                <Input
                  type="number"
                  min={10}
                  max={100}
                  value={profileDraft.age}
                  onChange={(e) =>
                    setProfileDraft((p) => ({ ...p, age: Number(e.target.value) || 20 }))
                  }
                  className="h-8 bg-white text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-zinc-600">身高 (cm)</Label>
                <Input
                  type="number"
                  min={120}
                  max={230}
                  value={profileDraft.heightCm}
                  onChange={(e) =>
                    setProfileDraft((p) => ({
                      ...p,
                      heightCm: Number(e.target.value) || 170,
                    }))
                  }
                  className="h-8 bg-white text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-zinc-600">初始体重 (kg)</Label>
                <Input
                  type="number"
                  step="0.1"
                  min={30}
                  max={250}
                  value={profileDraft.initialWeightKg}
                  onChange={(e) =>
                    setProfileDraft((p) => ({
                      ...p,
                      initialWeightKg: Number(e.target.value) || 65,
                    }))
                  }
                  className="h-8 bg-white text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-[11px] text-zinc-600">目标体重 (kg)</Label>
                <Input
                  type="number"
                  step="0.1"
                  min={30}
                  max={250}
                  value={profileDraft.targetWeightKg}
                  onChange={(e) =>
                    setProfileDraft((p) => ({
                      ...p,
                      targetWeightKg: Number(e.target.value) || 60,
                    }))
                  }
                  className="h-8 bg-white text-xs tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-zinc-600">目标日期</Label>
                <Input
                  type="date"
                  value={profileDraft.targetDate}
                  onChange={(e) =>
                    setProfileDraft((p) => ({ ...p, targetDate: e.target.value }))
                  }
                  className="h-8 bg-white text-xs tabular-nums"
                />
              </div>
              <div className="col-span-2 space-y-1 sm:col-span-1">
                <Label className="text-[11px] text-zinc-600">日常活动量</Label>
                <select
                  value={profileDraft.activityLevel}
                  onChange={(e) =>
                    setProfileDraft((p) => ({
                      ...p,
                      activityLevel: e.target.value as ActivityLevel,
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-input bg-white px-2 text-xs text-zinc-800 outline-none focus:border-zinc-400"
                >
                  {ACTIVITY_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {ACTIVITY_META[lvl].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setShowProfileForm(false)}
              >
                取消
              </Button>
              <Button type="submit" size="sm" className="h-7 text-xs">
                保存档案与目标
              </Button>
            </div>
          </form>
        )}

        {/* Weight Line Chart */}
        <WeightLineChart
          weights={chartWeights}
          targetWeightKg={healthData.profile.targetWeightKg}
        />

        {/* Quick Weight Log Row */}
        <form onSubmit={handleWeightSubmit} className="mt-3 flex items-center gap-2">
          <Input
            type="number"
            step="0.1"
            min={20}
            max={300}
            placeholder={
              todayWeightEntry
                ? `当日已记 ${todayWeightEntry.weightKg} kg，输入可更新`
                : '输入今日体重 (kg)，如 64.2'
            }
            value={weightInput}
            onChange={(e) => setWeightInput(e.target.value)}
            className="h-8 flex-1 text-xs tabular-nums"
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            className="h-8 shrink-0 text-xs"
            disabled={!weightInput.trim()}
          >
            记录体重
          </Button>
        </form>
      </section>

      {/* 3. AI Health Coach Analysis & Training Plan Discussion */}
      <section className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
              <Sparkles className="size-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900">AI 体重分析与训练商讨</h2>
              <p className="text-[11px] text-zinc-400">
                直接使用底部输入框对话，或点下方快捷分析
              </p>
            </div>
          </div>
          {chatMessages.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 px-2 text-[11px] text-zinc-400 hover:text-zinc-700"
              onClick={onClearChat}
            >
              清空记录
            </Button>
          )}
        </div>

        {/* Quick Coach Prompts */}
        <div className="mb-3 flex flex-wrap gap-1.5">
          {[
            '帮我智能分析最近的体重变化和热量缺口',
            '结合我今天的日程，帮我商讨一个每日训练计划',
            '今天晚上吃什么比较合适，帮我控制在缺口内？',
          ].map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isLoading}
              onClick={() => onQuickPrompt(prompt)}
              className="rounded-full border border-zinc-200/90 bg-zinc-50 px-2.5 py-1 text-[11px] text-zinc-600 transition-colors hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        {chatMessages.length > 0 && (
          <div className="space-y-2.5">
            {chatMessages.slice(-4).map((msg, idx) => (
              <div
                key={idx}
                className={`rounded-xl px-3 py-2.5 text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'ml-8 bg-zinc-900 text-white'
                    : 'mr-2 border border-zinc-200/70 bg-zinc-50/80 text-zinc-800'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.content}</p>
                {msg.role === 'assistant' &&
                  msg.suggestedScheduleOps &&
                  msg.suggestedScheduleOps.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-2.5 py-2">
                      <div className="text-[11px] text-emerald-900">
                        <Activity className="mr-1 inline size-3.5 text-emerald-600" />
                        建议训练日程：
                        {msg.suggestedScheduleOps
                          .map((op) =>
                            op.action === 'add'
                              ? `${op.item.title} (${op.item.startTime}–${op.item.endTime})`
                              : ''
                          )
                          .filter(Boolean)
                          .join('、')}
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        className="h-7 gap-1 rounded-md bg-emerald-600 px-2.5 text-[11px] text-white hover:bg-emerald-700"
                        onClick={() =>
                          onApplySuggestedSchedule(msg.suggestedScheduleOps!)
                        }
                      >
                        <CalendarPlus className="size-3" />
                        一键排入时间轴
                      </Button>
                    </div>
                  )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Food & Workout Logs Grid */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {/* Food Log Card */}
        <section className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <Utensils className="size-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-zinc-900">饮食记录</h3>
                <p className="text-[11px] text-zinc-400 tabular-nums">
                  {dayFoods.length} 项 · 共 {totalIntake} kcal
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-xs text-zinc-600"
              onClick={() => setShowFoodForm((v) => !v)}
            >
              <Plus className="size-3.5" />
              手动记
            </Button>
          </div>

          {showFoodForm && (
            <form
              onSubmit={handleFoodSubmit}
              className="mb-3 space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-2.5"
            >
              <div className="flex gap-1">
                {MEAL_TYPES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setFoodMeal(m)}
                    className={`flex-1 rounded-md py-1 text-[11px] font-medium ${
                      foodMeal === m
                        ? 'bg-zinc-900 text-white'
                        : 'bg-white text-zinc-600'
                    }`}
                  >
                    {MEAL_META[m].label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <Input
                  placeholder="食物名称（如 鸡胸肉沙拉）"
                  value={foodName}
                  onChange={(e) => setFoodName(e.target.value)}
                  className="h-8 flex-1 bg-white text-xs"
                  required
                />
                <Input
                  type="number"
                  min={0}
                  placeholder="kcal"
                  value={foodCalories}
                  onChange={(e) => setFoodCalories(e.target.value)}
                  className="h-8 w-20 bg-white text-xs tabular-nums"
                  required
                />
              </div>
              <div className="flex justify-end gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setShowFoodForm(false)}
                >
                  取消
                </Button>
                <Button type="submit" size="sm" className="h-7 text-xs">
                  添加
                </Button>
              </div>
            </form>
          )}

          {dayFoods.length === 0 ? (
            <p className="py-5 text-center text-xs text-zinc-400">
              还没记饮食，直接对底部输入框说“中午吃了一碗牛肉面”即可自动算热量。
            </p>
          ) : (
            <div className="space-y-1.5">
              {dayFoods.map((food) => {
                const meal = MEAL_META[food.mealType];
                return (
                  <div
                    key={food.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-zinc-100 bg-zinc-50/60 px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${meal.color}`}
                        >
                          {meal.label}
                        </span>
                        <span className="truncate text-xs font-medium text-zinc-800">
                          {food.name}
                        </span>
                      </div>
                      {(food.proteinG || food.carbsG || food.fatG) && (
                        <p className="mt-0.5 text-[10px] text-zinc-400 tabular-nums">
                          蛋 {food.proteinG ?? 0}g · 碳 {food.carbsG ?? 0}g · 脂{' '}
                          {food.fatG ?? 0}g
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-zinc-800 tabular-nums">
                        {food.calories} kcal
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteFood(food.id)}
                        className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-500"
                        aria-label="删除饮食记录"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Workout Log Card */}
        <section className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex size-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <Dumbbell className="size-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-zinc-900">健身记录</h3>
                <p className="text-[11px] text-zinc-400 tabular-nums">
                  {dayWorkouts.length} 项 · 消耗 {totalWorkoutBurn} kcal
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-xs text-zinc-600"
              onClick={() => setShowWorkoutForm((v) => !v)}
            >
              <Plus className="size-3.5" />
              手动记
            </Button>
          </div>

          {showWorkoutForm && (
            <form
              onSubmit={handleWorkoutSubmit}
              className="mb-3 space-y-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-2.5"
            >
              <Input
                placeholder="训练内容（如 慢跑5公里 / 卧推深蹲）"
                value={workoutName}
                onChange={(e) => setWorkoutName(e.target.value)}
                className="h-8 bg-white text-xs"
                required
              />
              <div className="flex gap-2">
                <Input
                  type="number"
                  min={1}
                  placeholder="时长(分钟)"
                  value={workoutDuration}
                  onChange={(e) => setWorkoutDuration(e.target.value)}
                  className="h-8 flex-1 bg-white text-xs tabular-nums"
                  required
                />
                <Input
                  type="number"
                  min={0}
                  placeholder="消耗(kcal)"
                  value={workoutBurn}
                  onChange={(e) => setWorkoutBurn(e.target.value)}
                  className="h-8 flex-1 bg-white text-xs tabular-nums"
                  required
                />
              </div>
              <div className="flex justify-end gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setShowWorkoutForm(false)}
                >
                  取消
                </Button>
                <Button type="submit" size="sm" className="h-7 text-xs">
                  添加
                </Button>
              </div>
            </form>
          )}

          {dayWorkouts.length === 0 ? (
            <p className="py-5 text-center text-xs text-zinc-400">
              还没记健身，直接说“晚上慢跑 35 分钟 5 公里”即可自动估算消耗。
            </p>
          ) : (
            <div className="space-y-1.5">
              {dayWorkouts.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-zinc-100 bg-zinc-50/60 px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-zinc-800">
                      {w.name}
                    </div>
                    <p className="mt-0.5 text-[10px] text-zinc-400 tabular-nums">
                      {w.durationMinutes} 分钟
                      {w.notes ? ` · ${w.notes}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                      -{w.caloriesBurned} kcal
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteWorkout(w.id)}
                      className="rounded p-1 text-zinc-400 hover:bg-red-50 hover:text-red-500"
                      aria-label="删除健身记录"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/** Lightweight responsive SVG weight trend chart */
function WeightLineChart({
  weights,
  targetWeightKg,
}: {
  weights: Array<{ date: string; weightKg: number }>;
  targetWeightKg: number;
}) {
  if (weights.length === 0) {
    return (
      <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50/50 text-xs text-zinc-400">
        记录 1 次以上体重后，这里将自动绘制体重变化曲线
      </div>
    );
  }

  const width = 420;
  const height = 120;
  const padX = 28;
  const padY = 18;

  const allValues = [...weights.map((w) => w.weightKg), targetWeightKg];
  const minVal = Math.floor(Math.min(...allValues) - 1);
  const maxVal = Math.ceil(Math.max(...allValues) + 1);
  const range = Math.max(1, maxVal - minVal);

  const getX = (i: number) => {
    if (weights.length === 1) return width / 2;
    return padX + (i / (weights.length - 1)) * (width - padX * 2);
  };
  const getY = (val: number) =>
    padY + ((maxVal - val) / range) * (height - padY * 2);

  const points = weights.map((w, i) => `${getX(i)},${getY(w.weightKg)}`).join(' ');
  const targetY = getY(targetWeightKg);

  return (
    <div className="overflow-hidden rounded-xl border border-zinc-100 bg-zinc-50/50 p-2">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-28 w-full"
        role="img"
        aria-label="体重变化趋势图"
      >
        {/* Target weight dashed reference line */}
        <line
          x1={padX}
          x2={width - padX}
          y1={targetY}
          y2={targetY}
          stroke="#0284c7"
          strokeWidth="1"
          strokeDasharray="4 4"
          opacity="0.5"
        />
        <text
          x={width - padX}
          y={Math.max(12, targetY - 4)}
          textAnchor="end"
          fontSize="9"
          fill="#0284c7"
        >
          目标 {targetWeightKg}kg
        </text>

        {/* Trend line */}
        {weights.length > 1 && (
          <polyline
            fill="none"
            stroke="#18181b"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={points}
          />
        )}

        {/* Dots & Labels */}
        {weights.map((w, i) => {
          const cx = getX(i);
          const cy = getY(w.weightKg);
          const isEdge = i === 0 || i === weights.length - 1;
          return (
            <g key={w.date}>
              <circle cx={cx} cy={cy} r="3.5" fill="#18181b" stroke="#ffffff" strokeWidth="1.5" />
              {(isEdge || weights.length <= 6) && (
                <text
                  x={cx}
                  y={cy - 7}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="600"
                  fill="#27272a"
                >
                  {w.weightKg}
                </text>
              )}
              {(isEdge || weights.length <= 5) && (
                <text
                  x={cx}
                  y={height - 3}
                  textAnchor="middle"
                  fontSize="8"
                  fill="#71717a"
                >
                  {w.date.slice(5)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
