import programUrl from "../analysis/code/program.prg?url";
import graphicsUrl from "../analysis/assets/graphics.chr?url";
import west from "../analysis/assets/maps/west-hyrule.png";
import east from "../analysis/assets/maps/east-hyrule.png";
import mountain from "../analysis/assets/maps/death-mountain.png";
import island from "../analysis/assets/maps/maze-island.png";
import linkFrames from "../analysis/assets/link-frames.png";
import dialogues from "../analysis/assets/dialogs.json";
import chinese from './locale/zh-CN.json' with {type:'json'};

export async function readCartridge() {
  const [program, graphics] = await Promise.all([programUrl, graphicsUrl].map(async url => {
    const res = await fetch(url);
    if (!res.ok) throw new Error("读取卡带分区失败");
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length !== 131072) throw new Error("卡带分区长度异常");
    return bytes;
  }));
  const image = new Uint8Array(16 + program.length + graphics.length);
  image.set([0x4e,0x45,0x53,0x1a,8,16,0x12,0]);
  image.set(program, 16);
  image.set(graphics, 16 + program.length);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", image));
  return { image, graphics, hash: Array.from(digest, b => b.toString(16).padStart(2, "0")).join("") };
}
export function showArchive({ graphics, hash }) {
  const el = id => document.getElementById(id);
  const info = [
    ["游戏", "塞尔达传说Ⅱ：林克的冒险"], ["版本", "美版 · 塞尔达传说合集"],
    ["卡带控制器", "MMC1 / Mapper 1"], ["程序 ROM", "128 KiB · 8 个程序区"],
    ["图形 ROM", "128 KiB · 8192 枚图块"], ["卡带记录", "8 KiB 电池 RAM"], ["SHA-256", hash]
  ];
  for (const [key, val] of info) {
    const row = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = key; dd.textContent = val;
    if (key === "SHA-256") dd.className = "hash";
    row.append(dt, dd); el("info").append(row);
  }
  const bank = el("bank"), palette = el("palette");
  for (let i = 0; i < 32; i++) bank.add(new Option(String(i).padStart(2, "0"), i));
  const palettes = [
    [[15,21,17],[78,90,77],[153,165,147],[232,237,219]],
    [[8,22,15],[46,78,45],[128,161,77],[237,213,142]],
    [[16,17,35],[71,72,115],[152,126,171],[231,205,158]]
  ];
  function render() {
    const ctx = el("tiles").getContext("2d");
    const image = ctx.createImageData(128, 128);
    const colors = palettes[palette.selectedIndex], start = bank.selectedIndex * 4096;
    for (let tile = 0; tile < 256; tile++) {
      for (let y = 0; y < 8; y++) {
        const addr = start + tile * 16 + y;
        for (let x = 0; x < 8; x++) {
          const shift = 7 - x;
          const index = ((graphics[addr] >> shift) & 1) | (((graphics[addr + 8] >> shift) & 1) << 1);
          const pixel = ((Math.floor(tile / 16) * 8 + y) * 128 + (tile % 16) * 8 + x) * 4;
          image.data.set(colors[index], pixel); image.data[pixel + 3] = 255;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  bank.onchange = palette.onchange = render; render();
  const title = document.createElement("h3"); title.textContent = "大地图";
  const select = document.createElement("select"); select.setAttribute("aria-label", "选择大地图");
  for (const [name, url] of [["西海拉鲁", west],["东海拉鲁",east],["死亡之山",mountain],["迷宫岛",island]]) select.add(new Option(name,url));
  const img = new Image(); img.className = "map-thumb";
  select.onchange = () => {img.src = select.value; img.alt = select.selectedOptions[0].text;};
  select.onchange(); el("map-gallery").append(title,select,img);
  el("link-frames").src = linkFrames;
  const line = el("line");
  for (const entry of dialogues) {
    const region = entry.region === "east" ? "东部" : "西部";
    line.add(new Option(region + " " + String(entry.index + 1).padStart(2, "0")));
  }
  line.onchange = () => {
    const entry = dialogues[line.selectedIndex];
    el("dialogue").textContent = chinese[entry.region][entry.index]??entry.text;
    el("dialogue-address").textContent = "PRG 3 · $" + entry.cpu.toString(16).toUpperCase();
  };
  line.onchange();
}
