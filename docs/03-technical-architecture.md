# Three.js 跨端与 Android 平板深度适配技术架构方案

> **核心技术栈**：`Three.js`（WebGL2 3D 积木世界）+ `TypeScript` + `React 19`（2D 轻量 HUD / 家长角）+ `Vite` + `Capacitor`（Android 平板纯离线 APK 打包）
> **运行形态**：**一套代码多端运行** —— 首选输出 **Android 平板纯离线单机 APK**（无需 `INTERNET` 权限、无广告无账号），同时原生适配 **iPad/iOS、桌面浏览器（macOS/Windows）及不同比例安卓平板**。
> **环境契合度**：完全复用本机已有的 `Node.js / npm` + `Android SDK`（含 `adb` 与 API 29~37），零额外引擎安装即可编译装机。

---

## 1. 总体分层与跨平台架构设计

核心原则：**3D 游戏引擎、教学内容逻辑与平台宿主彻底解耦**。上层业务只调用统一的 `PlatformBridge` 接口，底层分别提供 `CapacitorAndroidAdapter`（安卓平板原生增强）和 `WebBrowserAdapter`（桌面/iPad 浏览器调试与游玩）。

```mermaid
flowchart TB
    subgraph View["双层渲染视图（3D 世界 + 2D HUD）"]
        ThreeCanvas["Three.js WebGL2 3D 场景层（积木大本营 / 9座3D主题岛 / 方块伙伴 / 3D拼词积木）"]
        ReactHUD["React + CSS 响应式 HUD 层（今日卡片 / 语音充能条 / 绘本字幕 / 家长角）"]
    end

    subgraph Core["纯 TypeScript 核心引擎（100% 跨端复用）"]
        SceneMgr["场景与显存生命周期管理器（按岛懒加载 + strict dispose）"]
        BrickFactory["程序化 3D 像素体素工厂（BoxGeometry + 16x16 NearestFilter 像素纹理 + 高清字贴图）"]
        Physics["3D 拖拽磁吸与切词交互控制器（Raycaster + Hitbox 放大 + 弹簧缓动）"]
        Domain["教学调度域（每日轻推荐 / Chill SRS 间隔重复 / 护眼晚安状态机）"]
    end

    subgraph Bridge["PlatformBridge 平台抽象层（抹平端差异）"]
        AudioAPI["统一离线音频接口（Web Audio 零延迟 + 语速变速 + BGM 闪避）"]
        MicAPI["零挫败录音充能接口（RMS 音量波形 + 本地内存回放 + 权限降级）"]
        StorageAPI["离线持久化接口（IndexedDB / Dexie + Android 防清理保护）"]
        DeviceAPI["设备能力接口（横屏锁定 / 沉浸全屏 / 震动触觉 / 返回键拦截 / 息屏监听）"]
    end

    subgraph Host["宿主运行平台"]
        Android["Android 平板离线 APK（Capacitor + System WebView）"]
        Web["iPad / 桌面浏览器 / PWA"]
    end

    View --> Core
    Core --> Bridge
    Bridge --> Android
    Bridge --> Web
```

### 推荐项目目录结构
```text
LearnEnglishChill/
├── public/
│   ├── curriculum/               # JSON 驱动课程定义（零改代码可扩展 Power Up 2）
│   │   ├── phonics_stages.json   # 自然拼读 Stage 0~4
│   │   ├── sight_words.json      # 60个高频视觉词
│   │   ├── daily_phrases.json    # 60句7~8岁生活日常口语（大本营气泡 + 主题岛穿插）
│   │   └── islands/              # unit_0_hello.json ... unit_9_holidays.json
│   ├── audio/
│   │   ├── phonemes_uk/          # 44个纯净英式单音素 (.m4a)
│   │   ├── words_uk/             # 单词与音节英音
│   │   ├── sentences_uk/         # 短句、生活日常口语与短故事英音
│   │   └── sfx/                  # 乐高咔哒、切积木、泡泡充能、欢呼音效
│   └── models/                   # 轻量压缩 3D 体素道具 (.glb, Meshopt/Draco)
├── src/
│   ├── core/
│   │   ├── three/                # Renderer、自适应相机、灯光、性能分级引擎
│   │   ├── bricks/               # 程序化 3D 乐高积木生成器、字贴图缓存池
│   │   ├── buddy/                # 方块伙伴 3D 骨骼层级、换装挂点与动作状态机
│   │   ├── interaction/          # Pointer Events 统一拖拽、3D 碰撞放大、切词手势
│   │   └── scenes/               # 大本营、海图、5大积木小游戏 3D 场景控制器
│   ├── domain/                   # 每日推荐、Chill SRS、护眼计时器、Zustand 状态库
│   ├── platform/                 # PlatformBridge + Capacitor Android / Web 双实现
│   ├── storage/                  # Dexie.js (IndexedDB) 本地数据表与迁移
│   └── ui/                       # React 响应式 HUD、绘本覆盖层、本地家长角
├── android/                      # Capacitor 生成的 Android 原生宿主工程（横屏/全屏/离线资源）
├── scripts/                      # 离线英音批量生成与素材压缩自动化脚本
└── capacitor.config.ts           # Capacitor 离线打包配置
```

---

## 2. 全方位平台适配设计（Android 平板为核心，多端兼容）

### 2.1 屏幕比例、分辨率与安全区适配
市面上主流 Android 平板与跨端屏幕比例差异很大（如小米平板/三星 Tab `16:10`、传统平板 `16:9`、iPad `4:3`、华为 MatePad `3:2` 以及折叠屏内屏）。

1. **Three.js 响应式安全视口相机（Aspect-Aware Framing）**：
   - 传统透视相机只锁定垂直 FOV，在 `4:3` 窄宽比屏幕下会**把左右两侧的积木槽裁出画面**！
   - 解决方案：定义一块「核心教学安全框（Safe World Bounds，如宽 `14u × 高 8u`）」。每次 `ResizeObserver` 触发窗口尺寸变化时，动态比较当前宽高比 `aspect` 与基准比例 `16/10`：
     - 当 `aspect < 1.6`（如 `4:3` / `3:2`）：按水平包络公式自动反算增大垂直 `fov`（或平滑拉远相机距离 `distance`），保证所有 3D 积木槽和伙伴 100% 留在安全区内；
     - 当 `aspect > 1.8`（超宽屏）：保持垂直取景不变，左右多出的区域自然展示平静积木海面。
2. **横屏锁定与跨端旋转兜底**：
   - **Android APK（Capacitor 原生层）**：在 `AndroidManifest.xml` 锁定 `android:screenOrientation="sensorLandscape"`（支持左右横屏自由翻转，配合平板支架怎么放都正），同时启用沉浸式全屏（隐藏状态栏与虚拟导航栏，防孩子误触返回桌面）。
   - **Web / iPad 浏览器端**：监听方向变化，若处于竖屏则优雅弹出「请把平板横过来玩哦」方块动画提示，横过来立刻无缝恢复。
3. **2D HUD 弹性排版与安全区**：
   - 全面接入 `env(safe-area-inset-*)` 避开挖孔摄像头与圆角屏幕；
   - 字号、按钮尺寸使用 `clamp()` 随视口平滑缩放，并严格保证平板触摸热区 `≥ 64px × 64px`（物理尺寸约 11mm+），按钮间距 `≥ 14px`。

### 2.2 中低端 Android 平板 GPU 性能分级与热控（Quality Tier Auto-Scaling）
儿童学习平板经常不是旗舰芯片（常见骁龙 6/7 系、天玑中端、麒麟中端、Mali-G52/G57/Adreno 610 等 GPU），必须确保**不卡顿、不发烫、省电**：

| 性能档位 | 触发判定条件 | `pixelRatio` 封顶 | 阴影策略 | 抗锯齿与后处理 | 目标帧率 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **HIGH（高配）** | 旗舰 GPU / 桌面端 / iPad | `Math.min(dpr, 2.0)` | 柔和实时阴影 `PCFSoftShadowMap (1024px)` | `antialias: true`，开启轻度粒子 | 60 fps |
| **MEDIUM（中配默认）** | 主流安卓平板（Adreno 6xx/Mali-G57+） | `Math.min(dpr, 1.5)` | 仅伙伴投射简单阴影 `BasicShadowMap (512px)`，道具用圆盘投影（Blob Shadow） | `antialias: true`，关闭昂贵后期通道 | 60 fps |
| **LOW（节能/入门平板）** | 入门平板或连续 3 秒平均帧率 < 38fps 自动降档 | `1.0` | 全部切换零开销贴图圆盘投影（Blob Shadow） | `antialias: false`，减少海面波纹顶点 | 45~60 fps |

**三项核心 Three.js 移动端优化铁律**：
- **极简 Draw Call（目标单场景 < 30 Draw Calls）**：采用纯正方体体素（无乐高圆柱凸点几何开销），岛屿草方块/泥土块/树叶/水砖全部使用 `THREE.InstancedMesh` + 共享像素纹理图集（Texture Atlas）合批渲染，三角面数比乐高圆角方案减少约 90%，中低端安卓平板轻松满帧 60fps 且极低发热；材质优先使用轻量 `MeshLambertMaterial` 或 `MeshStandardMaterial`（开启 `NearestFilter` 锐利像素采样）。
- **按需/动态节流**：在家长角、绘本纯阅读页或晚安睡觉静止画面，自动降低渲染循环帧率至 15~20fps（或暂停 3D 渲染循环），大幅降低平板发热与电量消耗。
- **严格显存回收**：切换岛屿或小游戏场景时，统一由 `SceneResourceTracker` 遍历释放上一个场景专属的 `geometry.dispose()`、`material.dispose()`、`texture.dispose()`，同时常驻缓存高频复用的积木几何体与字母贴图池，杜绝长时间游玩 OOM 闪退。

### 2.3 WebGL2 兼容性与息屏恢复机制
- **息屏/切后台不黑屏**：Android 平板锁屏或切去其他 App 后，系统常回收 WebGL 上下文。Renderer 监听 `webglcontextlost`（调用 `event.preventDefault()` 暂停动画与计时）和 `webglcontextrestored`（自动重建材质贴图与当前场景状态），孩子重新点亮平板秒回刚才那一关。
- **WebView 版本兼容基线**：最低要求 Android 8.0+ 且 Android System WebView ≥ Chrome 90（支持 WebGL2、Pointer Events、Web Audio API、IndexedDB）。启动页检测 WebGL 上下文，异常时给出面向家长的友好升级 WebView 提示。

### 2.4 多端统一交互：触摸、手写笔与鼠标（防误触 3D 拖拽）
- **统一事件模型**：全部使用标准 `Pointer Events`（`pointerdown / pointermove / pointerup / pointercancel`），并加 `touch-action: none` 与 `user-select: none`，彻底禁用 WebView 的双指页面缩放、下拉刷新与长按弹出文字复制菜单。
- **单指防误触锁**：记录第一个激活的 `pointerId`，孩子另一只小手不小心搭在平板边缘时自动忽略多余触点，绝不导致积木飞走或镜头乱晃。
- **3D 积木精准抓放方案**：
  - **碰撞盒放大（Hitbox Inflation）**：每块 3D 音素积木外包裹一个 `1.4x` 大的不可见碰撞体用于 `Raycaster` 拾取，解决儿童手指在 3D 透视下点偏的问题；
  - **拖拽工作平面投影**：手指移动时将屏幕坐标射线投影到与桌面平行的虚拟 `THREE.Plane` 上，并把积木自动抬高 `y + 0.6`（附带正下方地面投影指示落点），让孩子一眼看清“积木正悬在哪个凹槽正上方”；
  - **宽松磁吸与触觉反馈**：积木中心距目标凹槽 `< 0.85` 世界单位松手即触发弹簧磁吸落槽 + 清脆“咔哒”声 + Android 原生轻震动（`Capacitor Haptics`）。

### 2.5 离线音频与零挫败麦克风的跨端适配
1. **自动播放策略（Autoplay Policy）破解**：WebView 和浏览器默认禁止首次手势前发声。在欢迎页大按钮「进入积木岛」点击事件中，同步执行 `audioContext.resume()` 并预解码高频 SFX 缓冲，后续整场游玩全部零延迟响应。
2. **音频格式双保险**：优先使用压缩率高且 Android/Chrome 原生支持的 `.ogg (Opus)`；为了同时完美兼容 iOS/Safari（部分老版本 Safari 对 `.ogg` 支持有限），离线音频统一编码为 **MP3（64kbps Mono）或 M4A/AAC（48kbps Mono）**，一套文件全平台 100% 通用！
3. **双层音频调度**：
   - `Web Audio API (AudioBufferSourceNode)`：专管单音素（44 个常驻内存解码）和积木咔哒/切块/泡泡音效，延迟 `< 15ms`，拖放跟手极强；
   - `HTMLAudioElement`（支持 `playbackRate` 变速且 `preservesPitch = true`）：专管整词、长句与短故事朗读，平滑支持 `0.9x / 0.75x` 慢速清晰切换与 BGM 自动闪避（Ducking）。
4. **零挫败语音充能跨端实现**：
   - 调用 `navigator.mediaDevices.getUserMedia({ audio: true })`（Android 侧通过 Capacitor 预先在 `AndroidManifest.xml` 声明 `RECORD_AUDIO` 并走原生友好权限引导）；
   - 接入 `AudioContext -> AnalyserNode`，每帧读取时域采样计算 **RMS 音量能量**（前 0.3s 采样环境底噪作为动态基线），有效发声累计 `0.45s` 即瞬间注满能量瓶；
   - 同步用 `MediaRecorder`（或 `AudioWorklet` 环形内存缓冲）暂存最近 3 秒录音在内存 `Blob` 中，供「听听我的声音」立即回放对比，**不落盘、不上传、退出即销毁**；
   - 权限被拒或开启「安静模式」时，自动无缝切换为“点击节奏灯听读充能”。

### 2.6 Android 原生宿主能力集成（Capacitor）
- **纯离线零联网权限**：移除 `AndroidManifest.xml` 中的 `INTERNET` 权限（生产构建），通过 Capacitor 内置的本地 HTTP 资产桥（`https://localhost` 拦截直接读 APK `assets/public/`）加载 Three.js 模型、JSON 和音频，彻底杜绝联网与隐私担忧。
- **硬件返回键拦截**：监听 `@capacitor/app` 的 `backButton` 事件——在关卡中按返回弹出温和确认（或回到海图），在大本营双击或阻止直接退出，防止孩子握平板误碰返回键。
- **前后台生命周期与护眼计时**：监听 `appStateChange`（退后台/锁屏立刻暂停 BGM 与护眼计时器；回前台自动恢复，并在返回大本营时检查是否触发“小怪兽打哈欠睡觉”晚安动画）。
- **本地存储防清理**：进度与岛屿装扮存在 `IndexedDB (Dexie.js)`，并在 Android 侧同步做轻量快照备份到应用私有目录（`@capacitor/filesystem`），防止 WebView 极端情况下清理缓存导致孩子辛苦拼好的积木岛丢失！

---

## 3. 3D 像素体素美术与程序化构建方案

**Three.js + 《我的世界》像素体素风** 兼具“孩子极度喜爱”与“超低面数极速渲染”双重优势：

1. **程序化 3D 像素方块工厂（极低多边形 + 刀锋级像素质感）**：
   - 所有地形方块（草方块、泥土、橡木板、石槽、水砖）与教学方块（天蓝辅音、暖橙元音、紫水晶二合辅音、闪光金方块视觉词、彩虹音节切块）均由极简 `BoxGeometry` 配合 `16×16` 像素纹理图集（`magFilter = THREE.NearestFilter`, `minFilter = THREE.NearestFilter`）生成，近看像素利落干净、零模糊；
   - 教学方块正面叠印离屏 `HTMLCanvasElement` 高分辨率儿童友好圆体英文字母（明确区分单层 `a/g` 与带钩 `l/I`），既保留周围一圈像素边框的游戏味，又确保字母高清无锯齿、孩子一眼秒认！
2. **像素方块小怪兽伙伴（体素层级骨骼）**：
   - 用 Three.js `Object3D` 层级树由纯立方体+像素贴图拼装 3 只可爱方块伙伴（像素小恐龙 **Brix**、像素小机器人 **Pip**、像素小柴犬 **Cub**），划分 `head / body / leftArm / rightArm / leftLeg / rightLeg / hatSocket / handheldSocket` 节点；
   - 借助轻量缓动引擎驱动待机呼吸、踩木板桥跳跃、吃像素蛋糕晃头掉像素碎屑、打哈欠盖红白像素被子晚安动画；解锁帽子、眼镜、滑板直接挂到 `Socket` 节点即刻生效！
3. **主题岛屿与实体体素道具（程序化 + 超轻 GLB 混合）**：
   - **大本营与 9 座主题岛**：程序化草方块/泥土/橡树/木栅栏/像素水砖地形（支持孩子单指微旋 3D 视角欣赏自己的小岛！）；
   - **实体词汇体素道具（绵羊、大象、小狗、小床、宝箱、蛋糕等）**：由 10~35 个立方体拼成的超轻体素 `.glb` 或纯 JSON 体素蓝图（单道具仅 120~400 三角面、共享像素调色板，压缩后每个仅 `2~8 KB`！）；
   - **18 篇互动短故事剧场**：直接复用 3D 像素岛屿场景做实时 3D 体素小剧场（特写镜头 + 方块动物动作 + 底部橡木框超大色码点读字幕）。

---

## 4. 数据驱动课程引擎与本地表结构

### 4.1 静态课程 JSON Schema（与前端零耦合）
放在 `public/curriculum/` 下，新增关卡或未来拓展《Power Up 2》无需改动 3D 玩法代码：

```json
{
  "wordId": "w_elephant",
  "text": "elephant",
  "ipaUk": "/ˈel.ɪ.fənt/",
  "meaningZh": "大象",
  "islandId": "unit_6_zoo",
  "difficultyType": "SYLLABLE_LONG",
  "phonicsStage": 4,
  "audioWord": "audio/words_uk/elephant.m4a",
  "model3d": "models/props/elephant.glb",
  "rewardCategory": "ISLAND_DECOR",
  "syllableBlocks": [
    { "text": "el",    "color": "#6BCB77", "audio": "audio/syllables_uk/el.m4a" },
    { "text": "e",     "color": "#FFD93D", "audio": "audio/syllables_uk/ih.m4a" },
    { "text": "phant", "color": "#4D96FF", "audio": "audio/syllables_uk/funt.m4a" }
  ]
}
```

```json
{
  "phraseId": "dp_hungry_01",
  "category": "FEELINGS_AND_FOOD",
  "islandId": "unit_4_food",
  "triggerContext": "BUDDY_HUNGRY_BUBBLE",
  "promptText": "I'm hungry! Can I have a cake, please?",
  "promptAudio": "audio/sentences_uk/dp_hungry_01_q.m4a",
  "replyOptions": [
    { "text": "Here you are!",         "audio": "audio/sentences_uk/dp_here_you_are.m4a", "buddyAction": "EAT_CAKE" },
    { "text": "Wash your hands first!","audio": "audio/sentences_uk/dp_wash_hands.m4a",   "buddyAction": "WASH_BUBBLES" }
  ],
  "parentTipZh": "晚饭前或给零食时，可以和孩子一问一答顺嘴玩这组对话。"
}
```

### 4.2 本地存储表结构（Dexie.js / IndexedDB + Android 快照备份）

| Store 名称 | 核心字段 | 用途说明 |
| :--- | :--- | :--- |
| `levelProgress` | `levelId`, `trackType` (`PHONICS` / `ISLAND`), `status`, `completedCount`, `lastPlayedAt` | 自然拼读阶梯解锁状态与 9 座主题岛游玩进度 |
| `wordMastery` | `wordId`, `exposureCount`, `hesitationCount`, `trickyLevel`, `nextReviewAt` | **Chill SRS 核心表**：驱动 1/3/7 天无感卡壳词复现与家长角卡壳词看板 |
| `buddyProfile` | `buddyId`, `name`, `stage` (`0..3`), `energyXp`, `equippedHatId`, `equippedPropId` | 方块小怪兽成长形态、好感能量与 3D 挂点穿戴配置 |
| `baseplateBlocks` | `instanceId`, `propId`, `gridX`, `gridZ`, `rotationY` | 孩子在大本营 3D 乐高底板上自由拼摆的实体积木网格坐标 |
| `dailySessions` | `dateYmd`, `activeSeconds`, `phonicsDone`, `islandDone`, `dailyPhraseIds` | 每日护眼活跃时长统计，同时记录当天触发的生活口语，供家长角「今日亲子顺嘴练」展示 |
| `parentSettings` | `pinnedIslandId`, `dailyLimitMinutes`, `quietMode`, `speechRate`, `bgmVolume`, `qualityTier` | 家长角偏好配置（默认置顶单元、护眼时长、语速与画质档位） |

---

## 5. 离线英音音频管线与 APK 包体预算

### 5.1 离线标准英音（UK）批量生产方案
> **核心避坑点**：不要让通用 TTS 直接读单个字母（如 `"b"` 会读成字母名 `/biː/` 而非音素 `/b/`）。

1. **44 个纯净英式单音素（`phonemes_uk/`）**：采用校验过的纯正英式自然拼读无尾音纯净单音素（如 `m` 为纯 `/mmm/`、`b` 为轻短 `/b/`、`o` 为圆唇英音 `/ɒ/`），常驻 Web Audio 内存，点击积木毫秒级发声。
2. **词句、音节与短故事（`words_uk/`、`sentences_uk/`）**：通过项目 `scripts/` 下的自动化脚本调用高亲和力英式神经语音（如 `en-GB-MaisieNeural` / `en-GB-LibbyNeural`）批量离线合成，经 `ffmpeg` 做响度归一化（`-16 LUFS`）并转码为全端通用的 **AAC/M4A（48kbps 单声道）**。

### 5.2 离线 APK 体积预算（目标 < 45MB）
- **Web 引擎与依赖**（Three.js Tree-shaken + React + Dexie + Capacitor 宿主）：`~6 MB`
- **离线标准英音包**（44 单音素 + ~260 核心词 + ~120 音节 + ~60 句生活日常口语 + ~180 短句故事 ≈ 24 分钟 48kbps M4A）：`~10~12 MB`
- **3D 轻量体素模型与纹理**（~140 个压缩 GLB 道具 + 9 座岛屿元素 + 共享材质）：`~8~12 MB`
- **音效与儿童圆体子集字体**（拉丁字符子集 WOFF2 + 轻量中文 UI 子集）：`~3~5 MB`
- **合计总 APK 大小**：约 **`25 ~ 35 MB`**，安装快、离线秒开、老旧平板无存储压力！

---

## 6. 分阶段开发路线图（Roadmap）

待你审阅文档确认后，可利用本机现有的 **Node + Android SDK** 按以下三步快速推进，每步都能在电脑浏览器即时预览并同步打 APK 装上孩子的安卓平板实测：

| 阶段 | 里程碑目标 | 交付内容与平台验证重点 |
| :--- | :--- | :--- |
| **Phase 1: MVP v0.1（1~2 周）** | 打通 3D 手感与双轨体验，装上孩子平板测真实兴趣 | ① Three.js 响应式 3D 底座 + 三档性能自适应 + `webglcontextlost` 恢复；<br>② 3D 方块大本营 + 1 只可喂养方块伙伴 **Brix** + 底板网格拼摆；<br>③ 完整 **Stage 0~1 自然拼读**（字母音速测 + CVC 3D 拼词积木）；<br>④ 精选 **2 座 Power Up 1 主题岛**（优先做孩子课外班当下在学的单元，含长词切积木、造句积木桥、3D 短剧场）；<br>⑤ 离线英音 + 零挫败录音充能 + 家长角（护眼晚安 + 单元置顶）；<br>⑥ Capacitor 打包横屏离线 APK，在真实安卓平板上实测帧率、触摸热区与录音回放。 |
| **Phase 2: Beta v0.5（2~3 周）** | 攻克长词与句子痛点，补全中高级拼读 | ① 补全 **Stage 2~4 自然拼读**（二合辅音、魔法 e、英式元音组合与全部长词切积木）；<br>② 扩展至 **6 座主题岛** + 12 篇 3D 积木短剧场；<br>③ 上线 **Chill SRS 无感卡壳词复现** + 家长角卡壳词晴雨表；<br>④ 方块伙伴换装挂点系统与 4 阶段成长形态。 |
| **Phase 3: Release v1.0（2 周）** | 完整覆盖《Power Up 1》全册与多设备精修 | ① 补齐全部 **Hello 码头 + 9 座主题岛** 与 **18 篇短剧场**；<br>② 3 只可选方块伙伴与岛屿全套积木装扮；<br>③ 覆盖 `16:10 / 16:9 / 4:3` 平板与中低端 GPU 压力测试，完成最终发版打磨。 |
