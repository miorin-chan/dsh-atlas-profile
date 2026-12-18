# 项目文档

- [使用指南](../README.zh.md)介绍安装、组合场景与恢复上次设置。
- [产品设计](../DESIGN.md)记录工作空间的三个问题、场景如何叠加、变更范围与可观察成功标准。
- [项目约定](../AGENTS.local.md)记录开发、构建与检查规则。
- [第三方声明](../THIRD-PARTY-NOTICES.md)记录 DSH 设置接口与主题样式来源。

## 实现概览

- `src/host/index.ts` 只提供宿主入口，插件不另设配置服务。
- `src/lib/catalog.ts` 记录安装前可用的专题包、成员标识与默认行为。
  `src/lib/choices.ts` 将场景和逐项选择组合成草稿，计算与当前设置的差异和恢复上次设置所需的旧值。
- `src/lib/planner.ts` 依据实际安装的聚合包、独立插件和成员状态计算变更，检查冲突并执行更新。
  DSH 只允许修改已启用包中的成员，因此启用聚合包后要重新读取实际清单，再关闭未选择的默认项。
  已运行的包只写选中的成员行。
- `src/client/index.tsx` 在 `settings.section` 和 `settings.section.icon` 注册 `atlas-profile` 页签与图标，
  协调草稿、安装确认与执行反馈。
  `src/client/questions.tsx` 组织场景、问题和微调入口。
  `src/client/device.ts` 与原插件共享设备偏好，`src/client/preview.tsx` 展示布局示意。
- `src/client/messages.ts` 定义中英文界面文案和翻译键。
  `src/client/labels.ts` 汇集各语言资源，`src/client/styles.ts` 维护样式。

## 2026-12-18 验证记录

在 DSH `0.3.0-rc.4` 上运行 `npm test` 和 `npm run check`，32 项测试通过。
测试核对了八个专题包的实际清单。模拟的成员变动、只读、冲突和保存失败用例检查了中断后的状态与剩余草稿。

在工作区根目录执行 `node tools/dsh-web-drive/verify-atlas-profile.mts`，使用独立的临时 Web 配置。
浅色桌面（1440 × 960）和深色模拟触屏（390 × 844）都完成了两场景叠加、取消、应用、重开和恢复。
取消前后配置文件和设备偏好一致。切换全屏后可以恢复，隐藏普通列表的选择与通用设置双向同步。
两种尺寸都没有发现内容横向溢出或控制台错误。

桌面原先已启用外观 Atlas，调整右栏及恢复后，峰谷时钟和安静右键菜单都保持开启。
窄屏首次启用外观 Atlas，应用后及恢复后这两项都保持关闭。
页面测试使用本地依赖，未从 npm 下载安装包。
