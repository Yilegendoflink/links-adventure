// Each advance call corresponds to a completed read or preparation step.
const paintProgress=()=>new Promise(resolve=>{
  let frame=0;
  const fallback=setTimeout(()=>{cancelAnimationFrame(frame);resolve();},90);
  frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{clearTimeout(fallback);resolve();});});
});

export class LoadingProgress {
  constructor(node){
    this.node=node;
    this.label=node.querySelector('[data-loading-title]');
    this.detail=node.querySelector('[data-loading-detail]');
    this.meter=node.querySelector('progress');
    this.percent=node.querySelector('[data-loading-percent]');
  }
  async run(label,total,work){
    let completed=0;
    this.label.textContent=label;
    this.detail.textContent='';
    this.meter.max=total;this.meter.value=0;this.percent.textContent='0%';
    this.node.hidden=false;
    try{
      await paintProgress();
      const result=await work(detail=>{
        this.detail.textContent=detail;
        this.meter.value=++completed;
        this.percent.textContent=Math.round(completed*100/total)+'%';
      });
      if(completed===total)await paintProgress();
      return result;
    }finally{this.node.hidden=true;}
  }
}
