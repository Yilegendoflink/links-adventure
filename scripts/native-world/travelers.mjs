import {png} from '../assets/png.mjs';

export function travelerSheet(chr,prg,terrain){
  const frames=[[0x77],[0x75],[0x79],[0x7b]];
  // PRG0 $8275: two adjacent 8x16 OAM entries per demon per animation frame.
  for(let i=0;i<6;i++)frames.push(prg.subarray(0x275+i*2,0x277+i*2));
  const width=frames.length*16,pixels=Buffer.alloc(width*16);
  for(const [i,parts] of frames.entries()){
    const kind=Math.floor((i-4)/2);
    // At $83A3 the strong icon's second pose writes $42 to BOTH attribute
    // bytes. The tile order has already been swapped by the mapping table.
    const attr=i<4?0:i===7?0x42:prg[0x281+kind];
    for(const [part,tile] of parts.entries())for(let y=0;y<16;y++)for(let x=0;x<8;x++){
      const row=17*4096+((tile&254)+(y>>3))*16+(y&7);
      const bit=(attr&0x40)?x:7-x;
      const v=((chr[row]>>bit)&1)|(((chr[row+8]>>bit)&1)<<1);
      if(v)pixels[y*width+i*16+(parts.length===1?4:part*8)+x]=1+(terrain.colorIndices[16+(attr&3)*4+v]&63);
    }
  }
  return png(width,16,['000000',...terrain.rgb],pixels,true);
}
