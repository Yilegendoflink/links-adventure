# 卡带参考版与旧存档

运行根目录的 `npm run play` 后打开 [旧版游戏机](http://127.0.0.1:4176/classic/classic.html)。本页记录此前卡带执行器的行为和验证结果。默认入口与启动脚本打开 Three.js 原生重制，操作见[当前版本说明](README.md)。

## 操作与角色

点击“开始游戏”进入角色列表。首次游玩时，在 **REGISTER YOUR NAME** 按 Enter，用方向键选字母，X 输入。按 Shift 将光标移至 **END**，按 Enter 完成登记，再在角色列表按 Enter 开始冒险。网页默认定位在标题已经出现的画面，点击“重启”可从原始片头开始播放。

| 操作 | 键盘 |
| --- | --- |
| 移动、蹲下、选择 | 方向键 |
| A / 跳跃 | X |
| B / 挥剑 | Z |
| Start / Select | Enter / Shift |
| 网页暂停或继续 | Esc |
| 二号手柄的上 + A | T |

窄屏或触屏会显示方向键、A、B、Select、Start。同一时间可按住方向键和动作键。切出窗口会暂停游戏。

## 两种存档

- **即时存档**提供三个带截图的位置。随时写入或读取，可覆盖、删除、导出为 `.hys`，再导入其他浏览器的指定位置。快照包含当前游戏画面、CPU、图形与声音设备、内存和卡带映射。导入时校验卡带指纹、格式与快照校验和。读档后停在保存的画面，点击“继续游戏”接着玩。
- **游戏内记录**沿用卡带的角色登记与 SAVE 流程。冒险中按 Enter 打开游戏内菜单，再按 T 唤出 **CONTINUE / SAVE**，使用 Select 切换并用 Start 确认。浏览器会持久化卡带的 8192 字节电池 RAM，可导出为 `.sav`。用“导入存档”恢复 `.sav` 会返回标题，可重新选择角色。
- 即时存档存放在 IndexedDB，电池 RAM 存放在 localStorage。浏览器、用户配置、协议和端口共同决定存储位置。迁移机器或清理浏览器数据前可导出备份。开发服务使用 4177，日常游玩使用 4176。

## 工程与逆向结果

输入为本地提取的 **Zelda II: The Adventure of Link (USA) (Zelda Collection)**，完整卡带 SHA-256 为 `eedc982acf176765baaac87ebdc7823e95dbcd745382379394c8ebb30b776a7a`。八份 6502 汇编重建出 128 KiB PRG，图形提取器另生成 128 KiB CHR。两部分与工作区卡带逐字节一致。

| 入口 | 可查看或修改的内容 |
| --- | --- |
| [程序逆向说明](analysis/code/README.md) | 八个程序区、符号和控制流索引，输入、移动、碰撞、战斗、升级、施法、存档与合集版差异 |
| [资产拆解说明](analysis/assets/README.md) | 32 页图块、四个区域的地图与地点、横版布局和敌人放置、人物动作、对白、音乐音序 |
| [运行核心](src/core/game.js) | PRG 物理地址与转译后的 JavaScript 指令关联，连接 JSNES 的总线、PPU、APU、MMC1 和手柄 |
| [静态转译器](scripts/core/compile.mjs) | 从每个 bank 的机器码生成带固定操作数的 JavaScript；手柄读取、随机数、钥匙判断、卡带切换等入口另有命名实现 |
| [Three.js 显示层](src/display.js) | 把游戏输出的 256 × 240 像素作为最近邻采样纹理显示；无 WebGL 时可使用 Canvas 2D |
| [卡带档案页](src/cartridge.js) | 逐页图块预览、世界地图、角色动作与对白浏览 |

运行时从重建的 PRG 和提取的 CHR 装载卡带。关卡、敌人、音乐和结局都使用该版卡带的逻辑和数据。复位、RAM 中执行的代码及跨 bank 边界等特殊情况由硬件核心处理。汇编中的函数名来自逆向标注，仍有数据表和间接跳转需要结合当时的游戏状态解释。

## 重建与验证

在根目录运行以下命令。

```sh
npm ci
npm run recompile && npm run build:classic
npm run play
```

修改 `analysis/code/prg0.asm` 至 `prg7.asm` 或 `analysis/assets/graphics.chr` 后，重新运行 `npm run recompile && npm run build:classic` 即可试玩新版本。该命令先重新汇编 PRG，再生成 JavaScript，最后打包网页。存档按卡带指纹隔离。开发时用 `npm run dev`；修改汇编或 CHR 时先运行 `npm run recompile`。

```sh
node tools/build-prg.mjs --verify
node scripts/assets/extract.mjs
node scripts/core/verify.mjs
```

第一条逐 bank 核对原版 PRG。第二条从原始 ROM 重新生成资产，会重写提取目录。第三条将游戏专用转译路径与 JSNES 解释执行路径逐帧对照，结果写入 [运行验证记录](analysis/runtime/verification.json)。这项比较使用同一硬件实现。浏览器端另行验证了实际 WebGL 显示、键盘游戏流程、原版存档菜单、即时存档刷新恢复与文件往返。

参考工程与地址依据见各拆解说明。[JSNES](https://github.com/bfirsh/jsnes) 提供 NES 硬件设备实现，[Three.js](https://github.com/mrdoob/three.js) 提供网页渲染。

浏览器验收使用 Edge。标题第 960 帧经 Three.js 绘制后，从 WebGL 帧缓冲读回全部 256 × 240 个 RGBA 像素，SHA-256 为 `8ebb202b73f3f7d28d3e2968ad6e594aeb9bc70f401e08ad5cdb57c795536bb5`，与运行核心输出相同。另验证了读档前后画面逐像素一致、损坏文件导入失败后旧档可读、两个标签页写入同一位置时保留先完成的存档，以及无 WebGL 时的 2D 回退。[实际游玩截图](analysis/runtime/browser-palace.png)
以网页使用的 48 kHz 采样率另跑了 15,300 帧，在 11 个不同时间点序列化并恢复即时存档。与连续运行的解释器相比，后续每帧的像素、CPU 地址空间和立体声采样均一致。

## 通关记录

以真实手柄录像从冷启动运行本版本，输入共 164,392 帧。核心经过城镇、宫殿、Thunderbird 与 Dark Link。第 166,957 帧的 PPU 名称表出现公主的终幕台词，第 168,445 帧开始显示制作人员。这次回放只输入按键；169,892 帧内执行了 1,727,599,476 条转译指令，解释器回退计数为零。可在[通关记录](analysis/runtime/movie-ending.json)查看各个已识别的入口，在[运行核心说明](analysis/runtime/README.md)查看录像来源和复现方法。
独立的[长程逐帧对照](analysis/runtime/movie-verification.json)覆盖 165,112 帧。转译器与 JSNES 解释器在每帧的程序计数器、周期数、CPU 地址空间、全部 61,440 个像素和累计 121,159,117 对立体声采样上完全一致。
