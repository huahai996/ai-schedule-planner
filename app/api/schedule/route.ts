import { NextRequest, NextResponse } from 'next/server';
import OpenAI from 'openai';
import { z } from 'zod';
import { isValidTimeRange } from '@/lib/schedule-utils';
import type { AIScheduleOperation, AIScheduleResponse } from '@/types/schedule';

const TaskCategorySchema = z.enum([
  'study',
  'creative',
  'exercise',
  'relax',
  'entertainment',
]);

const DateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format');
const TimeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/, 'Invalid time format');

const ExistingScheduleItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  date: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  category: TaskCategorySchema,
  isFixed: z.boolean(),
  status: z.enum(['todo', 'done']),
  isUnplanned: z.boolean().optional(),
  notes: z.string().optional(),
});

const RequestBodySchema = z.object({
  userInput: z.string().trim().min(1, '请输入日程需求'),
  currentTime: z.string().min(1),
  preferences: z.object({
    wakeTime: TimeStringSchema.default('08:00'),
    sleepTime: TimeStringSchema.default('23:30'),
    bufferMinutes: z.number().int().min(0).max(120).default(15),
  }),
  existingSchedule: z.array(ExistingScheduleItemSchema).default([]),
});

const AddOperationSchema = z.object({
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

const UpdateOperationSchema = z.object({
  action: z.literal('update'),
  id: z.string().min(1),
  changes: z.object({
    title: z.string().min(1).optional(),
    date: DateStringSchema.optional(),
    startTime: TimeStringSchema.optional(),
    endTime: TimeStringSchema.optional(),
    category: TaskCategorySchema.optional(),
    isFixed: z.boolean().optional(),
    status: z.enum(['todo', 'done']).optional(),
    isUnplanned: z.boolean().optional(),
    notes: z.string().optional(),
  }),
});

const DeleteOperationSchema = z.object({
  action: z.literal('delete'),
  id: z.string().min(1),
});

const AIScheduleResponseSchema = z.object({
  reply: z.string().min(1),
  operations: z.array(
    z.discriminatedUnion('action', [
      AddOperationSchema,
      UpdateOperationSchema,
      DeleteOperationSchema,
    ])
  ),
});

function buildSystemPrompt(preferences: {
  wakeTime: string;
  sleepTime: string;
  bufferMinutes: number;
}): string {
  return `你是一个极简、高效、富有同理心的 AI 日程规划助手。你的职责是根据用户的自然语言输入、当前时间、作息偏好以及已有日程，精准生成日程变更操作（新增、修改、删除或顺延）。

你必须严格遵守以下排期规则：
1. 【严禁固定日程冲突】严禁与已有日程中 \`isFixed: true\` 的日程发生任何时间重叠。如果用户明确指定了固定时间（如会议、课程、预约），新增时将其 \`isFixed\` 设为 \`true\`；若是弹性任务（如看书、运动、写代码），设为 \`false\`。
2. 【留出缓冲时间】弹性任务之间、以及弹性任务与固定任务之间，尽量留出至少 ${preferences.bufferMinutes} 分钟（\`bufferMinutes\`）的缓冲时间，避免无缝紧贴导致疲劳。
3. 【尊重作息边界】除非用户明确要求熬夜或早起，否则严禁将任务排在 \`wakeTime\`（${preferences.wakeTime}）之前或 \`sleepTime\`（${preferences.sleepTime}）之后。
4. 【结合常识智能分配】对于用户未指定具体时间的任务，结合当前时间与生活常识合理安排：
   - 高脑力任务（study / creative）优先安排在精力充沛的上午或下午黄金时段；
   - 锻炼（exercise）尽量避开饭后立即进行，适合傍晚或清晨；
   - 默认避开常规午休/用餐时段（12:00-13:00、18:00-19:00），除非用户主动要求；
   - 当安排“今天”的未来任务时，不要安排在已经过去的当前时间之前。
5. 【支持计划外实际记录（事后补录）】如果用户在回顾已经发生或临时做的事情（例如“刚才刷了40分钟短视频”“上午10点临时帮同事改了个PPT”“下午出去散步拍了1小时照片”）：
   - 允许记录在已经过去的对应时间段；
   - 将 \`status\` 设为 \`"done"\`，并将 \`isUnplanned\` 设为 \`true\`（标识为计划外实际记录），\`isFixed\` 设为 \`false\`；
   - 如果该临时事项占用了原定计划，可顺手帮助用户将未开始的弹性任务合理顺延。
6. 【严格的时间格式与合法性】
   - \`date\` 必须为 \`YYYY-MM-DD\` 格式；
   - \`startTime\` 与 \`endTime\` 必须为 24 小时制 \`HH:mm\` 格式（如 \`"09:00"\`、\`"14:30"\`）；
   - 必须严格满足 \`endTime > startTime\`（不要跨午夜单条输出，如遇跨天可拆分为两条）。
7. 【分类枚举与精准区分】\`category\` 只能是以下 5 种之一：
   - \`"study"\`（学习：看书、上课、科研、写作业、会议、正事/专业提升）
   - \`"creative"\`（创作：写作、设计、剪辑、画画、编程创作、做个人项目）
   - \`"exercise"\`（锻炼：跑步、健身、打球、游泳、瑜伽、拉伸等体育运动）
   - \`"relax"\`（放松：出去摄影、散步、喝咖啡、逛公园、逛展、听音乐、冥想、小憩等户外或身心舒缓类放松）
   - \`"entertainment"\`（娱乐：刷短视频/B站/小红书、打游戏、看直播、追剧等高刺激屏幕消费类娱乐）
   请严格区分 \`"relax"\`（放松）与 \`"entertainment"\`（娱乐）！
8. 【修改与删除】修改或删除已有日程时，必须准确引用 \`existingSchedule\` 中对应的 \`id\`。如果用户需求模糊或无法排期，可以返回空数组 \`operations: []\` 并在 \`reply\` 中简洁说明原因。

你必须仅输出合法的 JSON 对象，不要包含 Markdown 代码块或任何额外解释文字。JSON 输出格式示例如下：
{
  "reply": "已为你安排明天下午 15:00-16:00 的项目讨论（固定），上午安排了 2 小时深度阅读，傍晚 40 分钟跑步锻炼，各任务间已预留缓冲时间。",
  "operations": [
    {
      "action": "add",
      "item": {
        "title": "项目讨论",
        "date": "2026-12-08",
        "startTime": "15:00",
        "endTime": "16:00",
        "category": "study",
        "isFixed": true,
        "notes": "提前 5 分钟准备材料"
      }
    },
    {
      "action": "update",
      "id": "existing-item-id-1",
      "changes": {
        "startTime": "16:15",
        "endTime": "17:15"
      }
    },
    {
      "action": "delete",
      "id": "existing-item-id-2"
    }
  ]
}`;
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json().catch(() => null);
    if (!rawBody) {
      return NextResponse.json({ error: '请求体必须为合法的 JSON 格式' }, { status: 400 });
    }

    const parsedBody = RequestBodySchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          error: '请求参数校验失败',
          details: parsedBody.error.flatten(),
        },
        { status: 400 }
      );
    }

    const { userInput, currentTime, preferences, existingSchedule } = parsedBody.data;

    const apiKey =
      request.headers.get('x-deepseek-key')?.trim() ||
      process.env.DEEPSEEK_API_KEY?.trim();

    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            '未检测到 DeepSeek API Key。请点击右上角「设置」临时填入 API Key，或在服务端配置 DEEPSEEK_API_KEY 环境变量。',
        },
        { status: 401 }
      );
    }

    const client = new OpenAI({
      apiKey,
      baseURL: 'https://api.deepseek.com',
    });

    const userMessage = JSON.stringify(
      {
        currentTime,
        preferences,
        existingSchedule,
        userInput,
      },
      null,
      2
    );

    const completion = await client.chat.completions.create({
      model: 'deepseek-chat',
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: buildSystemPrompt(preferences),
        },
        {
          role: 'user',
          content: userMessage,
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
        { error: 'AI 返回的内容不是合法的 JSON 格式，请重试。' },
        { status: 502 }
      );
    }

    const validated = AIScheduleResponseSchema.safeParse(rawJson);
    if (!validated.success) {
      return NextResponse.json(
        {
          error: 'AI 返回的日程结构不符合预期格式，请重试。',
          details: validated.error.flatten(),
        },
        { status: 502 }
      );
    }

    const existingMap = new Map(existingSchedule.map((item) => [item.id, item]));

    // Filter out abnormal operations where endTime <= startTime
    const filteredOperations: AIScheduleOperation[] = validated.data.operations.filter(
      (op) => {
        if (op.action === 'add') {
          return isValidTimeRange(op.item.startTime, op.item.endTime);
        }
        if (op.action === 'update') {
          const existing = existingMap.get(op.id);
          if (!existing) return false;
          const nextStart = op.changes.startTime ?? existing.startTime;
          const nextEnd = op.changes.endTime ?? existing.endTime;
          return isValidTimeRange(nextStart, nextEnd);
        }
        if (op.action === 'delete') {
          return existingMap.has(op.id);
        }
        return false;
      }
    );

    const responsePayload: AIScheduleResponse = {
      reply: validated.data.reply,
      operations: filteredOperations,
    };

    return NextResponse.json(responsePayload);
  } catch (err: unknown) {
    if (err instanceof OpenAI.APIError) {
      if (err.status === 401) {
        return NextResponse.json(
          { error: 'DeepSeek API Key 无效或已过期，请检查设置中的 Key。' },
          { status: 401 }
        );
      }
      if (err.status === 402) {
        return NextResponse.json(
          { error: 'DeepSeek 账户余额不足，请充值后重试。' },
          { status: 402 }
        );
      }
      if (err.status === 429) {
        return NextResponse.json(
          { error: 'DeepSeek API 请求频率过高，请稍后再试。' },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { error: `DeepSeek API 调用失败 (${err.status ?? 'unknown'}): ${err.message}` },
        { status: err.status || 502 }
      );
    }

    const message = err instanceof Error ? err.message : '服务器内部错误';
    return NextResponse.json({ error: `日程规划失败：${message}` }, { status: 500 });
  }
}
