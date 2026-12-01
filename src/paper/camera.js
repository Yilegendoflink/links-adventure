// Shift the frame down from a level lens. The elevated eye sees the tops of
// the stage pieces while architectural verticals stay parallel on screen.
export function frameStage(lens,x,y,z,viewHeight,aspect,map){
  const distance=viewHeight/(2*Math.tan(lens.fov*Math.PI/360));
  const pitch=(map?49:7)*Math.PI/180;
  const rise=Math.sin(pitch)*distance;
  // Resolve the thin gap between a printed face and the card beneath it.
  // The nearest playable foreground remains well beyond this plane.
  lens.near=Math.max(.5,distance*.12);
  lens.far=distance+1200;
  lens.aspect=aspect;
  if(map)lens.clearViewOffset();
  else lens.setViewOffset(aspect,1,0,rise/viewHeight,aspect,1);
  lens.position.set(x,y+rise,z+(map?Math.cos(pitch)*distance:distance));
  lens.lookAt(x,map?y:y+rise,z);
  return distance;
}
