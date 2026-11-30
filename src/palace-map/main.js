import './style.css';
import {createAtlas} from './atlas.js';
import {directions, loadPalace, roomName, tileKind} from './data.js';
import {palaceLabel, palaceLocations} from './locations.js';

const find = id => document.getElementById(id);
const make = (tag, value) => Object.assign(document.createElement(tag), {textContent: value});
const anchorKey = ({slot, col, row}) => `${slot}/${col}/${row}`;
const palaceLink = id => `?palace=${id}`;
const sections = [
  ['enemy', '预置敌人'],
  ['spawn', '生成与刷新'],
  ['item', '房间内道具'],
  ['drop', '击败后掉落'],
  ['fixture', '机关'],
];

async function init() {
  const requested = new URL(location.href).searchParams.get('palace');
  const id = palaceLocations.find(item => String(item.id) === requested)?.id ?? 1;
  const picker = find('palace');
  picker.replaceChildren(...palaceLocations.map(item => new Option(palaceLabel(item), item.id)));
  picker.value = id;
  picker.addEventListener('change', () => location.assign(palaceLink(picker.value)));
  const map = await loadPalace(id);
  const {entry, entrance, palace, geography, rooms} = map;
  const format = `palace-${id}-anchors.v1`;
  document.title = find('page-title').textContent = palaceLabel(palace) + '地图';
  find('geography-rows').replaceChildren(...geography.map(item => {
    const tr = document.createElement('tr');
    const heading = document.createElement('th');
    heading.scope = 'row';
    const link = make('a', palaceLabel(item));
    link.href = palaceLink(item.id);
    if (item.id === id) link.setAttribute('aria-current', 'page');
    heading.append(link);
    tr.append(heading, make('td', `${item.regionName} (${item.entrance.x}, ${item.entrance.y})`),
      make('td', item.terrain), make('td', item.reward));
    return tr;
  }));
  find('geography').hidden = false;
  const bySlot = new Map(rooms.map(room => [room.slot, room]));
  let anchors = new Map();
  let selected, activeRoom;
  find('workspace').hidden = false;
  const atlas = createAtlas(find('map'), rooms, entry, select);

  function validateAnchors(value) {
    if (value?.format !== format || !Array.isArray(value.anchors)) throw Error('请选择当前宫殿导出的锚点文件。');
    for (const anchor of value.anchors) {
      const room = bySlot.get(anchor?.slot);
      if (!room || !Number.isInteger(anchor.col) || !Number.isInteger(anchor.row)
        || anchor.col < 0 || anchor.col >= room.width || anchor.row < 0 || anchor.row >= room.height
        || typeof anchor.label !== 'string' || !anchor.label.trim() || anchor.label.length > 48
        || typeof anchor.color !== 'string' || !/^#[a-f0-9]{6}$/i.test(anchor.color)) {
        throw Error('锚点包含无效坐标、名称或颜色。');
      }
    }
    return value.anchors;
  }
  function saveAnchors(next, message) {
    try {
      localStorage.setItem(format, JSON.stringify({format, anchors: [...next.values()]}));
    } catch {
      message = '浏览器存储写入失败，锚点暂存于此页面。请导出 JSON。';
    }
    anchors = next;
    renderAnchors();
    showSelectedAnchor();
    atlas.show(selected, anchors);
    find('anchor-status').textContent = message;
  }
  try {
    const stored = localStorage.getItem(format);
    if (stored) anchors = new Map(validateAnchors(JSON.parse(stored)).map(a => [anchorKey(a), a]));
  } catch {
    find('anchor-status').textContent = '浏览器中的锚点无法读取。可从 JSON 导入。';
  }

  function showSelectedAnchor() {
    const key = anchorKey(selected), anchor = anchors.get(key);
    find('anchor-label').value = anchor?.label ?? '';
    if (anchor) find('anchor-color').value = anchor.color;
    find('remove-anchor').hidden = !anchor;
    find('save-anchor').textContent = anchor ? '更新锚点' : '保存锚点';
    find('anchors').value = anchors.has(key) ? key : '';
  }

  function renderAnchors() {
    const picker = find('anchors');
    picker.replaceChildren(new Option('定位锚点…', ''), ...[...anchors.entries()].map(([key, a]) =>
      new Option(`${roomName(a.slot)} (${a.col}, ${a.row})  ${a.label}`, key)));
    picker.hidden = !anchors.size;
    find('anchor-count').textContent = anchors.size ? `${anchors.size} 个` : '';
    find('export-anchors').disabled = !anchors.size;
  }

  function pointInRoom(room, px, py) {
    return {
      slot: room.slot,
      col: Math.max(0, Math.min(room.width - 1, Math.floor(px / room.tilewidth))),
      row: Math.max(0, Math.min(room.height - 1, Math.floor(py / room.tileheight))),
    };
  }

  function locateRoom(slot, page = 0) {
    const room = bySlot.get(slot);
    const coord = pointInRoom(room, page * 256 + 128, 96);
    select(coord);
    atlas.locate(coord, true);
  }

  function renderRoom(room) {
    find('room').value = room.slot;
    find('room-file').href = room.url;
    find('entities').replaceChildren(...sections.map(([key, label]) => {
      const pins = room.facts[key];
      const group = document.createElement('details');
      group.open = pins.length > 0;
      group.append(make('summary', `${label} ${pins.length}`));
      if (!pins.length) group.append(make('p', '无'));
      for (const pin of pins) {
        const button = make('button', pin.name);
        button.className = 'entity';
        button.append(make('small', `${key === 'drop' ? '来源 ' : ''}${pin.x}, ${pin.y}`));
        if (pin.detail) button.append(make('span', pin.detail));
        button.addEventListener('click', () => {
          const coord = pointInRoom(room, pin.x, pin.y);
          select(coord);
          atlas.locate(coord);
        });
        group.append(button);
      }
      return group;
    }));
    find('exits').replaceChildren(...room.exits.map(exit => {
      const direction = directions[exit.direction];
      if (exit.target === null) return make('span', `${direction} · 外部`);
      const button = make('button', `${direction} · ${roomName(exit.target)} / 屏 ${exit.page + 1}`);
      button.addEventListener('click', () => locateRoom(exit.target, exit.page));
      return button;
    }));
  }

  function select(coord) {
    selected = coord;
    const room = bySlot.get(coord.slot);
    if (activeRoom !== room) renderRoom(room);
    activeRoom = room;
    const {col, row} = coord;
    const px = col * room.tilewidth, py = row * room.tileheight;
    const screen = Math.floor(px / 256);
    const index = row * room.width + col;
    const facts = [
      ['房间 / 屏', `${roomName(room.slot)} / ${screen + 1}`],
      ['图块 (列, 行)', `(${col}, ${row})`],
      ['房间像素 (x, y)', `(${px}, ${py})`],
      ['屏内像素 (x, y)', `(${px % 256}, ${py})`],
      ['地形 / GID', `${tileKind(room, index)} / ${room.data[index]}`],
    ];
    find('coordinates').replaceChildren(...facts.flatMap(([label, value]) => [make('dt', label), make('dd', value)]));
    find('position').textContent = `${roomName(room.slot)}  ·  屏 ${screen + 1}  ·  (${col}, ${row})`;
    showSelectedAnchor();
    atlas.show(selected, anchors);
  }

  const pages = rooms.reduce((sum, r) => sum + Math.ceil(r.widthPx / 256), 0);
  find('summary').textContent = `${rooms.length} 个房间  /  ${pages} 个屏块  /  ${palace.regionName} (${entrance.x}, ${entrance.y})`;
  find('room').replaceChildren(...rooms.map(room => new Option(
    roomName(room.slot) + (room.slot === entry.slot ? ' · 入口' : ''), room.slot)));
  find('room').addEventListener('change', event => locateRoom(Number(event.target.value)));
  find('zoom-in').addEventListener('click', () => atlas.zoom(1.4));
  find('zoom-out').addEventListener('click', () => atlas.zoom(1 / 1.4));
  find('fit').addEventListener('click', () => atlas.fit());
  document.querySelector('.layers').addEventListener('change', () =>
    atlas.setLayers([...document.querySelectorAll('.layers input:checked')].map(input => input.value)));

  find('anchor-form').addEventListener('submit', event => {
    event.preventDefault();
    const label = find('anchor-label').value.trim();
    if (!label) {
      find('anchor-status').textContent = '请输入锚点名称。';
      find('anchor-label').focus();
      return;
    }
    const anchor = {...selected, label, color: find('anchor-color').value};
    const next = new Map(anchors).set(anchorKey(anchor), anchor);
    saveAnchors(next, `已保存「${label}」。`);
  });
  find('remove-anchor').addEventListener('click', () => {
    const next = new Map(anchors);
    next.delete(anchorKey(selected));
    saveAnchors(next, '已删除当前锚点。');
  });
  find('anchors').addEventListener('change', event => {
    const anchor = anchors.get(event.target.value);
    if (!anchor) return;
    select(anchor);
    atlas.locate(anchor);
  });
  find('export-anchors').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({format, anchors: [...anchors.values()]}, null, 2) + '\n'], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `palace-${id}-anchors.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  find('import-anchors').addEventListener('click', () => find('anchor-file').click());
  find('anchor-file').addEventListener('change', async event => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    try {
      const imported = validateAnchors(JSON.parse(await file.text()));
      const next = new Map(anchors);
      for (const anchor of imported) next.set(anchorKey(anchor), anchor);
      saveAnchors(next, `已合并 ${imported.length} 个锚点。同一图块使用导入记录。`);
    } catch (error) {
      find('anchor-status').textContent = `导入失败。 ${error.message}`;
    }
  });

  renderAnchors();
  select(pointInRoom(bySlot.get(entry.slot), entry.page * 256 + 16, 144));
  atlas.resize();

  const status = find('render-status');
  status.textContent = '正在准备 3D 布景…';
  try {
    const {createRoomRenderer} = await import('./render.js');
    const renderer = await createRoomRenderer(map);
    const cameraButton = find('game-camera');
    cameraButton.disabled = false;
    cameraButton.addEventListener('click', () => {
      const room = bySlot.get(selected.slot);
      const screen = Math.floor(selected.col * room.tilewidth / 256) + 1;
      const canvas = find('shot-canvas');
      const message = find('shot-status');
      find('game-shot-title').textContent = `${palace.name} · ${roomName(room.slot)} · 屏 ${screen} · 3D 游戏镜头`;
      find('game-shot').showModal();
      try {
        renderer.game(canvas, room, selected);
        canvas.hidden = false;
        message.hidden = true;
      } catch {
        canvas.hidden = true;
        message.hidden = false;
        message.textContent = '当前浏览器无法渲染游戏镜头。';
      }
    });
    for (const [i, room] of rooms.entries()) {
      status.textContent = `正在渲染 3D 房间 ${i + 1} / ${rooms.length}`;
      await new Promise(requestAnimationFrame);
      atlas.setFrame(room.slot, renderer.atlas(room));
    }
    status.textContent = `3D 已渲染 ${rooms.length} / ${rooms.length} 个房间`;
  } catch (error) {
    console.error(error);
    status.textContent = '3D 渲染失败。当前可用结构图。';
  }
}

init().catch(error => {
  find('summary').textContent = `地图无法加载。 ${error.message}`;
});
