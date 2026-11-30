import {roomName, tileKind} from './data.js';
import {arrangeRooms, verticalPort} from './layout.js';

const markerColors = {enemy: '#ff907b', spawn: '#96bbff', item: '#fbce66', fixture: '#90e4c8'};
const tileColors = {'实心结构': '#536779', '可破坏砖': '#927b80', '坠落石块': '#e0a572', '熔岩': '#b7594b'};
export function createAtlas(canvas, rooms, entry, onSelect) {
  const ctx = canvas.getContext('2d');
  const sorted = arrangeRooms(rooms, entry);
  const bySlot = new Map(sorted.map(room => [room.slot, room]));
  const bounds = {
    w: Math.max(...sorted.map(r => r.x + r.widthPx)),
    h: Math.max(...sorted.map(r => r.y + r.heightPx)),
  };
  let w, h, dpr, scale, fitScale, x, y, selection, view;
  const frames = new Map();
  let layers = new Set(Object.keys(markerColors));
  const fingers = new Map();
  let moved = false;

  function port(room, exit) {
    const {direction, page} = exit;
    const vertical = direction === 1 || direction === 2;
    return [
      room.x + (vertical ? verticalPort(room, direction, page) : direction === 0 ? 0 : room.widthPx),
      room.y + (vertical ? direction === 1 ? room.heightPx : 0 : room.heightPx / 2),
    ];
  }

  const connections = sorted.flatMap(room => room.exits.flatMap(exit => {
    const to = bySlot.get(exit.target);
    if (!to) return [];
    const reverse = to.exits.find(other => other.target === room.slot && other.direction === 3 - exit.direction);
    if (reverse && room.slot > to.slot) return [];
    const vertical = exit.direction === 1 || exit.direction === 2;
    return [{
      a: port(room, exit),
      b: port(to, reverse ?? {direction: 3 - exit.direction, page: exit.page}),
      vertical,
      shaft: vertical && !room.lifts.some(a => exit.direction === 1 ? a.down : a.up)
        && !to.lifts.some(a => exit.direction === 1 ? a.up : a.down),
      twoWay: Boolean(reverse),
    }];
  }));

  function drawLink({a, b, vertical, shaft, twoWay}) {
    const ax = x + a[0] * scale, ay = y + a[1] * scale;
    const bx = x + b[0] * scale, by = y + b[1] * scale;
    const middle = vertical ? (ay + by) / 2 : (ax + bx) / 2;
    const elbows = vertical ? [[ax, middle], [bx, middle]] : [[middle, ay], [middle, by]];
    ctx.strokeStyle = shaft ? '#dbae80' : vertical ? '#78bbb0' : '#72879a';
    ctx.lineWidth = 1.5;
    ctx.setLineDash(vertical ? [5, 4] : []);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    for (const p of elbows) ctx.lineTo(...p);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!twoWay) {
      const [ex, ey] = elbows[1];
      const angle = Math.atan2(by - ey, bx - ex);
      ctx.beginPath();
      ctx.moveTo(bx - 7 * Math.cos(angle - .55), by - 7 * Math.sin(angle - .55));
      ctx.lineTo(bx, by);
      ctx.lineTo(bx - 7 * Math.cos(angle + .55), by - 7 * Math.sin(angle + .55));
      ctx.stroke();
    }
  }

  function diamond(cx, cy, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius);
    ctx.lineTo(cx + radius, cy);
    ctx.lineTo(cx, cy + radius);
    ctx.lineTo(cx - radius, cy);
    ctx.closePath();
    ctx.fill();
  }

  function draw() {
    if (!w || !h) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    connections.forEach(drawLink);
    const markerSize = Math.max(1.1, Math.min(5, scale * 25));
    for (const room of sorted) {
      const left = x + room.x * scale, top = y + room.y * scale;
      const rw = room.widthPx * scale, rh = room.heightPx * scale;
      if (left + rw < 0 || left > w || top + rh < -20 || top > h + 20) continue;
      const selected = selection?.slot === room.slot;
      const tw = room.tilewidth * scale, th = room.tileheight * scale;
      const frame = frames.get(room.slot);
      if (frame) {
        ctx.drawImage(frame, left, top, rw, rh);
      } else {
        ctx.fillStyle = '#2f4355';
        ctx.fillRect(left, top, rw, rh);
        for (const [i, gid] of room.data.entries()) {
          const kind = tileKind(room, i);
          const rendered = tileColors[kind] ?? (gid === 65 || gid === 67 ? null : '#3d5366');
          if (!rendered) continue;
          ctx.fillStyle = rendered;
          ctx.fillRect(left + (i % room.width) * tw, top + Math.floor(i / room.width) * th, tw + .22, th + .22);
        }
      }
      if (tw >= 9) {
        ctx.strokeStyle = '#9aa9bb36';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let col = 1; col < room.width; col++) {
          ctx.moveTo(left + col * tw, top);
          ctx.lineTo(left + col * tw, top + rh);
        }
        for (let row = 1; row < room.height; row++) {
          ctx.moveTo(left, top + row * th);
          ctx.lineTo(left + rw, top + row * th);
        }
        ctx.stroke();
      }
      for (let page = 1; page < Math.ceil(room.widthPx / 256); page++) {
        ctx.strokeStyle = '#a7b9c987';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(left + page * 256 * scale, top);
        ctx.lineTo(left + page * 256 * scale, top + rh);
        ctx.stroke();
      }
      ctx.strokeStyle = selected ? '#e8dd8d' : '#728a9b';
      ctx.lineWidth = selected ? 1.5 : 1;
      ctx.strokeRect(left, top, rw, rh);
      ctx.fillStyle = selected ? '#f5e7a3' : '#d2e1ed';
      const compact = rh < 12;
      ctx.font = `600 ${compact ? 9 : 12}px Consolas, monospace`;
      const title = roomName(room.slot) + (room.slot === entry.slot && !compact && w >= 480 ? ' 入口' : '');
      ctx.fillText(title, left, top - (compact ? 3 : 7));
      for (const layer of layers) {
        for (const pin of room.facts[layer]) {
          if (pin.marker === false) continue;
          diamond(left + (pin.x + 8) * scale, top + (pin.y + 8) * scale, markerSize, markerColors[layer]);
        }
      }
      if (layers.has('item')) {
        ctx.strokeStyle = markerColors.item;
        ctx.lineWidth = 1;
        const radius = markerSize + Math.max(.8, markerSize * .4);
        for (const pin of room.facts.drop) {
          ctx.beginPath();
          ctx.arc(left + (pin.x + 8) * scale, top + (pin.y + 8) * scale, radius, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      for (const anchor of view.values()) {
        if (anchor.slot !== room.slot) continue;
        const cx = left + (anchor.col + .5) * tw, cy = top + (anchor.row + .5) * th;
        diamond(cx, cy, 7, '#152334');
        diamond(cx, cy, 5, anchor.color);
        if (tw >= 12) {
          ctx.font = '12px system-ui, sans-serif';
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#152334';
          ctx.strokeText(anchor.label, cx + 9, cy + 4);
          ctx.fillStyle = anchor.color;
          ctx.fillText(anchor.label, cx + 9, cy + 4);
        }
      }
      if (selected) {
        ctx.strokeStyle = '#fff1a4';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(left + selection.col * tw, top + selection.row * th, Math.max(tw, 4), Math.max(th, 4));
      }
    }
    document.querySelector('#zoom-level').value = Math.round(scale / fitScale * 100) + '%';
  }

  function fit() {
    scale = fitScale;
    x = (w - bounds.w * scale) / 2;
    y = (h - bounds.h * scale) / 2 - 7;
    draw();
  }

  function resize() {
    const oldX = w ? (w / 2 - x) / scale : 0, oldY = h ? (h / 2 - y) / scale : 0;
    const ratio = scale / fitScale;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    dpr = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    fitScale = Math.min(Math.max(1, w - 42) / bounds.w, Math.max(1, h - 90) / bounds.h);
    if (!Number.isFinite(ratio) || ratio === 1) return fit();
    scale = fitScale * ratio;
    x = w / 2 - oldX * scale;
    y = h / 2 - oldY * scale;
    draw();
  }

  function zoom(factor, cx = w / 2, cy = h / 2) {
    const next = Math.max(fitScale * .65, Math.min(4, scale * factor));
    x = cx - (cx - x) * next / scale;
    y = cy - (cy - y) * next / scale;
    scale = next;
    draw();
  }

  function locate(coord, roomOverview = false) {
    const room = bySlot.get(coord.slot);
    const margin = w < 620 ? 24 : 92;
    const worldX = room.x + (roomOverview ? room.widthPx / 2 : (coord.col + .5) * room.tilewidth);
    const worldY = room.y + (roomOverview ? room.heightPx / 2 : (coord.row + .5) * room.tileheight);
    scale = roomOverview ? Math.min(1, (w - margin) / room.widthPx) : Math.max(scale, Math.min(1.35, w / 500));
    x = w / 2 - worldX * scale;
    y = h / 2 - worldY * scale;
    draw();
  }

  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    zoom(Math.exp(Math.max(-400, Math.min(400, -event.deltaY)) * .002), ...point(event));
  }, {passive: false});
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    if (!fingers.size) moved = false;
    else moved = true;
    fingers.set(event.pointerId, point(event));
    canvas.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', event => {
    const prev = fingers.get(event.pointerId);
    if (!prev) return;
    const next = point(event), dx = next[0] - prev[0], dy = next[1] - prev[1];
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      x += dx / 2;
      y += dy / 2;
      const distance = p => Math.hypot(p[0] - other[0], p[1] - other[1]);
      zoom(distance(next) / Math.max(1, distance(prev)), (next[0] + other[0]) / 2, (next[1] + other[1]) / 2);
    } else {
      x += dx;
      y += dy;
      draw();
    }
    fingers.set(event.pointerId, next);
  });
  function stop(event) {
    if (!fingers.delete(event.pointerId)) return;
    if (!fingers.size) canvas.classList.remove('dragging');
  }
  canvas.addEventListener('pointercancel', stop);
  canvas.addEventListener('lostpointercapture', stop);
  canvas.addEventListener('pointerup', event => {
    if (!fingers.has(event.pointerId)) return;
    stop(event);
    canvas.focus({preventScroll: true});
    if (moved) return;
    const [cx, cy] = point(event);
    const worldX = (cx - x) / scale, worldY = (cy - y) / scale;
    const room = sorted.find(r => worldX >= r.x && worldX < r.x + r.widthPx && worldY >= r.y && worldY < r.y + r.heightPx);
    if (room) onSelect({slot: room.slot, col: Math.floor((worldX - room.x) / room.tilewidth), row: Math.floor((worldY - room.y) / room.tileheight)});
  });
  canvas.addEventListener('keydown', event => {
    const step = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[event.key];
    if (!step || !selection) return;
    event.preventDefault();
    const room = bySlot.get(selection.slot);
    const col = Math.max(0, Math.min(room.width - 1, selection.col + step[0]));
    const row = Math.max(0, Math.min(room.height - 1, selection.row + step[1]));
    onSelect({slot: room.slot, col, row});
  });
  new ResizeObserver(resize).observe(canvas);
  return {
    draw, fit, zoom, locate, resize,
    setFrame(slot, frame) {frames.set(slot, frame); draw();},
    show(newSelection, anchors) {selection = newSelection; view = anchors; draw();},
    setLayers(visible) {layers = new Set(visible); draw();},
  };
}
