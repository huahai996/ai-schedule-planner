export type TaskCategory = 'study' | 'creative' | 'exercise' | 'relax' | 'entertainment';

export type DiaryMood = 'great' | 'calm' | 'focused' | 'tired' | 'meh';

export interface ScheduleItem {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm */
  startTime: string;
  /** HH:mm */
  endTime: string;
  category: TaskCategory;
  isFixed: boolean;
  status: 'todo' | 'done';
  /** True when logged retroactively / outside the original plan */
  isUnplanned?: boolean;
  notes?: string;
}

export interface DailyDiary {
  /** YYYY-MM-DD */
  date: string;
  content: string;
  mood?: DiaryMood;
  updatedAt: string;
}

export interface UserPreferences {
  /** Default "08:00" */
  wakeTime: string;
  /** Default "23:30" */
  sleepTime: string;
  /** Default 15 */
  bufferMinutes: number;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  wakeTime: '08:00',
  sleepTime: '23:30',
  bufferMinutes: 15,
};

export type AIScheduleOperation =
  | {
      action: 'add';
      item: Omit<ScheduleItem, 'id' | 'status'> & {
        status?: 'todo' | 'done';
      };
    }
  | {
      action: 'update';
      id: string;
      changes: Partial<ScheduleItem>;
    }
  | {
      action: 'delete';
      id: string;
    };

export interface AIScheduleResponse {
  reply: string;
  operations: AIScheduleOperation[];
}

export interface ScheduleRequestPayload {
  userInput: string;
  currentTime: string;
  preferences: UserPreferences;
  existingSchedule: ScheduleItem[];
}
