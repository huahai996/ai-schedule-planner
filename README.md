# Tempo · AI 自然语言日程规划工具

极简、清爽的 AI 自然语言日程规划与个人时间手账 Web App（优先适配移动端与桌面端）。

## 核心功能

- **自然语言排期 & 顺延**：直接用大白话输入计划或变更需求，后台调用 DeepSeek (`deepseek-chat`) 自动排期、留出缓冲、严格避开固定日程。
- **计划外实际记录**：支持事后自然语言补录临时做过的事（自动标记为已完成并附带「计划外」标识）。
- **日视图 + 月视图总览**：00:00–24:00 垂直时间轴与整月日历总览一键切换。
- **5 大分类时间统计**：按 **学习 / 创作 / 锻炼 / 放松 / 娱乐**（明确区分户外恢复式放松与屏幕消费类娱乐）统计每日与每月时长占比。
- **每日随记**：支持记录当天心情与随手日记，自动保存至本地。
- **一键撤销**：AI 每次变更前自动压入历史栈，Toast 附带【撤销】按钮一键回退。
- **BYOK 隐私架构**：数据与 DeepSeek API Key 均存储在用户本地浏览器 `localStorage`，支持 JSON 导入导出备份；分享链接给朋友即可各自填入自己的 Key 独立使用。

## 本地运行

```bash
npm install
cp .env.local.example .env.local # 可选：填入服务端默认 DEEPSEEK_API_KEY
npm run dev
```

访问 `http://localhost:3000`。

## 部署到 Vercel

1. 将仓库导入 [Vercel](https://vercel.com)（或本地运行 `npx vercel --prod`）。
2. 如希望分享给朋友并让每个人使用**自己的 DeepSeek API Key**，部署时**不要**在 Vercel 环境变量中配置 `DEEPSEEK_API_KEY`，直接部署即可。
3. 手机浏览器打开生成的 `https://xxx.vercel.app` 链接，点击「添加到主屏幕」即可像原生 App 一样使用。
