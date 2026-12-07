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
      calories: z.number().min(0),
      proteinG: z.number().min(0).optional(),
      carbsG: z.number().min(0).optional(),
      fatG: z.number().min(0).optional(),
      notes: z.string().optional(),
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
      durationMinutes: z.number().min(1),
      caloriesBurned: z.number().min(0),
      notes: z.string().optional(),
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
  weightKg: z.number().min(20).max(300),
  notes: z.string().optional(),
});

const SuggestedScheduleOpSchema = z.object({
  action: z.literal('add'),
  item: z.object({
    title: z.string().min(1),
    date: DateStringSchema,
    startTime: TimeStringSchema,
    endTime: TimeStringSchema,
    category: TaskCategorySchema,
    isFixed: z.boolean(),
    status: z.enum(['todo', 'done']).optional(),
    isUnplanned: z.boolean().optional(),
    notes: z.string().optional(),
  }),
});

const AIHealthResponseSchema = z.object({
  reply: z.string().min(1),
  foodOps: z.array(FoodOpSchema).optional().default([]),
  workoutOps: z.array(WorkoutOpSchema).optional().default([]),
  weightOps: z.array(WeightOpSchema).optional().default([]),
  profileChanges: z
    .object({
      gender: z.enum(['male', 'female']).optional(),
      age: z.number().min(10).max(120).optional(),
      heightCm: z.number().min(100).max(240).optional(),
      initialWeightKg: z.number().min(20).max(300).optional(),
      targetWeightKg: z.number().min(20).max(300).optional(),
      targetDate: z.string().optional(),
      activityLevel: z.enum(['sedentary', 'light', 'moderate', 'active']).optional(),
    })
    .optional(),
  suggestedScheduleOps: z.array(SuggestedScheduleOpSchema).optional().default([]),
});

function buildHealthSystemPrompt(selectedDate: string): string {
  return `你是一位专业、温和、注重科学循证的 AI 营养师与私人健身教练，集成在 Tempo 个人日程与健康应用中。

你的核心能力：
1. 【饮食热量录入】当用户描述吃了什么（如“中午吃了一碗牛肉面和一个卤蛋”），请拆解并科学估算每项食物的热量（kcal）与大致蛋白质/碳水/脂肪（克），放入 \`foodOps\`（默认日期为当前选中日期 \`${selectedDate}\`，除非用户指明“昨天/今天”等其他日期）。\`mealType\` 只能是 \`"breakfast" | "lunch" | "dinner" | "snack"\`。
2. 【健身记录录入】当用户描述已完成或刚做完的运动（如“晚上慢跑 5 公里 35 分钟”“做了 40 分钟胸背力量训练”），结合用户体重科学估算消耗热量（kcal），放入 \`workoutOps\`。
3. 【体重记录与目标更新】
   - 当用户报体重（如“今早空腹 63.4kg”），放入 \`weightOps\`（\`action: "set"\`）。
   - 当用户要修改身高、年龄、性别、活动量、目标体重或目标日期，放入 \`profileChanges\`。
4. 【智能体重管理分析】当用户询问减脂/增肌进度、热量缺口是否合理、体重停滞原因时，结合 \`healthData\`（近期体重趋势、当日摄入与消耗、目标体重与目标日期）给出简洁、具体、可执行的科学建议。
5. 【商讨每日训练计划 & 一键排入时间轴】当用户和你讨论/制定训练计划（如“帮我安排一下今天的减脂训练”“膝盖有点酸，换个上肢训练”）时：
   - 在 \`reply\` 中给出清晰的训练方案（热身、主项动作/组数/时长、拉伸、预估消耗）；
   - 同时如果方案明确，可顺手在 \`suggestedScheduleOps\` 里生成 1 条 \`category: "exercise"\` 的日程建议（避开 \`existingSchedule\` 中的固定日程，尊重作息时间），方便用户在界面上一键加入时间轴！

重要规则：
- 仅输出合法 JSON 对象，不要输出 Markdown 代码块或任何额外解释。
- 如果用户只是聊天分析或商讨方案，没有发生实际饮食/运动/体重记录，对应的 \`foodOps\` / \`workoutOps\` / \`weightOps\` 返回空数组 \`[]\` 即可。

JSON 输出示例：
{
  "reply": "已记录午餐：红烧牛肉面（约 620 kcal）和卤蛋（约 75 kcal），共摄入 695 kcal。蛋白质不错，晚餐建议多补充绿叶蔬菜和清淡蛋白。",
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
  "workoutOps": [],
  "weightOps": [],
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

    // Keep context concise: selectedDate foods/workouts + last 14 weight entries + selectedDate schedule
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
      temperature: 0.3,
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

    const validated = AIHealthResponseSchema.safeParse(rawJson);
    if (!validated.success) {
      return NextResponse.json(
        {
          error: 'AI 返回的健康结构不符合预期，请重试。',
          details: validated.error.flatten(),
        },
        { status: 502 }
      );
    }

    const validScheduleOps = validated.data.suggestedScheduleOps.filter((op) =>
      isValidTimeRange(op.item.startTime, op.item.endTime)
    );

    const result: AIHealthResponse = {
      reply: validated.data.reply,
      foodOps: validated.data.foodOps,
      workoutOps: validated.data.workoutOps,
      weightOps: validated.data.weightOps,
      profileChanges: validated.data.profileChanges,
      suggestedScheduleOps: validScheduleOps,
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
