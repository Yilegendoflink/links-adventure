export function joystickDirections(x,y,menu=false){
  const distance=Math.hypot(x,y);
  if(distance<.23)return [];
  const horizontal=x<0?'left':'right',vertical=y<0?'up':'down';
  if(menu)return [Math.abs(x)>Math.abs(y)?horizontal:vertical];
  const directions=[];
  if(Math.abs(x)/distance>=.42)directions.push(horizontal);
  if(Math.abs(y)/distance>=.42)directions.push(vertical);
  return directions;
}

function mountDirectionalControl(control,{context,press,release},read,paint){
  let pointer=null,mode=null,directions=[];
  function reset(){
    for(const direction of directions)release(direction);
    directions=[];
    const previous=pointer;
    pointer=mode=null;
    if(previous!==null&&control.hasPointerCapture(previous))control.releasePointerCapture(previous);
    control.classList.remove('active');paint(null);
  }
  function move(event){
    if(event.pointerId!==pointer)return;
    const rect=control.getBoundingClientRect();
    if(!rect.width||!rect.height){reset();return;}
    const sample=read(event.clientX-rect.left,event.clientY-rect.top,rect,mode==='level');
    const nextMode=context(),next=sample.directions;
    paint(sample);
    for(const direction of directions)if(!next.includes(direction))release(direction);
    if(nextMode===mode){
      for(const direction of next)if(!directions.includes(direction))press(direction,mode);
      directions=next;
    }else{
      // A tilt held as an upgrade opens keeps its gameplay input until released.
      directions=directions.filter(direction=>next.includes(direction));
      if(!next.length)mode=nextMode;
    }
  }
  control.onpointerdown=event=>{
    if(pointer!==null||event.button!==0)return;
    const nextMode=context();
    if(!nextMode)return;
    event.preventDefault();
    pointer=event.pointerId;mode=nextMode;
    control.setPointerCapture(pointer);
    control.classList.add('active');
    move(event);
  };
  control.onpointermove=move;
  const finish=event=>{if(event.pointerId===pointer)reset();};
  control.onpointerup=control.onpointercancel=control.onlostpointercapture=finish;
  control.oncontextmenu=event=>event.preventDefault();
  return {reset};
}

export function mountTouchJoystick(stick,input){
  return mountDirectionalControl(stick,input,(x,y,{width,height},menu)=>{
    const radius=Math.min(width,height)*.31;
    const dx=(x-width/2)/radius,dy=(y-height/2)/radius;
    const scale=radius/Math.max(1,Math.hypot(dx,dy));
    return {
      directions:joystickDirections(dx,dy,menu),
      x:dx*scale,y:dy*scale,angle:Math.atan2(dy,dx)*180/Math.PI+90
    };
  },sample=>{
    stick.classList.toggle('tilted',Boolean(sample?.directions.length));
    if(sample){
      stick.style.setProperty('--stick-x',sample.x+'px');
      stick.style.setProperty('--stick-y',sample.y+'px');
      stick.style.setProperty('--stick-angle',sample.angle+'deg');
    }else{
      for(const property of ['--stick-x','--stick-y','--stick-angle'])stick.style.removeProperty(property);
    }
  });
}

export function mountTouchWheel(wheel,input){
  const buttons=new Map([...wheel.querySelectorAll('[data-pad]')].map(button=>[button.dataset.pad,button]));
  let highlighted;
  return mountDirectionalControl(wheel,input,(x,y,{width,height},menu)=>{
    if(x<0||x>=width||y<0||y>=height)return {directions:[]};
    const horizontal=['left',null,'right'][Math.floor(x/width*3)];
    const vertical=['up',null,'down'][Math.floor(y/height*3)];
    const directions=[vertical,horizontal].filter(Boolean);
    return {directions:menu?directions.slice(0,1):directions,button:buttons.get(directions.join('-'))};
  },sample=>{
    if(sample?.button===highlighted)return;
    highlighted?.classList.remove('held');
    highlighted=sample?.button;
    highlighted?.classList.add('held');
  });
}
