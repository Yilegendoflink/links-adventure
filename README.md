# 林克的冒险 · Three.js 原生重制

[GitHub Pages 试玩](https://yilegendoflink.github.io/links-adventure/)和 [Cloudflare Pages 试玩](https://links-adventure.pages.dev/)都支持像素和纸艺画面切换。推送 `main` 后，GitHub Actions 构建一次，并把同一份网页发布到两个站点。

使用 Node.js 24，从仓库克隆后运行 `npm ci` 和 `npm run dev` 即可开发。运行 `npm run build:pages` 生成线上版 `dist-pages/`，用 `npm run preview -- --mode pages` 预览。已有本机完整工程也可双击 **启动游戏.cmd**，或运行 `npm run build` 和 `npm run play` 打开[本地游戏](http://127.0.0.1:4176/)。完整构建包含依赖本机卡带资料的兼容页面。

## 纸艺冒险

普通入口默认打开纸艺画面，使用 `?paper=0` 可直接进入像素视图。昼夜印版、布景、角色素材边界和直接构建方法见[纸景美术与构建](纸景美术与构建.md)。

[开始纸艺主线](http://127.0.0.1:4176/?paper=1)，或打开 [palace.html](http://127.0.0.1:4176/palace.html)。纸艺视图与像素视图共用同一个 Adventure、角色档案、三槽即时存档、装备与升级菜单。已有进度会继续当前角色；“角色档案”可以选择空位建立新角色。

从北方神殿走出，在西海拉鲁 (23,22) 出发向东北前往 (55,16)。向左穿过洞穴，到达山另一侧的 (48,11)，再向东北走到 (62,2) 进入第一宫殿。站上升降台按 ↓ 可进入内部。大地图的遭遇、战斗和出口由主线规则触发。无蜡烛时，洞内只露出微弱的地形轮廓。纸艺舞台读取四个大地图区域和七座宫殿，按地形、城镇、房间结构与守关者身份生成印刷远景、灯具和纹章。角色沿用原有像素图集和动作帧。此前的两敌练习可通过 [短篇练习](http://127.0.0.1:4176/palace.html?trial=1) 进入。

[纸艺主线舞台](src/paper/campaign-stage.js) 将真实透视镜头、雾化远景和灯光接到运行状态；[房间布景](src/paper/rooms.js) 按原碰撞格生成纸卡地面、台阶和竖井。[日光](src/paper/daylight.js) 将随风移动的云层投影到地形和树冠，水面使用同一云层遮光、实时平面反射与动态波纹。[现代 HUD](src/paper/hud.js) 沿游戏画面上缘从左向右排列，透明叠加攻击等级、生命条、魔力条、经验条和钥匙数量。生命与魔法等级标在对应条旁。

可在工程目录运行 `node scripts/check-paper-campaign.mjs` 复现新档至第一宫殿内部的按键路线及洞内存档恢复检查。

## 游玩

标题画面的“开始游戏”会打开存档选择。选择已有角色继续，或选择空档案登记名字，也可以通过“即时存档”继续。方向键移动，X 跳跃，Z 挥剑或与居民对话，↑ 进门。Enter 打开装备与魔法，Shift 施放当前选择的已学魔法。大地图上的 B 键使用工具。Esc 打开暂停菜单。触屏支持方向键与动作键组合操作。

角色记录与三个即时存档分别管理。角色在切换场景或暂停时自动保存。即时存档保留房间、角色位置与速度、敌人、飞行物、可破坏砖块、当前法术效果以及地图遭遇状态，可以覆盖、读取、删除和导入导出。浏览器之间迁移进度时使用 `.hys`。浏览器存储按访问地址和端口隔离。

此前的卡带版与原生版使用不同的快照结构。本机完整构建的[卡带兼容页面](http://127.0.0.1:4176/classic/classic.html)可以读取此前的卡带即时档并导出 `.sav`。网页版支持从 8 KiB `.sav` 中选择人物，迁入名字、等级、容器、装备、法术、钥匙和已放置的水晶，并从北方神殿出发。网页版的即时档可精确恢复原生场景中的位置。

## 修改素材

运行时读取 [game-art](public/game-art/) 下的 PNG、Tiled 地图、JSON 和 WAV。可直接编辑开发目录中的文件再刷新页面。已部署的版本可以替换 `dist/game-art/` 下的同名资源。修改原图后无需编辑 ROM 或重新提取。各提取脚本仅用于从分析资料重新生成初始资源，执行它们会覆盖对应的手工修改。

| 要修改的内容 | 文件与编辑方式 |
| --- | --- |
| 大地图、通路和入口 | [世界地图](public/game-art/world/)中的四个 `.tmj` 可用 Tiled 打开。Terrain 图层存地形，Entrances 对象层存目标房间和进入方向。[terrain.tsj](public/game-art/world/terrain.tsj) 定义地形种类和通行条件。 |
| 神殿、洞穴、街道和宫殿 | [横版房间](public/game-art/rooms/) 的 `room`、`solid` 和 `entities` 分别控制画面、碰撞、人物与物品。地图属性保存四向出口。更换 [tilesets](public/game-art/tilesets/) 中的 PNG 可统一改动使用它的房间。 |
| 人物、敌人、武器和道具 | [sprites](public/game-art/sprites/) 存放带透明通道的 PNG。[catalog.json](public/game-art/catalog.json) 保存帧矩形、分组和图集路径。林克两个朝向分别存储，单帧为 48 × 32（含剑尖留白），敌人使用各自的裁切矩形。 |
| 标题、死亡、复活和结局 | [interface](public/game-art/interface/) 和 [scenes](public/game-art/scenes/) 包含背景、人物、三角力量与字体。过场布局、文字位置、间隔和字幕页由 [scenes/index.json](public/game-art/scenes/index.json) 定义。 |
| 城镇对白与任务条件 | [dialogue.json](public/game-art/world/dialogue.json) 和 [towns.json](public/game-art/story/towns.json) 包含对白及城镇规则。原始英文对白沿用卡带文本。 |
| 音乐与音效 | [audio](public/game-art/audio/) 包含可编辑的分轨事件、音效与采样。播放由 Web Audio 合成。场景切换在 [adventure.js](src/native/adventure.js) 中选择曲目。 |

例如，给北方神殿移动一段台阶时，在 [west-hyrule-00.tmj](public/game-art/rooms/west-hyrule-00.tmj) 的 `room` 层移动画面，再在 `solid` 层移动对应碰撞格。从该房间开始新角色就能看到台阶，并走上新的位置。加载旧即时档时，人物会恢复到该档记录的坐标。房间、图集与帧的提取依据见[素材制作说明](scripts/native-assets/README.md)。

## 修改玩法

| 模块 | 职责 |
| --- | --- |
| [world.js](src/native/world.js) | 大地图按格移动、地形通行、木筏、隐藏地点、遭遇和跨区出入口 |
| [side-physics.js](src/native/side-physics.js) | 步行加速、摩擦、起跳、重力、角色包围盒和逐格碰撞 |
| [side.js](src/native/side.js) | 横版输入、攻击、盾防、拾取、锁门、水晶、电梯与房间转换 |
| [side-actors.js](src/native/side-actors.js)、[side-bosses.js](src/native/side-bosses.js) | 区域敌人、行为、投射物、首领阶段和弱点 |
| [progression.js](src/native/progression.js)、[side-rules.json](src/native/side-rules.json) | 角色属性、装备、经验阈值、升级选择、法术消耗与效果 |
| [adventure.js](src/native/adventure.js) | 切换世界、载入房间、分发事件、死亡重生与存档恢复 |
| [stage.js](src/native/stage.js)、[cutscenes.js](src/native/cutscenes.js) | Three.js 正交相机、图块几何、独立精灵对象、过场构图和文字 |
| [main.js](src/native/main.js) | 键盘和触屏、角色档案、即时存档、装备菜单与暂停 |

原生入口使用游戏状态驱动场景，相机跟随角色，图块几何读取地图层，各精灵有各自的坐标、朝向与动作。`npm run build:native` 可单独构建原生版。`npm run build` 还会把旧版兼容页面及它的专用依赖放在独立的 `dist/classic/` 子目录。卡带运行核心与反汇编保留于工程，供旧档和原始行为对照使用。[上一版本说明](README-classic.md) · [程序逆向](analysis/code/README.md) · [原始资产拆解](analysis/assets/README.md)

## 复刻范围

内容资料来自工作区的美版 Zelda Collection 卡带。原生实现沿用四个大地图区域、横版房间与城镇、七座宫殿的布局、敌人放置、装备、法术、分轨音乐和片尾资料。敌人动作、碰撞时机、遭遇调度、部分交互与演出节奏由 JavaScript 重建，仍可能与原作有差异。卡带版曾经完成的逐帧长程对照仅适用于卡带运行核心。

此次只做了短程浏览器检查：从北方神殿起步，跳跃、挥剑、走出神殿进入西海拉鲁，再写入和读取一个即时存档。这个过程中浏览器没有请求 NES、PRG 或 CHR 文件。原生版没有进行通关测试。重制参数、Boss 机制和已知差异见[横版玩法说明](src/native/SIDEVIEW.md)，音乐分轨与 MIDI 的使用见[音频制作说明](scripts/native-music/README.md)。
