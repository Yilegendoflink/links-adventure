export function endingLength(scenes){
  return 480+scenes.ending.lines.reduce((n,l)=>n+l.text.length,0)*scenes.ending.letterIntervalFrames+scenes.ending.creditPauseFrames*(scenes.ending.pages.length+1);
}
export function drawSequence(stage,state) {
  const {scenes}=stage.lib;
  const layer=(name,l,z=2)=>stage.sprite(name,{image:l.image,frameWidth:l.width,frameHeight:l.height,columns:1},0,l.x+l.width/2,l.y+l.height-16,{z});
  const background=url=>layer('scene-backdrop',{image:url,x:0,y:0,width:256,height:240},1);
  stage.camera.position.set(0,0,10);stage.scene.background.set(0x000000);stage.tiles.visible=false;
  if(state.interlude==='revive'){
    const r=scenes.revive;background(r.image);
    stage.captions([[state.profile.name,68,r.name.y-18,12,'#fff3ce',95],[String(state.profile.lives),r.lives.x+4,r.lives.y-16,10]]);
    stage.sprite('reviving',stage.lib.catalog.hero,r.hero.frame,r.hero.x+8,r.hero.y+32-16);return;
  }
  if(state.interlude==='gameover'){
    background(scenes.gameOver.image);
    stage.captions([['游戏结束',128,68,15],['加农归来',128,92,12]]);return;
  }
  const c=scenes.ending,t=state.endingFrame??0;
  if(t<360){background(c.emptyStage);layer('princess',t<225?c.sleepingLayer:c.awakeLayer);layer('hero-final',c.raised,3);if(t>54)layer('triforce',c.triforce,4);return;}
  const duration=c.lines.reduce((n,l)=>n+l.text.length,0)*c.letterIntervalFrames;
  if(t<480+duration){
    background(c.dialogue);layer('final-link',c.link);layer('final-zelda',c.zelda);
    let letters=Math.floor((t-360)/c.letterIntervalFrames);
    const captions=[];
    for(const l of c.lines){
      if(letters>0)captions.push([l.text.slice(0,letters),128,l.y-16,12]);
      letters-=l.text.length;
    }
    stage.captions(captions);
  }else{
    background(c.credits);
    const page=Math.min(c.pages.length-1,Math.floor((t-480-duration)/c.creditPauseFrames));
    stage.captions([['制作人员',128,94,13],...c.pages[page].map(l=>[l.text,128,l.y-16,12])],true);
  }
}
