import type { AIScheduleOperation } from '@/types/schedule';

export type Gender = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active';
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';

export interface HealthProfile {
  gender: Gender;
  age: number;
  heightCm: number;
  initialWeightKg: number;
  targetWeightKg: number;
  /** YYYY-MM-DD */
  targetDate: string;
  activityLevel: ActivityLevel;
}

export interface FoodEntry {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  mealType: MealType;
  name: string;
  calories: number;
  proteinG?: number;
  carbsG?: number;
  fatG?: number;
  notes?: string;
}

export interface WorkoutEntry {
  id: string;
  /** YYYY-MM-DD */
  date: string;
  name: string;
  durationMinutes: number;
  caloriesBurned: number;
  notes?: string;
}

export interface WeightEntry {
  /** YYYY-MM-DD (one record per day) */
  date: string;
  weightKg: number;
  notes?: string;
}

export interface HealthData {
  profile: HealthProfile;
  foods: FoodEntry[];
  workouts: WorkoutEntry[];
  weights: WeightEntry[];
}

export type FoodOperation =
  | { action: 'add'; item: Omit<FoodEntry, 'id'> }
  | { action: 'delete'; id: string };

export type WorkoutOperation =
  | { action: 'add'; item: Omit<WorkoutEntry, 'id'> }
  | { action: 'delete'; id: string };

export type WeightOperation = {
  action: 'set';
  date: string;
  weightKg: number;
  notes?: string;
};

export interface AIHealthResponse {
  reply: string;
  foodOps?: FoodOperation[];
  workoutOps?: WorkoutOperation[];
  weightOps?: WeightOperation[];
  profileChanges?: Partial<HealthProfile>;
  suggestedScheduleOps?: AIScheduleOperation[];
}

export interface HealthChatMessage {
  role: 'user' | 'assistant';
  content: string;
  suggestedScheduleOps?: AIScheduleOperation[];
}

export const DEFAULT_HEALTH_PROFILE: HealthProfile = {
  gender: 'male',
  age: 20,
  heightCm: 172,
  initialWeightKg: 65,
  targetWeightKg: 60,
  targetDate: '',
  activityLevel: 'light',
};

export const DEFAULT_HEALTH_DATA: HealthData = {
  profile: DEFAULT_HEALTH_PROFILE,
  foods: [],
  workouts: [],
  weights: [],
};
