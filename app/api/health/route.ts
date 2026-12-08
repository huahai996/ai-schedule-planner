import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import { z } from 'zod';
import { isValidTimeRange } from '@/lib/schedule-utils';
import type { AIHealthResponse } from '@/types/health';

const DateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const TimeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/);

const MealTypeSchema = z.enum(['breakfast', 'lunch', 'dinner', 'snack']);
const TaskCategorySchema = z.enum([
  'study',
  'creative',
  'exercise',
  'relax',
  'entertainment',
]);

const optionalPositiveNum = z
  .union([z.coerce.number().min(0), z.null(), z.undefined()])
  .transform((v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined));

const optionalStr = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined));

const RequestSchema = z.object({
  userInput: z.string().trim().min(1),
  currentTime: z.string().min(1),
  selectedDate: DateStringSchema,
  healthData: z.object({
    profile: z.object({
      gender: z.enum(['male', 'female']),
      age: z.number(),
      heightCm: z.number(),
      initialWeightKg: z.number(),
      targetWeightKg: z.number(),
      targetDate: z.string(),
      activityLevel: z.enum(['sedentary', 'light', 'moderate', 'active']),
    }),
    foods: z.array(z.any()).default([]),
    workouts: z.array(z.any()).default([]),
    weights: z.array(z.any()).default([]),
  }),
  preferences: z.object({
    wakeTime: z.string(),
    sleepTime: z.string(),
    bufferMinutes: z.number(),
  }),
  existingSchedule: z.array(z.any()).default([]),
  chatHistory: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
      })
    )
    .default([]),
});

const FoodOpSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('add'),
    item: z.object({
      date: DateStringSchema,
      mealType: MealTypeSchema,
      name: z.string().min(1),
      calories: z.coerce.number().min(0),
      proteinG: optionalPositiveNum,
      carbsG: optionalPositiveNum,
      fatG: optionalPositiveNum,
      notes: optionalStr,
    }),
  }),
  z.object({
    action: z.literal('delete'),
    id: z.string().min(1),
  }),
]);

const WorkoutOpSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('add'),
    item: z.object({
      date: DateStringSchema,
      name: z.string().min(1),
      durationMinutes: z.coerce.number().min(1),
      caloriesBurned: z.coerce.number().min(0),
      notes: optionalStr,
    }),
  }),
  z.object({
    action: z.literal('delete'),
    id: z.string().min(1),
  }),
]);

const WeightOpSchema = z.object({
  action: z.literal('set'),
  date: DateStringSchema,
  weightKg: z.coerce.number().min(20).max(300),
  notes: optionalStr,
});

const SuggestedScheduleOpSchema = z.object({
  action: z.literal('add'),
  item: z.object({
    title: z.string().min(1),
    date: DateStringSchema,
    startTime: TimeStringSchema,
    endTime: TimeStringSchema,
    category: TaskCategorySchema,
    isFixed: z.boolean().default(false),
    status: z.enum(['todo', 'done']).optional(),
    isUnplanned: z.boolean().optional(),
    notes: optionalStr,
  }),
});

const ProfileChangesSchema = z
  .object({
    gender: z.enum(['male', 'female']).nullish().transform((v) => v ?? undefined),
    age: z.coerce.number().min(10).max(120).nullish().transform((v) => v ?? undefined),
    heightCm: z.coerce
      .number()
      .min(100)
      .max(240)
      .nullish()
      .transform((v) => v ?? undefined),
    initialWeightKg: z.coerce
      .number()
      .min(20)
      .max(300)
      .nullish()
      .transform((v) => v ?? undefined),
    targetWeightKg: z.coerce
      .number()
      .min(20)
      .max(300)
      .nullish()
      .transform((v) => v ?? undefined),
    targetDate: z.string().nullish().transform((v) => v ?? undefined),
    activityLevel: z
      .enum(['sedentary', 'light', 'moderate', 'active'])
      .nullish()
      .transform((v) => v ?? undefined),
  })
  .nullish()
  .transform((v) => v ?? undefined);

const AIHealthResponseSchema = z.object({
  reply: z.string().min(1),
  foodOps: z.array(FoodOpSchema).nullish().transform((v) => v ?? []),
  workoutOps: z.array(WorkoutOpSchema).nullish().transform((v) => v ?? []),
  weightOps: z.array(WeightOpSchema).nullish().transform((v) => v ?? []),
  profileChanges: ProfileChangesSchema,
  suggestedScheduleOps: z
    .array(z.any())
    .nullish()
    .transform((arr) => {
      if (!Array.isArray(arr)) return [];
      const valid = [];
      for (const entry of arr) {
        const parsed = SuggestedScheduleOpSchema.safeParse(entry);
        if (
          parsed.success &&
          isValidTimeRange(parsed.data.item.startTime, parsed.data.item.endTime)
        ) {
          valid.push(parsed.data);
        }
      }
      return valid;
    }),
});

/**
 * Normalizes minor LLM field-name variations (e.g. duration -> durationMinutes,
 * calories -> caloriesBurned, missing date -> selectedDate) before Zod validation.
 */
function normalizeRawHealthJson(raw: unknown, selectedDate: string): unknown {
  if (!raw || typeof raw !== 'object') return raw;
  const obj = { ...(raw as Record<string, unknown>) };

  if (Array.isArray(obj.foodOps)) {
    obj.foodOps = obj.foodOps.map((op) => {
      if (!op || typeof op !== 'object') return op;
      const o = { ...(op as Record<string, unknown>) };
      if (o.action === 'delete') return o;
      const itemSrc =
        o.item && typeof o.item === 'object'
          ? { ...(o.item as Record<string, unknown>) }
          : { ...o };
      const mealRaw = String(itemSrc.mealType ?? 'snack').toLowerCase();
      const mealType = ['breakfast', 'lunch', 'dinner', 'snack'].includes(mealRaw)
        ? mealRaw
        : 'snack';
      return {
        action: 'add',
        item: {
          date:
            typeof itemSrc.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(itemSrc.date)
              ? itemSrc.date
              : selectedDate,
          mealType,
          name: itemSrc.name ?? itemSrc.title ?? '食物',
          calories: itemSrc.calories ?? itemSrc.kcal ?? 0,
          proteinG: itemSrc.proteinG ?? itemSrc.protein,
          carbsG: itemSrc.carbsG ?? itemSrc.carbs,
          fatG: itemSrc.fatG ?? itemSrc.fat,
          notes: itemSrc.notes,
        },
      };
    });
  }

  if (Array.isArray(obj.workoutOps)) {
    obj.workoutOps = obj.workoutOps.map((op) => {
      if (!op || typeof op !== 'object') return op;
      const o = { ...(op as Record<string, unknown>) };
      if (o.action === 'delete') return o;
      const itemSrc =
        o.item && typeof o.item === 'object'
          ? { ...(o.item as Record<string, unknown>) }
          : { ...o };
      const rawDur =
        itemSrc.durationMinutes ?? itemSrc.duration ?? itemSrc.minutes ?? 30;
      const durationMinutes = Math.max(1, Number(rawDur) || 30);
      const rawBurn =
        itemSrc.caloriesBurned ?? itemSrc.calories ?? itemSrc.burned ?? itemSrc.kcal ?? 0;
      return {
        action: 'add',
        item: {
          date:
            typeof itemSrc.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(itemSrc.date)
              ? itemSrc.date
              : selectedDate,
          name: itemSrc.name ?? itemSrc.title ?? itemSrc.type ?? '锻炼',
          durationMinutes,
          caloriesBurned: Math.max(0, Number(rawBurn) || 0),
          notes: itemSrc.notes,
        },
      };
    });
  }

  if (Array.isArray(obj.weightOps)) {
    obj.weightOps = obj.weightOps.map((op) => {
      if (!op || typeof op !== 'object') return op;
      const o = { ...(op as Record<string, unknown>) };
      const src =
        o.item && typeof o.item === 'object'
          ? { ...(o.item as Record<string, unknown>) }
          : o;
      return {
        action: 'set',
        date:
          typeof src.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(src.date)
            ? src.date
            : selectedDate,
        weightKg: src.weightKg ?? src.weight,
        notes: src.notes,
      };
    });
  }

  return obj;
}

function buildHealthSystemPrompt(selectedDate: string): string {
  return `你是一位专业、温和、注重科学循证的 AI 营养师与私人健身教练，集成在 Tempo 个人日程与健康应用中。

你的核心能力与严格字段规范：
1. 【饮食热量录入 -> \`foodOps\`】
   - 每条新增格式：\`{ "action": "add", "item": { "date": "YYYY-MM-DD", "mealType": "breakfast|lunch|dinner|snack", "name": "食物名", "calories": 数字, "proteinG": 数字, "carbsG": 数字, "fatG": 数字, "notes": "可选" } }\`
   - 删除格式：\`{ "action": "delete", "id": "已有记录id" }\`
   - 默认 \`date\` 为 \`${selectedDate}\`（除非用户指明其他日期）。
2. 【健身记录录入 -> \`workoutOps\`】
   - 当用户描述已完成或刚做完的运动（如“晚上慢跑 5 公里 35 分钟”“做了 40 分钟卧推和引体向上”“跳绳 1000 个”），结合用户体重科学估算消耗热量（kcal）；若用户未说时长，请根据常识合理估算一个正整数分钟数（至少 1）。
   - 每条新增必须严格使用以下字段名：
     \`{ "action": "add", "item": { "date": "YYYY-MM-DD", "name": "训练名称", "durationMinutes": 正整数分钟数, "caloriesBurned": 消耗千卡数, "notes": "可选细节如组数/配速" } }\`
   - 删除格式：\`{ "action": "delete", "id": "已有记录id" }\`
3. 【体重记录与目标更新 -> \`weightOps\` / \`profileChanges\`】
   - 体重记录格式：\`{ "action": "set", "date": "YYYY-MM-DD", "weightKg": 体重公斤数, "notes": "可选" }\`
   - 档案/目标修改放入 \`profileChanges\`（如 \`{ "targetWeightKg": 58, "targetDate": "2027-03-01" }\`）。
4. 【智能体重管理分析】结合 \`healthData\`（近期体重趋势、当日摄入与消耗、目标体重与目标日期）给出简洁、具体、可执行的科学建议。
5. 【商讨每日训练计划 & 一键排入时间轴 -> \`suggestedScheduleOps\`】
   - 商讨训练计划时，在 \`reply\` 中给出清晰训练方案；若时间合适，可在 \`suggestedScheduleOps\` 里附上 1 条日程建议：
     \`{ "action": "add", "item": { "title": "训练标题", "date": "${selectedDate}", "startTime": "HH:mm", "endTime": "HH:mm", "category": "exercise", "isFixed": false, "notes": "训练要点" } }\`

重要规则：
- 仅输出合法 JSON 对象，不要包含 Markdown 代码块或任何额外文字。
- 没有涉及的操作数组返回 \`[]\`，不要省略字段。

完整 JSON 输出示例：
{
  "reply": "已为你记录今晚 35 分钟慢跑（约消耗 320 kcal）和 20 分钟核心力量训练（约消耗 110 kcal），今天运动共消耗 430 kcal，记得做好拉伸和补水！",
  "foodOps": [
    {
      "action": "add",
      "item": {
        "date": "${selectedDate}",
        "mealType": "lunch",
        "name": "红烧牛肉面（1碗）",
        "calories": 620,
        "proteinG": 26,
        "carbsG": 82,
        "fatG": 20
      }
    }
  ],
  "workoutOps": [
    {
      "action": "add",
      "item": {
        "date": "${selectedDate}",
        "name": "慢跑 5 公里",
        "durationMinutes": 35,
        "caloriesBurned": 320,
        "notes": "有氧燃脂"
      }
    }
  ],
  "weightOps": [
    {
      "action": "set",
      "date": "${selectedDate}",
      "weightKg": 63.5
    }
  ],
  "suggestedScheduleOps": []
}`;
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json().catch(() => null);
    if (!rawBody) {
      return NextResponse.json({ error: '请求体必须为合法的 JSON 格式' }, { status: 400 });
    }

    const parsed = RequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: '健康请求参数校验失败', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const {
      userInput,
      currentTime,
      selectedDate,
      healthData,
      preferences,
      existingSchedule,
      chatHistory,
    } = parsed.data;

    const apiKey =
      request.headers.get('x-deepseek-key')?.trim() ||
      process.env.DEEPSEEK_API_KEY?.trim();

    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            '未检测到 DeepSeek API Key。请点击右上角「设置」填入你的 DeepSeek API Key。',
        },
        { status: 401 }
      );
    }

    const client = new OpenAI({
      apiKey,
      baseURL: 'https://api.deepseek.com',
    });

    const dayFoods = healthData.foods.filter((f) => f.date === selectedDate);
    const dayWorkouts = healthData.workouts.filter((w) => w.date === selectedDate);
    const recentWeights = [...healthData.weights]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14);
    const daySchedule = existingSchedule.filter((s) => s.date === selectedDate);

    const contextPayload = JSON.stringify(
      {
        currentTime,
        selectedDate,
        profile: healthData.profile,
        dayFoods,
        dayWorkouts,
        recentWeights,
        preferences,
        daySchedule,
      },
      null,
      2
    );

    const historyMessages = chatHistory.slice(-6).map((m) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

    const completion = await client.chat.completions.create({
      model: 'deepseek-chat',
      temperature: 0.25,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: buildHealthSystemPrompt(selectedDate) },
        ...historyMessages,
        {
          role: 'user',
          content: `当前健康上下文：\n${contextPayload}\n\n用户输入：${userInput}`,
        },
      ],
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      return NextResponse.json(
        { error: 'DeepSeek 未返回有效内容，请稍后重试。' },
        { status: 502 }
      );
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(content);
    } catch {
      return NextResponse.json(
        { error: 'AI 返回的健康数据不是合法 JSON，请重试。' },
        { status: 502 }
      );
    }

    const normalizedJson = normalizeRawHealthJson(rawJson, selectedDate);
    const validated = AIHealthResponseSchema.safeParse(normalizedJson);
    if (!validated.success) {
      return NextResponse.json(
        {
          error: 'AI 返回的健康结构不符合预期，请重试。',
          details: validated.error.flatten(),
        },
        { status: 502 }
      );
    }

    const result: AIHealthResponse = {
      reply: validated.data.reply,
      foodOps: validated.data.foodOps,
      workoutOps: validated.data.workoutOps,
      weightOps: validated.data.weightOps,
      profileChanges: validated.data.profileChanges,
      suggestedScheduleOps: validated.data.suggestedScheduleOps,
    };

    return NextResponse.json(result);
  } catch (err: unknown) {
    if (err instanceof OpenAI.APIError) {
      if (err.status === 401) {
        return NextResponse.json(
          { error: 'DeepSeek API Key 无效或已过期，请检查设置。' },
          { status: 401 }
        );
      }
      if (err.status === 402) {
        return NextResponse.json(
          { error: 'DeepSeek 账户余额不足，请充值后重试。' },
          { status: 402 }
        );
      }
      return NextResponse.json(
        { error: `DeepSeek 调用失败 (${err.status ?? 'unknown'}): ${err.message}` },
        { status: err.status || 502 }
      );
    }
    const msg = err instanceof Error ? err.message : '服务器内部错误';
    return NextResponse.json({ error: `健康分析失败：${msg}` }, { status: 500 });
  }
}
