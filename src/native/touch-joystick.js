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

export function mountTouchJoystick(stick,{context,press,release}){
  let pointer=null,mode=null,directions=[];
  function reset(){
    for(const direction of directions)release(direction);
    directions=[];
    const previous=pointer;
    pointer=mode=null;
    if(previous!==null&&stick.hasPointerCapture(previous))stick.releasePointerCapture(previous);
    stick.classList.remove('active');
    stick.style.removeProperty('--stick-x');stick.style.removeProperty('--stick-y');
  }
  function move(event){
    if(event.pointerId!==pointer)return;
    const rect=stick.getBoundingClientRect();
    const radius=Math.min(rect.width,rect.height)*.31;
    if(!radius){reset();return;}
    const x=(event.clientX-rect.left-rect.width/2)/radius;
    const y=(event.clientY-rect.top-rect.height/2)/radius;
    const distance=Math.max(1,Math.hypot(x,y));
    stick.style.setProperty('--stick-x',x/distance*radius+'px');
    stick.style.setProperty('--stick-y',y/distance*radius+'px');
    const nextMode=context(),next=joystickDirections(x,y,mode==='level');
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
  stick.onpointerdown=event=>{
    if(pointer!==null||event.button!==0)return;
    const nextMode=context();
    if(!nextMode)return;
    event.preventDefault();
    pointer=event.pointerId;mode=nextMode;
    stick.setPointerCapture(pointer);
    stick.classList.add('active');
    move(event);
  };
  stick.onpointermove=move;
  const finish=event=>{if(event.pointerId===pointer)reset();};
  stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=finish;
  stick.oncontextmenu=event=>event.preventDefault();
  return {reset};
}
