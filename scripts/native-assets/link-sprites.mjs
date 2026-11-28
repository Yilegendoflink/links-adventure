import { RoomCompiler } from './room-compiler.mjs';
import { png } from '../assets/png.mjs';

// Each row of five poses is foot-centred. The extra horizontal margin fits
// the seventh OAM sprite (the tip of the standing or crouched sword).
export const heroSheet = {
  image: '/game-art/sprites/link.png', frameWidth: 48, frameHeight: 32,
  columns: 5, directions: {right: 0, left: 15}
};

export function linkSprites(rom, rgb) {
  const machine = new RoomCompiler(rom);
  const {frameWidth:w, frameHeight:h, columns} = heroSheet;
  const pixels = Buffer.alloc(columns*w*6*h), cells = [], frames = [];
  const colors = [...rom.subarray(16+7*16384+0x45b+16,16+7*16384+0x45b+20)].map(c=>rgb[c&63]);
  const chr = rom.subarray(0x20010);
  // Resolve MMC1 pages with the room initializer ($CD40), including the
  // Great Palace room in which the final Triforce pose is actually used.
  function roomPage(bank,world,region,palaceCode=0) {
    machine.init({bank,world,region,palaceCode});
    return machine.basePage;
  }
  const field=roomPage(1,0,0);
  const pages={11:roomPage(5,5,2,2),12:field,13:roomPage(3,1,0),14:roomPage(4,3,0)};
  for (const facing of ['right','left']) for (let pose=0;pose<15;pose++) {
    const mem=machine.ram;
    mem.fill(0,0,0x8000);
    for(let i=0x200;i<0x300;i+=4)mem[i]=0xf8;
    // Run the original fixed-bank compositor at an unclipped screen position.
    // B5_9BA8 and B0_9364 both set $9F=2. These poses face the viewer
    // regardless of the direction Link walked before lifting the object.
    const facingRegister=pose>=11 || facing==='left'?2:1;
    mem[0x80]=pose; mem[0x9f]=facingRegister;
    mem[0x4d]=0x60; mem[0x29]=0x68; mem[0x19]=1; mem[0xb5]=1;
    machine.call(0xebf0);
    // B0_9358 selects a distinct item-lift pose for field, town and palace CHR.
    const basePage=pages[pose]??field;
    const cell=Buffer.alloc(w*h), sprites=[];
    // Entries $208..$21F are the body. $220 is the sword tip in poses 5 and 7.
    // Raised items are separate game objects; their tiles depend on the held item.
    const count=pose===5||pose===7?7:6;
    for(let i=count-1;i>=0;i--){
      const a=0x208+i*4,[sy,tile,attr,sx]=mem.subarray(a,a+4);
      if(sy===0xf8||tile===0xf5)continue;
      const x0=sx-0x70+w/2,y0=sy-0x68;
      sprites.push({index:i,tile,x:x0,y:y0,attributes:attr});
      for(let y=0;y<16;y++)for(let x=0;x<8;x++){
        const py=attr&128?15-y:y,px=attr&64?7-x:x;
        const addr=(basePage+(tile&1))*4096+((tile&254)+(py>>3))*16+(py&7);
        const v=((chr[addr]>>(7-px))&1)|(((chr[addr+8]>>(7-px))&1)<<1);
        if(v)cell[(y0+y)*w+x0+x]=v;
      }
    }
    const index=pose+heroSheet.directions[facing],col=index%columns,row=Math.floor(index/columns);
    for(let y=0;y<h;y++)cell.copy(pixels,((row*h+y)*columns+col)*w,y*w,(y+1)*w);
    frames.push({pose,facing,index,facingRegister,basePage,sprites:sprites.reverse()});cells.push(cell);
  }
  return {image:png(columns*w,6*h,colors,pixels,true),frames,
    single:pose=>png(w,h,colors,cells[pose],true)};
}
