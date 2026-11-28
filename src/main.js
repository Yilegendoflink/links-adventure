import "./style.css";
import { GameCore } from "./core/game.js";
import { readCartridge, showArchive } from "./cartridge.js";
import { makeScreen } from "./display.js";
import { GameAudio } from "./audio.js";
import { readSlot, changeSlot, packSave, unpackSave, download, readBattery, writeBattery } from "./storage.js";

const el = id => document.getElementById(id);
const audio = new GameAudio();
const screen = makeScreen(el("screen"));
const rows = [null, null, null];
const held = new Map();
let cartridge, core, batteryKey, lastBattery, savedBatteryValue, latestPixels;
let running = false, started = false, busy = false, inArchive = false;
let frameCount = 0, startPulse = 0, savePulse = 0, elapsed = 0, previous = 0, requested = 0;
const period = 1000 / 60.0988;
const message = text => { el("notice").textContent = text; };
const readable = error => error instanceof Error ? error.message : String(error);
const slotKey = i => cartridge.hash + "." + i;
const slotName = i => "存档 " + (i + 1);
function newCore(battery) {
  return new GameCore(cartridge.image, {
    sampleRate: audio.sampleRate, battery,
    onFrame: pixels => { latestPixels = pixels; },
    onAudioSample: (left, right) => { if (running) audio.push(left, right); }
  });
}
function draw() { if (latestPixels) screen.present(latestPixels); }
function flushBattery() {
  if (!core) return;
  try {
    const bytes = core.getBattery();
    if (lastBattery && bytes.every((b, i) => b === lastBattery[i])) return;
    if (localStorage.getItem(batteryKey) !== savedBatteryValue) {
      message("另一页面已更改卡带记录。可导出本页进度备份，刷新后读取最新记录。");
      return;
    }
    savedBatteryValue = writeBattery(batteryKey, bytes);
    lastBattery = bytes.slice();
  } catch (e) { message("卡带记录写入失败，请导出备份。" + readable(e)); }
}
function syncUI() {
  el("toggle").disabled = !core || busy;
  el("toggle").textContent = running ? "暂停游戏" : started ? "继续游戏" : "开始游戏";
  el("status").textContent = running ? "运行中" : started ? "已暂停" : "卡带就绪";
  el("sound").textContent = audio.enabled ? "声音 开" : "声音 关";
  el("sound").setAttribute("aria-pressed", audio.enabled);
}
function release() {
  core?.releaseButtons();
  held.clear();
  for (const item of document.querySelectorAll(".held")) item.classList.remove("held");
  startPulse = savePulse = 0;
}
function pause() {
  running = false;
  cancelAnimationFrame(requested);
  release(); audio.clear(); flushBattery();
  if (core) syncUI();
}
function tick(now) {
  if (!running) return;
  elapsed += Math.min(now - previous, period * 5);
  previous = now;
  try {
    let changed = false;
    while (elapsed >= period) {
      core.frame(); changed = true;
      if (startPulse && --startPulse === 0 && !held.has("start")) core.setButton("start", false);
      if (savePulse && --savePulse === 0) { core.setButton("a", false, 2); core.setButton("up", false, 2); }
      if (++frameCount % 90 === 0) flushBattery();
      elapsed -= period;
    }
    if (changed) draw();
  } catch (e) {
    pause(); message("游戏运行中断。" + readable(e)); return;
  }
  requested = requestAnimationFrame(tick);
}
function soundOnGesture() {
  audio.unlock().catch(() => message("浏览器尚未开启音频，可点击声音按钮重试。"));
}
function resume(pressStart = false) {
  if (!core || busy || inArchive || running) return;
  soundOnGesture();
  if (pressStart) { core.setButton("start", true); startPulse = 3; }
  running = started = true;
  previous = performance.now(); elapsed = 0;
  el("screen").focus({ preventScroll: true });
  syncUI(); requested = requestAnimationFrame(tick);
}
function resetToTitle(battery) {
  core = newCore(battery);
  for (let n = 0; n < 960; n++) core.frame();
  draw(); started = false;
  lastBattery = battery?.slice() ?? new Uint8Array(8192);
  syncUI();
}
function toggle() { if (running) pause(); else resume(!started); }
el("toggle").onclick = toggle;
el("sound").onclick = () => {
  audio.enabled = !audio.enabled;
  if (audio.enabled) soundOnGesture(); else audio.clear();
  syncUI(); if (running) el("screen").focus();
};
el("fullscreen").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await el("station").requestFullscreen();
    if (running) el("screen").focus();
  } catch { message("当前浏览器不支持此全屏模式。"); }
};

function secondPad() {
  if (!core || busy) return;
  if (!running) resume(false);
  core.setButton("up", true, 2); core.setButton("a", true, 2); savePulse = 8;
}
el("pad2").onclick = secondPad;
el("reset").onclick = () => exclusive(async () => {
  if (!await ask("重启卡带？", "将从原版片头开始播放。游戏内已保存的角色可以在标题菜单读取。")) return;
  const battery = core.getBattery();
  core = newCore(battery); core.frame(); draw(); started = true;
  requestAnimationFrame(() => resume(false));
  return "paused";
});

function setInput(name, source, down) {
  const sources = held.get(name) ?? new Set();
  if (down) sources.add(source); else sources.delete(source);
  if (sources.size) held.set(name, sources); else held.delete(name);
  core?.setButton(name, sources.size > 0);
}
const keys = { ArrowUp:"up", ArrowDown:"down", ArrowLeft:"left", ArrowRight:"right", KeyX:"a", KeyZ:"b", Enter:"start", ShiftLeft:"select", ShiftRight:"select" };
window.addEventListener("keydown", event => {
  if (event.ctrlKey || event.altKey || event.metaKey || !core || busy || inArchive || el("choice").open) return;
  if (event.code === "Escape" && !document.fullscreenElement && started) {
    event.preventDefault(); if (!event.repeat) toggle(); return;
  }
  if (event.code === "KeyT" && running) { event.preventDefault(); if (!event.repeat) secondPad(); return; }
  const key = keys[event.code];
  if (!key || event.target.closest?.("select,input,button,a")) return;
  if (!running && event.code !== "Enter") return;
  event.preventDefault();
  if (event.repeat) return;
  if (!running) resume(false);
  setInput(key, event.code, true);
});
window.addEventListener("keyup", e => { if (keys[e.code] && held.get(keys[e.code])?.has(e.code)) setInput(keys[e.code], e.code, false); });
for (const button of document.querySelectorAll("[data-pad]")) {
  button.onpointerdown = event => {
    if (busy || !core) return;
    event.preventDefault();
    if (!running) resume(false);
    button.setPointerCapture(event.pointerId);
    button.classList.add("held"); setInput(button.dataset.pad, event.pointerId, true);
  };
  button.onlostpointercapture = event => {
    button.classList.remove("held"); setInput(button.dataset.pad, event.pointerId, false);
  };
  button.oncontextmenu = e => e.preventDefault();
}
window.addEventListener("blur", () => { if (running) pause(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
window.addEventListener("pagehide", () => { pause(); });
function route() {
  inArchive = location.hash === "#archive";
  if (inArchive && running) pause();
  el("archive").hidden = !inArchive; el("play").hidden = inArchive;
  for (const [id, on] of [["nav-play", !inArchive], ["nav-archive", inArchive]]) {
    if (on) el(id).setAttribute("aria-current", "page"); else el(id).removeAttribute("aria-current");
  }
}
window.addEventListener("hashchange", route); route();

function ask(title, description, pickSlot = false) {
  el("choice-title").textContent = title; el("choice-text").textContent = description;
  el("dest-label").hidden = !pickSlot;
  el("dest").replaceChildren(...rows.map((r, i) => new Option(slotName(i) + (r ? " · 已使用" : " · 空"), i)));
  el("dest").selectedIndex = Math.max(0, rows.findIndex(r => !r));
  const dialog = el("choice"); dialog.returnValue = ""; dialog.showModal();
  return new Promise(resolve => dialog.addEventListener("close", () => resolve(dialog.returnValue === "yes"), { once: true }));
}
async function exclusive(action) {
  if (busy || !core) return;
  const wasRunning = running;
  pause(); busy = true; syncUI();
  let continueAfter = wasRunning;
  try {
    const result = await action();
    if (result === "paused") continueAfter = false;
  } catch (e) { message("操作失败。" + readable(e)); }
  finally {
    busy = false; syncUI();
    if (continueAfter && !document.hidden && document.hasFocus()) resume();
  }
}
function btn(text, action, label) {
  const button = document.createElement("button"); button.textContent = text;
  button.setAttribute("aria-label", label ?? text);
  button.onclick = () => exclusive(action);
  return button;
}
async function updateSlot(i, record) {
  try {
    await changeSlot(slotKey(i), rows[i], record);
    rows[i] = record;
  } catch (e) {
    rows[i] = await readSlot(slotKey(i));
    throw e;
  } finally { renderSlots(); }
}
function storeAt(i, blob, time, thumbnail) {
  return updateSlot(i, { time, thumbnail, blob, revision: crypto.randomUUID() });
}
async function save(i) {
  if (rows[i] && !await ask("覆盖" + slotName(i) + "？", "此位置将改为当前游戏进度。")) return;
  const thumbnail = screen.thumbnail();
  const blob = await packSave(core.snapshot(), thumbnail, cartridge.hash);
  await storeAt(i, blob, Date.now(), thumbnail);
  message("已写入" + slotName(i) + "。");
}
async function load(i) {
  const record = await readSlot(slotKey(i));
  if (!record) throw new Error("此位置为空，请刷新存档列表");
  const data = await unpackSave(record.blob, cartridge.hash);
  const candidate = newCore();
  candidate.restore(data.snapshot); candidate.releaseButtons();
  core = candidate; started = true; draw(); flushBattery();
  message("已读取" + slotName(i) + "。"); return "paused";
}
function renderSlots() {
  el("count").textContent = rows.filter(Boolean).length + " / 3";
  el("slots").replaceChildren(...rows.map((record, i) => {
    const row = document.createElement("div"); row.className = "slot";
    const thumb = document.createElement("span"); thumb.className = "slot-thumb";
    if (record) { const img = new Image(); img.alt = ""; img.src = record.thumbnail; thumb.append(img); }
    else thumb.textContent = "0" + (i + 1);
    const name = document.createElement("div"), label = document.createElement("strong"), date = document.createElement("small");
    label.className = "slot-name"; label.textContent = slotName(i);
    date.className = "slot-time"; date.textContent = record ? new Date(record.time).toLocaleString("zh-CN",{hour12:false}) : "空存档位";
    name.append(label, date);
    row.append(thumb, name, record ? btn("读取", () => load(i), "读取" + slotName(i)) : btn("写入", () => save(i), "写入" + slotName(i)));
    if (record) {
      const actions = document.createElement("div"); actions.className = "slot-actions";
      actions.append(btn("覆盖", () => save(i)), btn("导出", () => download(record.blob, "林克的冒险-" + slotName(i) + ".hys")),
        btn("删除", async () => {
          if (!await ask("删除" + slotName(i) + "？", "确认后将移除此即时存档。")) return;
          await updateSlot(i, null); message("已删除" + slotName(i) + "。");
        }));
      row.append(actions);
    }
    return row;
  }));
}
el("import").onclick = () => { if (core && !busy) { pause(); el("file").click(); } };
el("file").onchange = () => exclusive(async () => {
  const file = el("file").files[0]; el("file").value = "";
  if (!file) return;
  if (/\.sav$/i.test(file.name)) {
    if (file.size !== 8192) throw new Error("原卡带 .sav 应为 8192 字节");
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!await ask("恢复卡带记录？", "将替换游戏内的角色记录，并返回标题画面。")) return;
    savedBatteryValue = writeBattery(batteryKey, bytes); resetToTitle(bytes);
    message("卡带记录已恢复。"); return "paused";
  }
  const data = await unpackSave(file, cartridge.hash);
  // Run one frame on a disposable machine before writing an imported save.
  const test = new GameCore(cartridge.image, { sampleRate: audio.sampleRate });
  test.restore(data.snapshot); test.frame();
  if (!await ask("导入即时存档", "选择要写入的位置。", true)) return;
  const i = Number(el("dest").value);
  if (rows[i] && !await ask("覆盖" + slotName(i) + "？", "此位置将改为导入的游戏进度。")) return;
  await storeAt(i, file, data.time, data.thumbnail); message("已导入至" + slotName(i) + "。");
});
el("battery-out").onclick = () => exclusive(() => {
  download(new Blob([core.getBattery()]), "林克的冒险.sav"); message("已导出 8 KiB 卡带记录。");
});
async function boot() {
  cartridge = await readCartridge(); showArchive(cartridge);
  batteryKey = "hyrule.battery." + cartridge.hash;
  let battery;
  try {
    battery = readBattery(batteryKey);
    savedBatteryValue = localStorage.getItem(batteryKey);
  } catch (e) { message(readable(e)); }
  resetToTitle(battery);
  el("screen-message").hidden = true;
  try {
    const slots = await Promise.all(rows.map((_, i) => readSlot(slotKey(i))));
    rows.splice(0, 3, ...slots);
  } catch (e) { message("浏览器未能读取即时存档。" + readable(e)); }
  renderSlots();
}
boot().catch(e => { el("screen-message").textContent = "载入失败 · " + readable(e); el("status").textContent = "载入失败"; });
