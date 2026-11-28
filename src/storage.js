const NAME = "hyrule-cartridge-v1";
let opening;
function open() {
  if (!opening) opening = new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("slots");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { opening = undefined; reject(req.error); };
  });
  return opening;
}
async function transact(mode, operation) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("slots", mode);
    const req = operation(tx.objectStore("slots"));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = tx.onerror = () => reject(tx.error || new Error("存档数据库写入失败"));
  });
}
export const readSlot = key => transact("readonly", store => store.get(key));
export async function changeSlot(key, previous, next) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("slots", "readwrite");
    const store = tx.objectStore("slots");
    const req = store.get(key);
    let conflict = false;
    req.onsuccess = () => {
      const version = r => r?.revision ?? r?.time ?? null;
      if (version(req.result) !== version(previous)) {
        conflict = true;
        tx.abort();
      } else if (next) {
        store.put(next, key);
      } else {
        store.delete(key);
      }
    };
    tx.oncomplete = resolve;
    tx.onabort = tx.onerror = () => reject(conflict
      ? new Error("另一页面已更新此存档，列表已刷新，请重新选择。")
      : tx.error || new Error("存档数据库写入失败"));
  });
}

export async function packSave(snapshot, thumbnail, rom) {
  const payload = { format: "hyrule.snapshot", version: 1, rom, time: Date.now(), thumbnail, snapshot };
  return new Response(new Blob([JSON.stringify(payload)]).stream().pipeThrough(new CompressionStream("gzip"))).blob();
}
export async function unpackSave(blob, rom) {
  if (blob.size > 8 * 1024 * 1024) throw new Error("存档文件过大");
  const stream = blob.stream().pipeThrough(new DecompressionStream("gzip"));
  const reader = stream.getReader(), chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 16 * 1024 * 1024) { await reader.cancel(); throw new Error("存档解压后过大"); }
    chunks.push(value);
  }
  const data = JSON.parse(await new Blob(chunks).text());
  if (data.format !== "hyrule.snapshot" || data.version !== 1 || data.rom !== rom || !data.snapshot ||
    !Number.isSafeInteger(data.time) || typeof data.thumbnail !== "string" || data.thumbnail.length > 160000 ||
    !/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(data.thumbnail)) throw new Error("存档格式或卡带版本不匹配");
  return data;
}
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
export function readBattery(key) {
  const saved = localStorage.getItem(key);
  if (!saved) return;
  const raw = atob(saved);
  if (raw.length !== 8192) throw new Error("本地卡带记录长度异常");
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
export function writeBattery(key, bytes) {
  const encoded = btoa(String.fromCharCode(...bytes));
  localStorage.setItem(key, encoded);
  return encoded;
}
