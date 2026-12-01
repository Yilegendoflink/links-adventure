const headings = {right:[1,0],left:[-1,0],up:[0,-1],down:[0,1]};
const palaces = {"west-hyrule":{52:1,53:2,54:3},"maze-island":{52:4},"east-hyrule":{52:5,53:6,54:7}};
// NES B1_879B / B2_879B: Palaces 1-6 only turn into stone when BOTH the crystal ($078D+Y) AND the palace treasure ($0785+Y) are obtained.
const palaceTreasures = [null, "candle", "glove", "raft", "boots", "flute", "cross"];
export function isPalaceSealed(profile, palaceId) {
  const treasure = palaceTreasures[palaceId];
  return Boolean(treasure && profile.clearedPalaces.includes(palaceId) && profile.inventory[treasure]);
}
const towns = {"west-hyrule":{45:1,47:2,48:3,49:3,50:4,51:4},"east-hyrule":{45:5,47:6,49:7,51:8}};
export const regionNames = {"west-hyrule":"西海拉鲁","east-hyrule":"东海拉鲁","death-mountain":"死亡之山","maze-island":"迷宫岛"};
export function createTravel(region="west-hyrule", x=23, y=22) {
  return {region,x,y,facing:"down",walk:null,clock:0,spawnIn:168,demons:[],seed:0x276d,modified:{},visit:null,button:false};
}
export function readLocations(map) {
  return map.layers.find(l=>l.type==="objectgroup").objects.map(obj=>({
    ...Object.fromEntries(obj.properties.map(p=>[p.name,p.value])),x:obj.x/16,y:obj.y/16
  }));
}
export function terrainAt(w,map,x,y) {
  if(x<0 || y<0 || x>=map.width || y>=map.height)return 11;
  return w.modified[w.region+"/"+x+"/"+y] ?? map.terrain[y*map.width+x]-1;
}
export function destination(region,loc) {
  const palaceId=palaces[region]?.[loc.slot]??0;
  const kind=loc.world>>2;
  const group=kind===0?region:kind<3?"towns":kind===3?"palaces-1-2-5":kind===4?"palaces-3-4-6":"great-palace";
  return {group,slot:loc.room,page:loc.entryPage,fromRight:Boolean(loc.entryPage&1),castle:region==="west-hyrule"&&loc.slot===0,
    townId:(towns[region]?.[loc.slot]??1)-1,palaceId,areaSlot:loc.slot};
}
function visible(w,loc) {return !loc.reveal || Object.hasOwn(w.modified,w.region+"/"+loc.x+"/"+loc.y);}
export function returnToMap(w,maps,direction,context,exitIndex) {
  const locations=maps[w.region].locations, origin=locations.find(l=>l.slot===context.areaSlot);
  if(origin) {
    // $CB59 subtracts the entrance selector; $CF73 adds the low bits of the room exit.
    const slot=origin.slot-origin.entrance+exitIndex;
    const town=terrainAt(w,maps[w.region],origin.x,origin.y)===0;
    const target=locations.find(l=>l.slot===slot && l.world===origin.world &&
      l.slot-l.entrance===origin.slot-origin.entrance && visible(w,l) &&
      (!town || terrainAt(w,maps[w.region],l.x,l.y)===0))??origin;
    w.x=target.x;w.y=target.y;
    if(origin.through && Number.isInteger(exitIndex) && (direction==="left" || direction==="right")){
      const enteredFromRight=w.facing==="left" || w.facing==="up";
      const backtracking=direction===(enteredFromRight?"right":"left");
      const d=headings[w.facing], sign=backtracking?-1:1, nx=w.x+d[0]*sign,ny=w.y+d[1]*sign;
      if(terrainAt(w,maps[w.region],nx,ny)<11){w.x=nx;w.y=ny;}
    }
  }
  w.demons=[];w.walk=null;w.spawnIn=168;w.visit=null;
}
function warp(w,maps,region,slot){
  const to=maps[region].locations.find(l=>l.slot===slot);
  w.region=region;w.x=to.x;w.y=to.y;w.walk=null;w.demons=[];w.spawnIn=168;
}
function enterLocation(w,maps,loc,profile){
  const r=w.region;
  if(loc.slot===41 && (r==="west-hyrule"||r==="east-hyrule")){
    if(!profile.inventory.raft)return {type:"notice",text:"渡海需要木筏。"};
    warp(w,maps,r==="west-hyrule"?"east-hyrule":"west-hyrule",41);return {type:"travel"};
  }
  if((loc.slot===42 || loc.slot===43) && (r==="west-hyrule"||r==="death-mountain")){
    warp(w,maps,r==="west-hyrule"?"death-mountain":"west-hyrule",loc.slot);return {type:"travel"};
  }
  if(loc.slot===40 && (r==="east-hyrule"||r==="maze-island")){
    warp(w,maps,r==="east-hyrule"?"maze-island":"east-hyrule",40);return {type:"travel"};
  }
  const to=destination(r,loc);
  if(to.palaceId===7 && profile.clearedPalaces.length<6)return {type:"notice",text:"六座宫殿的水晶封印尚未解除。"};
  if(to.palaceId && isPalaceSealed(profile, to.palaceId))return {type:"notice",text:"这座宫殿已经化为磐石。"};
  if(loc.through)to.fromRight=w.facing==="left" || w.facing==="up";
  w.visit=to;return {type:"enter",to};
}
// PRG0 $8229–$8274: four attempts per wave, one skipped, at most eight live icons.
function advanceRandom(w) {
  const bytes=w.random??=[0xa5,0x87,0x31,0x03,0x92,0xf0,0x11,0,1];
  let carry=((bytes[0]^bytes[1])>>1)&1;
  for(let i=0;i<bytes.length;i++){const next=bytes[i]&1;bytes[i]=(bytes[i]>>1)|(carry<<7);carry=next;}
  return bytes;
}
function growWave(w,p,tile,rules,rng) {
  if(w.region==="west-hyrule" && w.y<30 && !w.walk)return;
  const g=rules.terrain.indexOf(tile);if(g<1)return;
  let t=g*4-1;while(t>0 && rng[0]<rules.thresholds[t])t--;
  const start=(t&3)*4+3,offset=rules.placement[g]*4+3;
  const types=["","weak","strong","fairy"];
  for(let i=0;i<4 && w.demons.length<8;i++){
    if(3-i===(rng[1]&3))continue;
    const point=rules.offsets[(offset-i)&7];
    w.demons.push({x:p.x+((point&15)-8)*16,y:p.y+((point>>4)-7)*16,
      ttl:rules.lifetime[g]*21,kind:types[rules.kinds[(start-i)&15]],spawnTerrain:tile,vx:0,vy:0});
  }
  w.spawnIn=rules.reload[g]*21;
}
function advanceDemon(d,w,p,rng,index){
  const dx=p.x-d.x,dy=p.y-d.y;
  if(!(w.clock&15)){
    d.vx=0;d.vy=0;
    if(d.kind!=="fairy" && (w.clock&255)>=64 && Math.abs(dy)<16)d.vx=Math.sign(dx);
    else if(d.kind!=="fairy" && (w.clock&255)>=64 && Math.abs(dx)<16)d.vy=Math.sign(dy);
    else if(rng[0]&4)d.vx=(rng[index%9]&128)?-1:1;
    else d.vy=(rng[index%9]&128)?-1:1;
  }
  d.x+=d.vx??0;d.y+=d.vy??0;d.ttl--;
  const screenX=d.x-(p.x-128),screenY=d.y-(p.y-112);
  if(screenX<0||screenX>=248||screenY<0||screenY>=248)d.ttl=0;
  return d.x-p.x>=-6 && d.x-p.x<6 && d.y-p.y>=-12 && d.y-p.y<6;
}
export function travelPosition(w) {
  if(!w.walk)return {x:w.x*16+8,y:w.y*16+8};
  const f=w.walk.t/w.walk.duration;
  return {x:(w.x+w.walk.dx*f)*16+8,y:(w.y+w.walk.dy*f)*16+8};
}
// Black icons can follow Link onto a road. Its cartridge room is a supply
// stop; use the pursuing wave's field for combat and keep the road as the return tile.
function battleTerrain(tile,demon,w,map,fieldTiles) {
  if(tile!==9||demon.kind==='fairy')return tile;
  const isField=id=>id>=4&&fieldTiles.includes(id);
  if(isField(demon.spawnTerrain))return demon.spawnTerrain;
  // Icons from older saves have no spawn terrain. Pick the nearest local field.
  let best=Infinity,field=5;
  for(let y=0;y<map.height;y++)for(let x=0;x<map.width;x++){
    const distance=Math.abs(w.x-x)+Math.abs(w.y-y);
    if(distance>=best)continue;
    const id=terrainAt(w,map,x,y);
    if(isField(id)){field=id;best=distance;}
  }
  return field;
}
export function stepWorld(w,maps,manifest,profile,input) {
  const map=maps[w.region];w.clock++;
  if(w.region==="east-hyrule" && w.modified["east-hyrule/61/51"]===5) w.modified["east-hyrule/61/51"]=0;
  const tile=terrainAt(w,map,w.x,w.y),position=travelPosition(w);
  const use=input.b&&!w.button;w.button=!!input.b;
  if(!w.walk && use) {
    const [dx,dy]=headings[w.facing],nx=w.x+dx,ny=w.y+dy;
    const next=terrainAt(w,map,nx,ny), key=w.region+"/"+nx+"/"+ny;
    if(next===14 && profile.inventory.hammer || next===15 && profile.inventory.flute) {w.modified[key]=4;return {type:"travel"};}
    for(const loc of map.locations.filter(l=>l.reveal && profile.inventory[l.reveal])) {
      if((loc.x===nx&&loc.y===ny)||(loc.reveal==="flute"&&loc.x===w.x&&loc.y===w.y)){
        w.modified[w.region+"/"+loc.x+"/"+loc.y]=loc.reveal==="hammer"?0:2;return {type:"travel"};
      }
    }
    if(next===6 && profile.inventory.hammer) {w.modified[key]=5;return {type:"travel"};}
  }
  const rng=advanceRandom(w);
  const contactX=Math.floor(position.x/16),contactY=Math.floor(position.y/16);
  const contactTile=terrainAt(w,map,contactX,contactY);
  for(const [index,demon] of w.demons.entries()) {
    if(advanceDemon(demon,w,position,rng,index) && contactTile>=4 && contactTile<=10) {
      if((contactX!==w.x||contactY!==w.y)&&map.locations.some(l=>l.x===contactX&&l.y===contactY&&visible(w,l)))continue;
      w.x=contactX;w.y=contactY;
      w.demons=[];w.walk=null;
      const field=battleTerrain(contactTile,demon,w,map,manifest.wave.terrain);
      const tables=manifest.encounters[w.region],code=tables.rooms[(field-4)*2+(w.y>=tables.frontier?1:0)];
      const to={group:w.region,slot:code&63,page:code>>6,areaSlot:-1,strong:demon.kind==="strong",fairyEncounter:demon.kind==="fairy",townId:0,palaceId:0};
      w.visit=to;return {type:"enter",to};
    }
  }
  w.demons=w.demons.filter(d=>d.ttl>0);
  if(--w.spawnIn<=0)growWave(w,position,tile,manifest.wave,rng);
  if(w.walk) {
    if(++w.walk.t<w.walk.duration)return;
    w.x+=w.walk.dx;w.y+=w.walk.dy;w.walk=null;
    const loc=map.locations.findLast(l=>l.x===w.x&&l.y===w.y&&visible(w,l));
    if(loc)return enterLocation(w,maps,loc,profile);
  }
  const dir=Object.keys(headings).find(key=>input[key]);
  if(!dir)return;
  w.facing=dir;
  const [dx,dy]=headings[dir],to=terrainAt(w,map,w.x+dx,w.y+dy);
  const rule=map.terrainRules[to];
  if(rule?.walkable || (rule?.requires && profile.inventory[rule.requires]))w.walk={dx,dy,t:0,duration:to===7?32:16};
}
