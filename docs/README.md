# 项目文档

- [产品设计](../DESIGN.md)记录目标体验、方案边界与可观察成功标准。
- [项目约定](../AGENTS.local.md)记录开发、构建与检查规则。
- [第三方声明](../THIRD-PARTY-NOTICES.md)记录复用的 DSH 原生组件与主题样式规范来源。

## 实现概览

- `src/host/index.ts`：空宿主入口，无自定义路由与额外运行时依赖。
- `src/lib/catalog.ts`：7 个官方 Atlas 主题与 32 项成员清单、4 套预设方案计算及高层控件分组定义。
- `src/lib/planner.ts`：只读状态投影（兼容聚合包与独立单包）、最小变更计划、
  冲突校验与通过 `pluginManager` / `configForms` 的串行执行器。
- `src/client/index.tsx`：在 `settings.section`（`id: 'atlas-profile'`,
  `order: 5`）和 `settings.section.icon` 注册原生设置页签与图标。
