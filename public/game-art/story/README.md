# 城镇、人物与任务

游戏启动时读取 [towns.json](towns.json)。对白原文保存在 [dialogue.json](../world/dialogue.json)，原文中的换行和翻页符都保留。大部分 NPC 通过 PRG3 的四组对话索引，以地区、镇码、人物编号和任务结果选取文字。程序入口是 `src/native/towns.js` 的 `speak` 和 `prepareTownRoom`。

| 城镇 | 通路与奖励 |
| --- | --- |
| Rauru | 与门前居民交谈，进入第 48 号房，从地下室的智者学习 Shield。 |
| Ruto | 取回 Trophy，门前居民允许进入第 49 号房，智者传授 Jump。与 Mido 的镇民交谈后，Error 的回答增加地道线索。 |
| Saria | 搜索桌下取得 Mirror，再交给失主，可通往 Life 智者。Bagu 的森林小屋在西海拉鲁地点 50，从房间 24 的门进入；持手信与河卫交谈后，河面上出现可行走的桥。 |
| Mido | 带 Medicine 找生病女孩的家人，获准进入 Fairy 智者之家。教堂内的骑士传授向下刺击。 |
| Nabooru | 在水源处调查后给口渴的居民送水，进入 Fire 智者之家。 |
| Darunia | 将 Child 带回母亲处，进入 Reflect 智者之家。骑士在另一间屋内传授向上刺击。 |
| New Kasuto | 室内壁炉通向 Spell 智者；有七个魔力容器时，老人打开通往第 46 号奖励房的房屋。在城镇边缘使用 Spell 会显露通往 Magic Key 的入口。 |
| Old Kasuto | 废墟中仍有智者。达到八个魔力容器时可以学习 Thunder。Cross 影响飞行敌人 Moa 的可见性。 |

`towns[].containers` 以每格 32 点魔力计，沿用 PRG3 的镇码加一条件。`host`、`delivery`、`rewardHouse` 和 `sources` 可调整入口居民编号、需要的物品、交付与调查地点。`techniques` 的房间编号区分两个骑士。`secretDoors` 记录隐蔽通路，`bridge` 记录通行后变化的瓦片格。Tiled 的 GID 从 1 开始。

其中 28–35 号户内共用单屏图层。进入时的原始页码决定本户出现的 NPC，人物横坐标折回室内实际宽度。国王墓使用第 60 号房；Bagu 使用 31 号房的第 1 页。原始读档状态与网页档案中的邀请、交付、手信、河卫许可、秘塔、法术和剑技分别对应。

居民让路、门的显露与恢复服务采用原生交互表现。长老和补给 NPC 通过对话完成教学或恢复。程序保留普通镇民在 Saria、Darunia 对话后变成 Ache 的条件，使用可随即时存档恢复的本地随机数。原卡带判断和对话分派分别见 `B3_B480–B3_B621` 和 `B3_B7C1–B3_B7EE`。
