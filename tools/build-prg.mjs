// Assemble the fixed-address ca65 subset emitted by disassemble-prg.mjs.
// This offline path needs only Node. Each address is checked before emission,
// so an edit cannot silently displace a bank's jump tables or reset vectors.
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { matrix } from './opcodes6502.mjs';
const dir = fileURLToPath(new URL('../analysis/code/',import.meta.url));
const codes = new Map(matrix.map(([op,mode=''],i) => [op + '.' + mode,i]));
const branches = new Set(['BCC','BCS','BEQ','BMI','BNE','BPL','BVC','BVS']);
const number = value => {
  if (!/^\$[\da-f]{1,4}$/i.test(value)) throw Error('Expected hexadecimal literal, got ' + value);
  return parseInt(value.slice(1),16);
};
const modes = [
  ['a',/^A$/], ['i',/^#(\$\w+)$/], ['ix',/^\((\$\w+),X\)$/],
  ['iy',/^\((\$\w+)\),Y$/], ['ind',/^\((\$\w+)\)$/],
  ['w',/^(?:a:)?(\$\w{4})$/i], ['wx',/^(?:a:)?(\$\w{4}),X$/i], ['wy',/^(?:a:)?(\$\w{4}),Y$/i],
  ['z',/^(\$\w{2})$/], ['zx',/^(\$\w{2}),X$/], ['zy',/^(\$\w{2}),Y$/],
];
function assemble(stmt, pc) {
  const [op, ...rest] = stmt.split(/\s+/);
  const operand = rest.join('').toUpperCase();
  if (op === '.byte' || op === '.word') {
    const values = operand.split(',').map(number);
    if(op==='.word') return values.flatMap(n=>[n & 255, n >> 8]);
    if(values.some(n=>n>255)) throw Error('Byte operand exceeds 255');
    return values;
  }
  let mode = '', data = [];
  if (branches.has(op)) {
    mode='r';
    const displacement = number(operand) - pc - 2;
    if(displacement < -128 || displacement > 127) throw Error('Branch target out of range');
    data=[displacement & 255];
  } else if (operand) {
    const spec=modes.find(([,pattern])=>pattern.test(operand));
    if(!spec) throw Error('Unknown operand '+operand);
    mode=spec[0];
    const value=spec[1].exec(operand)[1];
    if(value) {
      const n=number(value);
      if (['w','wx','wy','ind'].includes(mode)) data=[n&255,n>>8];
      else {
        if(n>255) throw Error('Operand exceeds 255');
        data=[n];
      }
    }
  }
  const opcode=codes.get(op+'.'+mode);
  if(op==='-' || opcode===undefined) throw Error('Unsupported instruction '+stmt);
  return [opcode,...data];
}
const banks=[];
for(let b=0;b<8;b++) {
  const file='prg'+b+'.asm', base=b===7?0xc000:0x8000, bytes=[];
  const lines=fs.readFileSync(path.join(dir,file),'utf8').split(/\r?\n/);
  for(const [i,line] of lines.entries()) {
    const text=line.split(';')[0].trim();
    if(!text || text==='.setcpu "6502"' || text==='.segment "PRG'+b+'"' || text==='.org $'+base.toString(16).toUpperCase()) continue;
    try {
      const match=text.match(/^B([0-7])_([\dA-F]{4}):\s+(.+)$/i);
      if(!match || Number(match[1])!==b || parseInt(match[2],16)!==base+bytes.length) throw Error('Bank or address differs from expected location');
      bytes.push(...assemble(match[3],base+bytes.length));
    } catch(e) { throw Error(file+':'+(i+1)+' '+e.message); }
  }
  if(bytes.length!==16384) throw Error('PRG'+b+' must assemble to 16 KiB');
  banks.push(Buffer.from(bytes));
}
const result=Buffer.concat(banks);
const digest=crypto.createHash('sha256').update(result).digest('hex');
if(process.argv.includes('--verify')) {
  const reference=JSON.parse(fs.readFileSync(path.join(dir,'coverage.json'),'utf8')).banks;
  for(const [i,buf] of banks.entries()) {
    if(crypto.createHash('sha256').update(buf).digest('hex')!==reference[i].sha256) throw Error('Original cartridge PRG'+i+' digest differs');
  }
}
const target=path.join(dir,'program.prg');
const temp=target+'.'+process.pid+'.tmp';
try {
  fs.writeFileSync(temp,result);
  fs.renameSync(temp,target);
} finally { fs.rmSync(temp,{force:true}); }
console.log(target+' | '+result.length+' bytes | SHA-256 '+digest);
