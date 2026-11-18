# Android 系统滚动截屏

**目标：** Android 12 及以上通过系统截图工具捕获应用内部滚动区域，结束或取消后恢复位置。沿用现有页面，不增加应用内按钮。

**执行：** 按仓库约定 native 执行，不启用子代理，不编译 Android 应用。

**方案：** 在现有 LumosWebView 注册 ScrollCaptureCallback。随 Android 包提供独立 JavaScript 适配器，按可见性识别当前滚动容器，固定会话目标，执行分段滚动和恢复。原生层换算 CSS/设备像素，等待 WebView 提交新画面，将请求区域绘制到系统 Surface。无需修改每个 React 页面，也无需新增权限。

**备选：** 将所有页面改成文档滚动会影响吸顶和安全区布局；逐页声明容器需要持续维护。先采用统一可见性检测，支持 data-scroll-capture="exclude" 排除不适合捕获的区域。

- [x] 实现网页适配器：内部滚动、遮挡和弹窗识别、边界、恢复、会话隔离。
- [x] 接入原生回调：Android 版本保护、帧同步、分段裁剪、取消及销毁清理。
- [x] 用真实 Chromium 验证滚动和恢复；检查 Java 语法，运行 web 构建和 Capacitor 同步。
- [x] 检查本任务 diff；记录未执行的 Android 真机验证。
- [ ] Android 原生验证通过后提交本任务文件。当前没有运行 Android 编译或设备测试，按仓库“验证不可用时暂缓提交”的规定保留工作区改动。

**人工验收：** Android 12+ 在较长的时间轴、统计和设置页面从顶部/中部触发系统长截图；检查上下边界、无重复导航、保存和取消恢复。再验证弹窗、横屏及 Android 11 普通截图。系统入口及 OEM 行为需要真机确认。

**已通过：** `node scripts/test-system-scroll-capture.mjs`（9 组真实 Chromium 场景）、`npm run build`、`npx cap sync android`、Java 17 parser 语法检查。Java parser 仅解析源代码，不进行 Android 类型检查或编译。

**设备测试：** `android/app/src/androidTest/java/com/mistycrown/lumostime/LumosScrollCaptureTest.java` 通过真实 WebView 和 ImageReader 检查原生分段出图、上下边界、取消及恢复。此用例尚未运行。用户可在自己的 Android 构建环境中针对该测试类运行 connectedAndroidTest，再执行系统截图工具的人工验收。
