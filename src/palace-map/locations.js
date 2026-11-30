export const palaceLocations = [
  {id: 1, name: '帕拉帕宫殿', terrain: '劳鲁镇东北，穿过山洞到帕拉帕沙漠。宫殿在沙漠东北角，紧邻海岸。', reward: '蜡烛'},
  {id: 2, name: '米多罗宫殿', terrain: '西海拉鲁的米多罗沼泽。入口位于山岩夹出的湿地中，从沼泽小路接近。', reward: '力量手套'},
  {id: 3, name: '岛之宫殿', terrain: '西海拉鲁南岸外的小岛。常规路线从国王陵墓以南落入隐蔽地道，从岛上出洞。', reward: '木筏'},
  {id: 4, name: '迷宫岛宫殿', terrain: '从达鲁尼亚往东过桥进入迷宫岛。宫殿位于水道分隔的岛屿东部。', reward: '水靴'},
  {id: 5, name: '海上宫殿', terrain: '娜波露镇以东的海上小岛。穿水靴沿浅水路线步行到岛上。', reward: '笛子'},
  {id: 6, name: '三眼岩宫殿', terrain: '东海拉鲁南部沙漠，入口藏在三眼岩之间。在三眼岩吹笛后显现。', reward: '十字架'},
  {id: 7, name: '大宫殿', terrain: '东海拉鲁西侧的死亡谷，通道穿过山岩和熔岩地带。放置前六座宫殿的水晶后才能入内。', reward: '勇气三角力量'},
  {id: 0, name: '北方神殿', terrain: '西海拉鲁北部的湖中城堡，向东有道路通往陆地。塞尔达在此沉睡，也是冒险起点。', reward: '序章场景'},
];

export const palaceLabel = palace => palace.id > 0 && palace.id < 7
  ? `第 ${palace.id} 宫殿 · ${palace.name}`
  : palace.name;
