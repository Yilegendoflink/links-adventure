# 原生横版内容与过场资源

项目根目录下的 `public/game-art/catalog.json` 是运行时索引。房间地图、原画图集和过场布局均可独立编辑。导出程序使用 Node 与开发依赖 jsnes，在离线阶段读取原卡的房间构造、人物绘制和碰撞判定，写出普通图片和 JSON。浏览器可直接使用这些结果。

## 编辑房间

1. 用 Tiled 打开 `public/game-art/rooms/west-hyrule-00.tmj`。这是三屏宽的北方神殿。
2. 在 `room` 图层修改可见的 16×16 元图块。在隐藏的 `solid` 图层用第一个图块标出实体格，橡皮擦清除碰撞。两个图层独立，支持隐藏通道和可穿越的装饰。
3. 在 `entities` 对象图层移动或增删 `actor`、`item`、`door` 对象。类型编号放在对象的 `id` 自定义属性中。房间自定义属性包含四个页出口、地形危险值和强敌配置。
4. 将地图保存为未压缩的 JSON 数组。使用 `public/game-art/tiled.js` 的 `normalizeRoom(map)` 读取 Tiled 属性，以便 Tiled 保存后仍能还原游戏数据。

坐标原点在原版状态栏正下方。每格 16 像素，高 13 格。朱红宫殿地毯、原版洞壁、隐藏砖和城镇门均由各区独立元图块库表达，PNG 与房间共享。若替换整张图集，保持图集为 256×256、每行 16 格即可复用现有地图。西部、东部各有专属城镇表别名；七座宫殿可按 `palace-1` 至 `palace-7` 调用各自的图形页和配色。

## 绘制人物和武器

- `catalog.hero.image` 存储 左右两个朝向各 15 个姿态，单格 48×32，脚底中心为锚点。前三行向右，后三行向左，每行五帧。站刺和蹲刺包含原版的第七枚剑尖精灵。动作与姿态的对应关系在 `src/native/link-poses.js`。 第 3、6 行第 2 列均为最终宫殿举起勇气三角的正面姿态（编号 11），图块来自第 13 页 CHR。编号 12–14 为野外、城镇和宫殿举物时的身体。原版脚本会固定这四个姿态的朝向。
- `catalog.actors[group].frames[id]` 返回左上角截图矩形，`poses` 给出两个基础动作采样。每一段图形取自该组的原版精灵绘制表，并包含精灵的翻转和颜色。生成器、隐形对白点与隐藏道具存在于实体层，可能没有可见帧。特殊敌人运行中的多部位攻击、命中闪烁与变身可另增加图集姿态。
- `catalog.items.frames[id]` 保存 21 种有效拾取物。符号名 `sword`、`crouchSword`、`beam`、`fire` 位于 `catalog.weapons.frames`。各项都可按像素矩形裁切并替换。
- `catalog.decorations.rooms['west-hyrule:0']` 给出神殿两座烛台的世界坐标。两帧火焰由 bank 0 的 $80E5 绘制例程生成，火焰每四个游戏帧翻转，底座保持静止。房间以 16 像素元图块编辑，烛台以独立 8×32 精灵叠加。
- `catalog.projectiles.frames` 保存石弹、斧、回旋镖、魔法球、飞锤及投矛等原始精灵。前端的 `arrow` 和 `bolt` 共用莫布林投矛。Gooma 的 `chain` 是由两格组成的锤头，`chainLink` 可重复摆放。每项带有 `poses` 和 `frameTicks`。
- 地图自定义属性 `darkWithoutCandle` 来自原版房间配色条件。设置为 true 的野外洞穴支持在玩家取得蜡烛前使用暗色。

## 片头、死亡和片尾

`public/game-art/scenes/index.json` 收录固定 256×240 舞台的图像路径、位置、演职员名单与时间参数。片头沿用 interface 中的标题资产。

- `gameOver.image` 使用 bank 0 的 PPU 写入命令与加农图块合成。复活幕给出姓名、剩余命数和林克位置。游戏按剩余生命选择复活或结束画面。
- `ending.emptyStage` 搭配 `sleepingLayer`、`awakeLayer`、`raised`、`triforce` 可在独立对象上表现唤醒过程。`sleeping` 与 `awake` 是包含卧床公主的合成参照。对白背景 `dialogue`、站姿 `link` 和 `zelda` 是三份独立文件。四行英文字的位置由固定宽度 10 字符和原 PPU 写入位置推导。
- 演职员幕提供 `credits` 图像及 18 次逐条写入的文本、屏幕坐标，保留原表顺序。静态幕布使用卡带的舞台片段与色表重建。每张背景另有 `.layout.json`，保存 8×8 图块编号、区域配色和调色板；CHR 页以独立索引 PNG 交付。

## 重新导出

在根目录运行 `node scripts/assets/extract.mjs`，再运行 `node scripts/native-assets/export.mjs`。第二步会覆盖导出的同名文件。浏览器运行时的内容美术可直接修改，重新导出前可先备份手改版本。

房间构造的切换 bank 窗口为 $8000–BFFF，固定程序窗口为 $C000–FFFF。导出器执行 $CD40 建立地区数据，$C568 生成房间，$850C 求常规实体判定，$D05B 取调色板；敌人基础形象由原绘制分派 $EF11 合成。813 个地图文件计入地区换色、重复布局与独立出口记录，实际处理的 13 种组合共享 56 个地区图集。两处两字节短记录和一项常规范围外的敌人指针见 `analysis/assets/README.md`。
