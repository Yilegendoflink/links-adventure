// Tiled keeps project-specific values in properties and object layers when it
// saves a map. Read those interoperable fields first so edits take effect.
export function normalizeRoom(map) {
  const field = Object.fromEntries(
    (map.properties ?? []).map((p) => [p.name, p.value]),
  );
  const visual = map.layers.find(
    (layer) => layer.type === "tilelayer" && layer.name === "room",
  );
  if (!visual || !Array.isArray(visual.data))
    throw new Error("地图缺少 room 图块图层");
  const collision = map.layers.find(
    (layer) => layer.type === "tilelayer" && layer.name === "solid",
  );
  const entityLayer = map.layers.find(
    (layer) => layer.type === "objectgroup" && layer.name === "entities",
  );
  const grouped = { actor: [], item: [], door: [] };
  for (const obj of entityLayer?.objects ?? []) {
    const type = obj.type || obj.class || obj.name;
    if (!Object.hasOwn(grouped, type)) continue;
    const attrs = Object.fromEntries(
      (obj.properties ?? []).map((p) => [p.name, p.value]),
    );
    grouped[type].push({ ...attrs, x: obj.x, y: obj.y });
  }
  return {
    ...map,
    group: field.group ?? map.group,
    slot: field.slot ?? map.slot,
    darkWithoutCandle: field.darkWithoutCandle ?? map.darkWithoutCandle ?? false,
    widthPx: map.width * map.tilewidth,
    heightPx: map.height * map.tileheight,
    data: visual.data,
    solid: collision ? collision.data.map((v) => Number(v !== 0)) : map.solid,
    exits: field.exits ? JSON.parse(field.exits) : map.exits,
    hazards: field.hazards ? JSON.parse(field.hazards) : map.hazards,
    strongActors: field.strongActors
      ? JSON.parse(field.strongActors)
      : (map.strongActors ?? []),
    actors: entityLayer ? grouped.actor : (map.actors ?? []),
    items: entityLayer ? grouped.item : (map.items ?? []),
    doors: entityLayer ? grouped.door : (map.doors ?? []),
  };
}
