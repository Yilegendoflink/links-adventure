import {recoverSpawn} from '../native/side.js';
import {spawnFeet} from '../native/side-physics.js';
import {CampaignStage} from '../paper/campaign-stage.js';

export async function createRoomRenderer({library, travel, profile, rooms, entry}) {
  const surface = document.createElement('canvas');
  document.createElement('div').append(surface);
  const stage = new CampaignStage(surface, library);
  stage.resize.disconnect();
  stage.renderer.setPixelRatio(1);
  const style = library.roomStyle(entry);
  const pixels = rooms.reduce((sum, room) => sum + room.widthPx * room.heightPx, 0);
  const scale = Math.min(2, Math.sqrt(64 * 1024 ** 2 / (4 * pixels)));
  await stage.prepare([
    library.catalog.hero.image,
    library.catalog.items.image,
    library.catalog.actors[style].image,
    entry.castle ? library.scenes.ending.sleepingLayer.image : null,
    ...new Set(rooms.map(room => room.atlas)),
  ]);

  function capture(target, room, side, options) {
    stage.draw({mode: 'side', travel, profile, context: room.context, side}, room, options);
    target.width = surface.width;
    target.height = surface.height;
    target.getContext('2d').drawImage(surface, 0, 0);
    return target;
  }

  return {
    atlas(room) {
      return capture(document.createElement('canvas'), room, room.side, {
        width: Math.round(room.widthPx * scale), height: Math.round(room.heightPx * scale), atlas: true,
        showHero: room.slot === entry.slot,
      });
    },
    game(target, room, {col, row}) {
      const focusX = (col + .5) * room.tilewidth;
      const overlapsActor = room.side.actors.some(actor =>
        actor.hostile && !actor.hidden && Math.abs(actor.x - focusX) < 18);
      const heroX = overlapsActor ? focusX + (focusX < 44 ? 34 : -34) : focusX;
      const hero = {...room.side.hero, x: Math.max(9, Math.min(room.widthPx - 9, heroX))};
      const side = {...room.side, hero};
      hero.y = spawnFeet(room, side, hero.x, (row + .5) * room.tileheight);
      recoverSpawn(side, room);
      capture(target, room, side, {width: 1088, height: 612, focusX});
    },
  };
}
