# 配置模块化改良计划 · 实现说明

本页记录依赖 DSH 内部细节的实现，供升级时复查。
服务、路由和应用流程见[独立插件架构与实现](README.md#独立插件架构与实现)，
跳转体验见[产品设计](../DESIGN.md#让选择方式一目了然)。

## 设置页按需加载

每个页面都会加载所有插件的 `client.js`，而多数访问不打开配置。
因此 `client.js` 只登记设置页、它的图标和窗口上的定位标记，并跟随万物的启停。
页面、草稿与导览的状态和全部词条由 [panel-chunk.tsx](../src/client/panel-chunk.tsx) 汇总，构建为 `client.panel.js`，
启动后在后台下载，配置首次显示时才执行，之后一直保留到插件停用。

- [lazy-panel.tsx](../src/client/lazy-panel.tsx) 决定何时下载，并在文件到达前显示等待、失败与重试，原因写在文件开头。
- 设置页的名称先于页面出现，[nav-labels.ts](../src/client/nav-labels.ts) 因此重复了 `nav` 词条，
  由客户端测试保证两者一致。
- 两个文件都用到的模块只打包进 `client.js`，页面从那里读取它们的导出。
  拆分方法写在 [client-panel.mts](../scripts/client-panel.mts)。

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

设置旁的小按钮沿用同一个判断。
嵌在万物中且万物提供 `unfold` 时，按钮显示为列表图标，调用 `unfold(包名)` 在左侧列表中展开该插件。
其他情况，以及 `unfold` 未返回 `true` 或抛错时，用公开接口 `pluginNavigation.openBundle()` 打开插件详情。

## 双向定位

开关和轮换由万物负责，接口见 `dsh-atlas-universe` 仓库的 `docs/IMPLEMENTATION.md`。
只有嵌在万物中的那一份设置页参与，「设置」里的页面不受影响。

[locate.ts](../src/client/locate.ts) 列出一个包对应的条目：先是它自己的设置，再是异常提示，最后是包含它的预设。
定位时先切到「全部设置」并清空搜索，再展开所在的折叠组。
滚动只作用于右栏的滚动容器，因为 `scrollIntoView` 会连同左侧列表一起滚动。

开启后，每个条目上覆盖一个透明按钮，因此可以用键盘操作，读屏也会读出它的用途。
开关和勾选框等控件位于按钮之上，照常使用。

## Hack：打开「设置」并选中配置页

当前 DSH 没有供插件打开指定设置页的公开接口。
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

## Hack：两处之间的过渡

[glide.ts](../src/client/glide.ts) 用浏览器的 View Transitions 把两份设置页连成一个动作。
它先给离开的一份命名，执行跳转，再把同一个名字交给到达的一份，由浏览器补出位移和尺寸变化。
内容不缩放，旧布局先淡出，新布局再淡入。
设置窗口和遮罩单独淡入淡出，时长与曲线取自 DSH 原生弹窗。

依赖的内部细节：

- 设置窗口带有 `data-shortcut-modal="settings"`，配置页外有一层可滚动的元素。
  DSH 没有给这层元素命名，代码从配置页向外查找。
- 万物把配置页放在 `aside` 内的滚动容器里。
- `--dsw-*` 颜色定义在 `body` 上，过渡图层属于根元素，因此先读出颜色再写入样式。

过渡期间会在这些元素上临时设置 `view-transition-name`，并在 `head` 中加入一段样式，结束后全部移除。
跳转后新页面自带的入场动画会直接跳到终点，避免与过渡重复。

找不到上述元素，或跳转后 150 毫秒内没有出现另一份配置页时，只做整页淡入淡出。
浏览器不支持、用户要求减少动态效果，或上一次过渡尚未结束时，直接跳转。
过渡期间页面不响应点击，约三分之一秒。

## 小贴士预填新对话

「请助手写进 `AGENTS.md`」先关闭当前页面，
再调用 DSH 的工作区服务 `uiWorkspace.startSession(undefined, { prompt, whenDraftExists: 'append' })`。
第一个参数留空表示当前或最近使用的工作区。
DSH 会回到该工作区尚未发送的新对话，把文字接在已有草稿后面，不发送。

服务在渲染时用 `ctx.get('uiWorkspace')` 读取，不列为必需依赖。
服务或方法缺失时隐藏按钮，只显示小贴士文字。

## 升级 DSH 时复查

1. 先看新版本是否提供打开指定设置页的公开接口。
   有就改用它，并删除 `open-settings.ts` 和本节说明。
2. 否则在工作区根目录运行 `node tools/atlas-leaf-pilot/universe-links.mts`，在一次性 DSH Web 中核对往返跳转和双向定位。

脚本也会检查两个方向的过渡是否真的移动了配置页，以及结束后有无残留。

另外运行 `node tools/atlas-leaf-pilot/guide.mts`，核对小贴士仍然只预填文字、不发送，且保留未发出的草稿。

[客户端界面测试](../test/client.test.mts)覆盖三种场景、各种失效情形的回退，以及不播放过渡的条件。
