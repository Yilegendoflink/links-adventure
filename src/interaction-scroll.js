import './interaction-scroll.css';

export function interactionScroll(canvas){
  const host=canvas.parentElement;
  const region=document.createElement('div');region.className='interaction-region';region.hidden=true;
  const panel=document.createElement('section');panel.className='interaction-scroll';
  panel.setAttribute('role','dialog');
  const header=document.createElement('header'),heading=document.createElement('strong'),next=document.createElement('button');
  next.type='button';header.append(heading,next);
  const body=document.createElement('div');body.className='interaction-copy';
  body.setAttribute('aria-live','polite');body.tabIndex=0;
  panel.append(header,body);region.append(panel);host.append(region);
  let pages=[],index=0,done,cleanup;

  function place(){
    if(region.hidden)return;
    Object.assign(region.style,{left:canvas.offsetLeft+'px',top:canvas.offsetTop+'px',
      width:canvas.clientWidth/2+'px',height:canvas.clientHeight/2+'px'});
    region.classList.toggle('short-scroll',canvas.clientHeight<300);
    label();
  }
  const resize=new ResizeObserver(place);resize.observe(canvas);resize.observe(host);
  function moreText(){return body.scrollTop+body.clientHeight<body.scrollHeight-2;}
  function label(){next.textContent=index+1<pages.length||moreText()?'继续 ▸':'收起';}
  function page(){body.textContent=pages[index];body.scrollTop=0;label();}
  function hide(){
    region.hidden=true;host.classList.remove('reading-scroll');done=null;
    const dismiss=cleanup;cleanup=null;dismiss?.();
  }
  function finish(){const callback=done;hide();callback?.();}
  function advance(){
    if(region.hidden)return;
    if(moreText()){body.scrollTop+=Math.max(1,body.clientHeight-12);label();return;}
    if(++index<pages.length)page();else finish();
  }
  next.onclick=advance;body.onscroll=label;
  return {
    get open(){return !region.hidden;},advance,hide,
    setCanvas(next){resize.unobserve(canvas);canvas=next;resize.observe(canvas);place();},
    show(title,lines,onDone,onHide){
      pages=lines;index=0;done=onDone;cleanup=onHide;heading.textContent=title;panel.setAttribute('aria-label',title);
      region.hidden=false;host.classList.add('reading-scroll');place();page();
      next.focus({preventScroll:true});
    },
    handleKey(e){
      if(region.hidden||e.ctrlKey||e.metaKey||e.altKey)return false;
      if(e.target.closest?.('input,textarea,select,button,a')&&!panel.contains(e.target))return false;
      if(['KeyX','KeyZ','Enter','Space','Escape'].includes(e.code)){
        e.preventDefault();if(!e.repeat){if(e.code==='Escape')finish();else advance();}return true;
      }
      if(e.code.startsWith('Arrow')){
        e.preventDefault();
        if(e.code==='ArrowDown')body.scrollTop+=24;
        if(e.code==='ArrowUp')body.scrollTop-=24;
        return true;
      }
      return false;
    }
  };
}
