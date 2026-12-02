const encounterThemes=['desert','grassland','forest','swamp','graveyard','road','lava'];
export function encounterArtSlot(theme,group,manifest){
  const index=encounterThemes.indexOf(theme);
  return index<0?null:manifest.encounters[group].rooms[index*2]&63;
}

// Several west-region slots reuse the north hall's tile stream. For encounters
// in those slots, use the original terrain-specific art on the actual floor.
export function aliasesHallArt(room){
  return room.group==='west-hyrule'&&room.data[0]===140&&room.data.includes(202)&&room.data.includes(193);
}
export function fitEncounterArt(room,reference){
  const {width,height}=room,data=new Array(width*height);
  function floor(r,col){
    for(let y=r.height-1;y>0;y--)if(r.solid[y*r.width+col]&&!r.solid[(y-1)*r.width+col])return y;
    return r.height;
  }
  for(let x=0;x<width;x++){
    const rx=x%reference.width,ground=floor(room,x),other=floor(reference,rx);
    for(let y=0;y<height;y++){
      const i=y*width+x,ry=y-ground+other,j=ry*reference.width+rx;
      if(room.solid[i])data[i]=reference.solid[j]?reference.data[j]:reference.data[(reference.height-1)*reference.width+rx];
      else data[i]=ry>=0&&ry<reference.height&&!reference.solid[j]?reference.data[j]:65;
    }
  }
  return {...room,data,tilesets:reference.tilesets,atlas:reference.atlas,backgroundcolor:reference.backgroundcolor};
}

export function battlefieldTheme(room,context,manifest,terrain){
  // Room numbers are local to a group. Slot zero also names bridges and palace entrances.
  if(room.group==='west-hyrule' && room.slot===0 && context.areaSlot!==-1)return 'north-castle';
  if(context.palaceId)return 'palace';
  if(room.group.includes('town')){
    if(room.slot>=36&&room.slot<=43)return 'cellar';
    return room.slot===60||room.slot<25?'town':'house';
  }
  const codes=manifest.encounters[room.group]?.rooms??[];
  const index=codes.findIndex(code=>(code&63)===room.slot);
  if(index>=0&&(context.areaSlot===-1||!room.darkWithoutCandle))return encounterThemes[Math.floor(index/2)];
  if(room.darkWithoutCandle)return 'cave';
  if(room.hazards?.water>1&&room.data?.includes(room.hazards.water)&&room.backgroundcolor==='#53aeff')return 'river';
  if(terrain>=4&&terrain<=10)return encounterThemes[terrain-4];
  // Extra layouts between the encounter pairs include fixed battles and
  // unused cartridge slots, some of which carry the throne-room tile sheet.
  if(room.slot>=29){
    for(let i=codes.length-2;i>=0;i-=2){
      if(room.slot>=(codes[i]&63))return encounterThemes[i/2];
    }
  }
  return room.backgroundcolor==='#000000'?'forest':'grassland';
}

export const outdoorColors={
  river:{sky:'#bacfc7',earth:'#a38563',edge:'#d5b888'},
  desert:{sky:'#d9bf9c',earth:'#b68e66',edge:'#e4c68c'},
  grassland:{sky:'#cfceb1',earth:'#96845e',edge:'#aaba7c'},
  forest:{sky:'#96aca1',earth:'#796e56',edge:'#829a68'},
  swamp:{sky:'#aab8a6',earth:'#697d71',edge:'#94aa82'},
  graveyard:{sky:'#a9a6af',earth:'#797682',edge:'#a6a29e'},
  road:{sky:'#cdc3aa',earth:'#a3927b',edge:'#d6bd96'},
  lava:{sky:'#aa8279',earth:'#665961',edge:'#be775a'}
};
