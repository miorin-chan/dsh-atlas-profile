# 配置模块化改良计划 · 实现说明

本页记录依赖 DSH 内部细节的实现，供升级时复查。
服务、路由和应用流程见[独立插件架构与实现](README.md#独立插件架构与实现)，
跳转体验见[产品设计](../DESIGN.md#让选择方式一目了然)。

## 标题旁的跳转链接

链接的目标由两个条件决定：万物是否可用，以及当前这份设置页显示在哪里。

| 场景 | 文案 | 去向 |
| --- | --- | --- |
| 万物可用，页面在「设置」或插件详情中 | 打开万物 | 关闭当前页面，调用万物的 `openHome()` |
| 万物可用，页面嵌在万物中 | 在设置中打开 | 打开「设置」并选中 `atlas-profile` |
| 没有万物，或它未提供 `openHome` | 打开插件管理 | 公开接口 `pluginNavigation.openList()` |

同一份设置页可以同时显示在多处，而 DSH 只向它传入 `close`。
万物嵌入设置页时传入自己的 `close`，配置再用 `atlasUniverse.embeds(close)` 询问这个函数是否来自万物。
判断集中在 [universe.ts](../src/client/universe.ts) 的 `universeLink`，不读取页面结构。

## Hack：打开「设置」并选中配置页

DSH 0.3.0-rc.4 没有供插件打开指定设置页的公开接口。
外壳只把 `openSettings(sectionId)` 交给 `settings.notice` 和 `settings.launcher` 的占用方，
这两个单占用插槽都已由账号插件使用。
顶替它们会影响账号菜单和通知，因此 [open-settings.ts](../src/client/open-settings.ts) 改为读取外壳登记的状态。

依赖的内部细节，均来自 `@deepseek-ai/dsh-client-ui-settings-general` 的客户端入口：

- 设置外壳登记在 `sidebar.settings`，登记项带有 `store`。
- `store.create()` 每次返回同一个共享实例。
- 实例的 `actions.openSection(id)` 选中分区并打开面板。

代码只读取登记项并调用这个动作，不改写 DSH 的登记、状态或页面结构。

登记项、`store` 或动作缺失，两次 `create()` 得到不同实例，或调用抛错时，都视为失效。
此时改用公开接口 `pluginNavigation.openBundle('@miorin/dsh-atlas-profile')` 打开配置的插件详情，
从那里仍能进入同一份设置。
若动作仍在但含义改变，代码无法察觉，需要靠下面的实测发现。

## 升级 DSH 时复查

1. 先看新版本是否提供打开指定设置页的公开接口。
   有就改用它，并删除 `open-settings.ts` 和本节说明。
2. 否则在工作区根目录运行 `node tools/atlas-leaf-pilot/universe-links.mts`，在一次性 DSH Web 中核对往返跳转。

[客户端界面测试](../test/client.test.mts)覆盖三种场景和各种失效情形的回退。
