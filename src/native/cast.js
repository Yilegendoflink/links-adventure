import {atlasPose} from './link-poses.js';
import {hitAppearance,roomDefeats} from './hit-feedback.js';
import {family} from './side-actors.js';
import {enemyPose,meleeStrike} from './combat-boxes.js';
import {attackWarnings,guardWindupLow} from './attack-cues.js';
export function deelerParts(frame){
  return {body:{...frame,y:frame.y+frame.height-16,height:16},
    silk:{x:frame.x,y:frame.y,width:frame.width,height:16}};
}
export function travelerSprite(travel,sheet,sprite,x,bottom){
    const f=travel.facing,step=travel.walk && (travel.walk.t&8)?1:0;
    sprite('traveler',sheet,f==='down'?3:f==='up'?2:step,x,bottom,{flip:f==='right'||((f==='up'||f==='down')&&(!travel.walk||!!step))});
}
export function drawSideCast(library,side,style,sprite,blueSword=false,roomModels=false,showFairy=true){
    const lib=library.catalog,h=side.hero;
    const animationFrame=(f,time)=>f.poses?.length?f.poses[Math.floor(time/(f.frameTicks??6))%f.poses.length]:f;
    if(side.reward){const l=library.scenes.ending.triforce;sprite("triforce-reward",{image:l.image,frameWidth:l.width,frameHeight:l.height,columns:1},0,side.reward.x,side.reward.y,{z:5});}
    if(side.heldItem)sprite('raised-item',lib.items,side.heldItem.id,h.x,h.y-32,{z:5});
    side.items?.forEach((item,i)=>{if(!item.taken&&!item.dead && lib.items?.frames[item.id])sprite('item'+i,lib.items,item.id,item.x,item.y);});
    function drawActor(a,i,sprite,tick){
      if(a.dead || a.hidden || a.invisible || a.kind==='locked_door' || (roomModels&&a.kind==='elevator'))return;
      const hit=hitAppearance(side,a),x=a.x+(hit?.offset??0),white=hit?.white;
      if(a.drawHero){
        const shake=a.stance==='spinRecover'?Math.round(Math.sin(a.age*2.1)*2):0;
        sprite("shadow-link"+i,lib.hero,atlasPose(lib.hero,a.frame??3,a.facing),x+shake,a.y,{tint:"#382744",white});
        return;
      }
      const sheet=lib.actors[style];
      const atlas=sheet.frames[a.id];
      if(atlas){
        const poses=atlas.poses;
        let poseIndex=Math.abs(a.frame??0)%(poses?.length||1);
        if(poses?.length===6&&(a.behavior==='guard'||(a.kind==='rebonack'&&a.stage==='onFoot'))){
          const low=a.kind==='rebonack'?attackWarnings(side,a)[0]?.low:
            a.kind==='lizalfos_blue'?(a.state81===1?false:undefined):guardWindupLow(a);
          poseIndex=low===false?(a.armorLow?3:1):low===true?(a.armorLow?5:4):(a.armorLow?2:0);
        }else if(poses?.length===3&&(a.kind?.startsWith('moblin')||a.kind?.startsWith('goriya'))){
          poseIndex=a.state81===1?1:a.state81===3?2:0;
        }
        let frame=poses?.length?poses[poseIndex]:atlas;
        if(a.behavior==='thread'&&frame.height>16){
          const {body,silk}=deelerParts(frame);frame=body;
          const spacing=Math.floor((a.y-a.originY)/3);
          if(a.phase!==3&&spacing>0)for(let j=0;j<3;j++)
            sprite('silk'+i+'/'+j,sheet,silk,x,a.originY+j*spacing+((tick&1)?0:spacing>>1),{z:1});
        }
        if(a.kind==='geldarm'){
          const extent=a.extension??64,headY=a.y-(extent+8);
          const body={...frame,y:frame.y+frame.height-16,height:16};
          const count=extent?4:0;
          for(let j=1;j<=count;j++){
            const dy=j*Math.floor(extent/5)+Math.min(j,extent%5);
            sprite('segment'+i+'/'+j,sheet,body,x,headY+dy+16,{z:1,white});
          }
          sprite('actor'+i,sheet,{...frame,height:16},x,headY+16,{flip:Boolean(tick&16),white});
          return;
        }
        const poseActor=(poses?.length===6||poses?.length===3)?{...a,frame:poseIndex===0||(poses.length===6&&poseIndex===2)?0:1}:a;
        const crop=a.hostile&&a.behavior!=='helmet'?enemyPose(poseActor,family(side.group),side.palaceId):null;
        const strike=meleeStrike(a);
        const d=a.facing<0?-1:1;
        const sx=x+(strike?d*2:0);
        sprite('actor'+i,sheet,frame,sx+(crop?.[4]??0),a.y+(crop?.[5]??0),{flip:(atlas.facesLeft||a.hostile)?a.facing>0:a.facing<0,white});
        if(strike){
          const strikeArt=strike.kind==='club'?'mace':strike.kind;
          const proj=lib.projectiles?.frames[strikeArt];
          const wsheet=proj?lib.projectiles:lib.weapons;
          const wf=proj?animationFrame(proj,tick):lib.weapons?.frames[strikeArt]??lib.weapons?.frames.sword;
          const leftArt=['spear','sword','arrow','bolt'].includes(strikeArt);
          const wy=strikeArt==='spear'?strike.y+3:strike.y+4;
          if(wsheet&&wf)sprite('strike'+i,wsheet,wf,strike.x,wy,{flip:leftArt?a.facing>0:a.facing<0,z:4});
        }else if(!a.hit&&a.kind==='horsehead'&&a.state81===1){
          const club=lib.projectiles?.frames.mace;
          if(club)sprite('strike'+i,lib.projectiles,animationFrame(club,tick),x+d*4,a.y-38,{flip:a.facing<0,z:4});
        }
      }
    }
    side.actors.forEach((a,i)=>drawActor(a,i,sprite,side.tick));
    roomDefeats(side).forEach((defeat,i)=>{
      const age=side.tick-defeat.tick,hold=defeat.actor.boss?8:5;
      const t=Math.max(0,(age-hold)/(defeat.actor.boss?14:10));
      if(age<0||t>=1||side.dark)return;
      const scale=1-t*t;
      drawActor(defeat.actor,'-defeat'+i,(key,sheet,frame,x,y,opts={})=>{
        sprite(key,sheet,frame,defeat.x+(x-defeat.x)*scale+(defeat.quiet?0:3*t*defeat.direction),
          defeat.y+(y-defeat.y)*scale-(defeat.quiet?0:3*t),
          {...opts,scale,white:!defeat.quiet&&age<3});
      },defeat.tick);
    });
    const hit=hitAppearance(side,h),x=h.x+(hit?.offset??0),opts={z:4,white:hit?.white};
    if(side.effects.fairy&&showFairy){sprite('fairy-link',library.manifest.actors,8+((side.tick>>3)&1),x,h.y,opts);}
    else {const pose=side.dead?library.scenes.death.heroFrame:h.frame??3;
      sprite('link',lib.hero,atlasPose(lib.hero,pose,h.facing),x,h.y-(!h.grounded && pose===6?4:0),opts);}
    side.shots?.forEach((s,i)=>{
      if(s.dead || s.kind==='dark_link_wave' || (blueSword && s.kind==='sword' && s.owner==='hero'))return;
      if(s.kind==="chain"){
        const anchor=side.actors.find(a=>a.key===s.anchor && !a.dead);
        if(anchor && lib.projectiles){const x=anchor.x,y=anchor.y-23,steps=Math.floor(Math.hypot(s.x-x,s.y-y)/7);
          for(let j=1;j<steps;j++)sprite("chain-"+i+"-"+j,lib.projectiles,"chainLink",x+(s.x-x)*j/steps,y+(s.y-y)*j/steps,{z:4,effect:true});}
      }
      const aliases={ember:"fire",reflection:"magic",energy:"orb",hammer:"mace",sword:"beam",swordbolt:"bolt"};
      const id=aliases[s.kind]??s.kind;
      const sheet=lib.projectiles?.frames[id]?lib.projectiles:lib.weapons;
      const f=sheet?.frames[id]??lib.weapons?.frames.beam;
      const leftArt=['spear','arrow','bolt'].includes(id);
      if(f)sprite("shot"+i,sheet,animationFrame(f,s.age),s.x,s.y,{flip:leftArt?s.facing>0:s.facing<0,z:5,effect:true});
    });
}
