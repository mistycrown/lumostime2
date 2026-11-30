# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

LumosTime 优先服务希望长期记录和复盘的个人用户。他们在工作、学习和日常生活中记录实际投入，定期回看时间花在哪里，并据此调整安排。

## Product Purpose

LumosTime 是个人时间管理与生活记录工具。用户从计时、打点或补录开始，逐步积累可回看的时间记录。一次记录成功后，用户能找回当时做了什么、花了多久，以及这段投入与哪些待办或领域有关。日、周、月回顾让用户结合实际投入与生活目标调整接下来的安排。

## Positioning

同一条实际时间记录可以来自活动或待办，并归入一个或多个领域。活动标签说明当时做了什么，待办关联具体任务，领域把跨活动和任务的投入放在一起看。目标可以结合这些记录、任务、日课和里程碑追踪进展，并查看各推进项的来源明细。

## Operating Context

- Android 与 Windows 并重。Web 用于预览和开发。三端共享 React 应用界面，Android 通过 Capacitor 提供 NFC 等设备入口，Windows 通过 Electron 提供桌面小组件等入口。平台字段 `web` 描述共享界面的实现方式。
- 高频操作发生在活动开始、结束或切换时。用户可以从活动标签或待办开始计时，也可通过快速打点、手动补录和 AI 补记完善记录。
- 用户通过脉络查看实际记录与计划，通过档案回看日、周、月回顾，通过索引查找标签、领域和目标。统计与筛选用于查看分布、趋势和明细。

## Capabilities and Constraints

- 产品采用本地优先。用户可自行配置 WebDAV 或 S3 同步，并通过 JSON 备份与恢复、Excel 导出时间记录、Markdown 导出至 Obsidian 等方式保管和迁移数据。
- 一级导航沿用「记录、待办、脉络、档案、索引」，目标从索引进入。沿用「活动标签」「待办」「领域」「目标」「日课」「回顾」等产品术语。
- 日期和时间采用纯数字输入。日期为八位 `YYYYMMDD`，时间为四位 `HHMM`，提供数字键盘和输入校验。统计日历用于查看数据。

## Brand Commitments

- 产品名为 LumosTime，界面和用户指南以简体中文为主。项目已有 [应用图标](public/icon.ico) 和用户可选的主题、字体及图标资源。

## Evidence on Hand

- [README](README.md) 与 [用户指南](docs/user-guide/) 记录产品定位和使用流程。
- [目标系统前端交接](docs/design/goal-frontend-demo-brief.md) 记录目标系统的产品决定，并附有[示例数据](docs/design/goal-frontend-demo-data.json)。示例由内置数据和标明的合成案例构成。
- [页面实现说明](src/views/README.md) 与 [Windows 桌面小组件说明](src/views/desktop/README.md) 记录现有跨端入口和行为。

## Product Principles

1. 让当下的记录尽快开始，也让事后的补录与修正顺手可达。
2. 保留实际投入与计划安排的区别，让回顾以真实记录为依据。
3. 让目标进度可以追溯到具体记录、任务、日课或里程碑。
4. 让个人记录可长期保留、备份和迁移，由用户选择是否跨设备同步。

## Accessibility & Inclusion

- 保留清晰可见的键盘焦点，为仅使用图标的操作提供可访问名称。
