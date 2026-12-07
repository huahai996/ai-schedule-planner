import type {
  ActivityLevel,
  AIHealthResponse,
  HealthData,
  HealthProfile,
  MealType,
} from '@/types/health';
import { DEFAULT_HEALTH_DATA, DEFAULT_HEALTH_PROFILE } from '@/types/health';
import {
  generateId,
  loadFromStorage,
  parseDateYYYYMMDD,
  saveToStorage,
} from '@/lib/schedule-utils';

export const HEALTH_STORAGE_KEY = 'ai-planner:health:v1';

export const ACTIVITY_META: Record<
  ActivityLevel,
  { label: string; factor: number; desc: string }
> = {
  sedentary: { label: '久坐少动', factor: 1.2, desc: '日常学习/办公为主' },
  light: { label: '轻度活动', factor: 1.375, desc: '每周运动 1–3 次' },
  moderate: { label: '中度活动', factor: 1.55, desc: '每周运动 3–5 次' },
  active: { label: '高度活跃', factor: 1.725, desc: '几乎每天高强度运动' },
};

export const MEAL_META: Record<MealType, { label: string; color: string }> = {
  breakfast: { label: '早餐', color: 'bg-amber-100 text-amber-800' },
  lunch: { label: '午餐', color: 'bg-emerald-100 text-emerald-800' },
  dinner: { label: '晚餐', color: 'bg-sky-100 text-sky-800' },
  snack: { label: '加餐', color: 'bg-violet-100 text-violet-800' },
};

export function loadHealthData(): HealthData {
  const saved = loadFromStorage<Partial<HealthData>>(HEALTH_STORAGE_KEY, {});
  return {
    profile: {
      ...DEFAULT_HEALTH_PROFILE,
      ...(saved.profile ?? {}),
    },
    foods: Array.isArray(saved.foods) ? saved.foods : [],
    workouts: Array.isArray(saved.workouts) ? saved.workouts : [],
    weights: Array.isArray(saved.weights) ? saved.weights : [],
  };
}

export function saveHealthData(data: HealthData): void {
  saveToStorage(HEALTH_STORAGE_KEY, data);
}

/** Latest recorded weight, falling back to profile.initialWeightKg */
export function getLatestWeightKg(data: HealthData): number {
  if (data.weights.length === 0) return data.profile.initialWeightKg;
  const sorted = [...data.weights].sort((a, b) => a.date.localeCompare(b.date));
  return sorted[sorted.length - 1].weightKg;
}

/** Mifflin-St Jeor BMR formula (kcal/day) */
export function calculateBMR(profile: HealthProfile, weightKg: number): number {
  const base = 10 * weightKg + 6.25 * profile.heightCm - 5 * profile.age;
  return Math.round(profile.gender === 'male' ? base + 5 : base - 161);
}

/** Daily TDEE excluding explicit logged workouts (using sedentary/light base) */
export function calculateTDEE(profile: HealthProfile, weightKg: number): number {
  const bmr = calculateBMR(profile, weightKg);
  const factor = ACTIVITY_META[profile.activityLevel]?.factor ?? 1.375;
  return Math.round(bmr * factor);
}

/**
 * Calculates recommended daily calorie deficit based on target weight & target date.
 * 1 kg body fat ≈ 7700 kcal.
 */
export function calculateGoalPlan(
  profile: HealthProfile,
  currentWeightKg: number,
  todayStr: string
): {
  diffKg: number;
  daysLeft: number | null;
  recommendedDailyDeficit: number | null;
  isAggressive: boolean;
} {
  const diffKg = Number((currentWeightKg - profile.targetWeightKg).toFixed(1));
  if (!profile.targetDate || !todayStr) {
    return {
      diffKg,
      daysLeft: null,
      recommendedDailyDeficit: null,
      isAggressive: false,
    };
  }
  const today = parseDateYYYYMMDD(todayStr);
  const target = parseDateYYYYMMDD(profile.targetDate);
  const msPerDay = 24 * 60 * 60 * 1000;
  const daysLeft = Math.ceil((target.getTime() - today.getTime()) / msPerDay);

  if (daysLeft <= 0) {
    return {
      diffKg,
      daysLeft: 0,
      recommendedDailyDeficit: null,
      isAggressive: false,
    };
  }

  const recommendedDailyDeficit = Math.round((diffKg * 7700) / daysLeft);
  const isAggressive = Math.abs(recommendedDailyDeficit) > 850;
  return {
    diffKg,
    daysLeft,
    recommendedDailyDeficit,
    isAggressive,
  };
}

export function applyHealthOperations(
  existing: HealthData,
  response: AIHealthResponse
): HealthData {
  let foods = existing.foods.map((f) => ({ ...f }));
  let workouts = existing.workouts.map((w) => ({ ...w }));
  let weights = existing.weights.map((w) => ({ ...w }));
  let profile = { ...existing.profile };

  if (response.profileChanges) {
    profile = { ...profile, ...response.profileChanges };
  }

  for (const op of response.foodOps ?? []) {
    if (op.action === 'add') {
      foods.push({
        ...op.item,
        id: generateId(),
        calories: Math.max(0, Math.round(op.item.calories)),
      });
    } else if (op.action === 'delete') {
      foods = foods.filter((f) => f.id !== op.id);
    }
  }

  for (const op of response.workoutOps ?? []) {
    if (op.action === 'add') {
      workouts.push({
        ...op.item,
        id: generateId(),
        durationMinutes: Math.max(1, Math.round(op.item.durationMinutes)),
        caloriesBurned: Math.max(0, Math.round(op.item.caloriesBurned)),
      });
    } else if (op.action === 'delete') {
      workouts = workouts.filter((w) => w.id !== op.id);
    }
  }

  for (const op of response.weightOps ?? []) {
    if (op.action === 'set' && op.weightKg > 20 && op.weightKg < 300) {
      const idx = weights.findIndex((w) => w.date === op.date);
      const entry = {
        date: op.date,
        weightKg: Number(op.weightKg.toFixed(1)),
        notes: op.notes,
      };
      if (idx >= 0) {
        weights[idx] = entry;
      } else {
        weights.push(entry);
      }
    }
  }

  weights.sort((a, b) => a.date.localeCompare(b.date));

  return {
    profile,
    foods,
    workouts,
    weights,
  };
}

export { DEFAULT_HEALTH_DATA };
