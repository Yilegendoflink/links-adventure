// Generate an editable, bank-aware ca65 project from the local cartridge.
// The reference listing supplies only boundaries and names. All opcodes,
// operands, pointers and data are read from the supplied cartridge.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [romPath, reference, ca65 = 'ca65', ld65 = 'ld65'] = process.argv.slice(2);
if (!romPath || !reference) throw Error('Usage: node tools/disassemble-prg.mjs ROM z2disassembly [ca65] [ld65]');
const rom = fs.readFileSync(romPath);
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
if (sha(rom) !== 'eedc982acf176765baaac87ebdc7823e95dbcd745382379394c8ebb30b776a7a') {
  throw Error('This annotated layout is verified only for the workspace Zelda Collection cartridge.');
}
const ref = path.resolve(reference);
const revision = 'c4c3a4c7d4156b41f54f726dc40644d45812ad29';
if (execFileSync('git', ['-C', ref, 'rev-parse', 'HEAD'], {encoding: 'utf8'}).trim() !== revision) {
  throw Error('The expected reference revision is ' + revision);
}
const out = path.join(root, 'analysis', 'code');
fs.mkdirSync(out, {recursive: true});
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'z2-listings-'));
const emit = (name, text) => fs.writeFileSync(path.join(out, name), text);
const hex = (n, width = 4) => n.toString(16).toUpperCase().padStart(width, '0');
const banks = Array.from({length: 8}, (_, b) => b);
const base = bank => bank === 7 ? 0xC000 : 0x8000;
const addr = n => '$' + hex(n);

import { matrix } from './opcodes6502.mjs';
const mnemonics = new Set(matrix.map(([op]) => op).filter(op => op !== '-'));
function decode(bytes, offset, pc) {
  const [op, mode] = matrix[bytes[offset]];
  if (op === '-') return null;
  const width = !mode || mode === 'a' ? 1 : ['w', 'wx', 'wy', 'ind'].includes(mode) ? 3 : 2;
  if (offset + width > bytes.length) return null;
  const value = width === 3 ? bytes.readUInt16LE(offset + 1) : bytes[offset + 1] || 0;
  const byte = '$' + hex(value, 2);
  const abs = value < 256 ? 'a:' + addr(value) : addr(value);
  const target = mode === 'r' ? (pc + 2 + bytes.readInt8(offset + 1)) & 65535 : value;
  const operand = {a: 'A', i: '#' + byte, z: byte, zx: byte + ',X', zy: byte + ',Y',
    w: abs, wx: abs + ',X', wy: abs + ',Y', ix: '(' + byte + ',X)',
    iy: '(' + byte + '),Y', ind: '(' + addr(value) + ')', r: addr(target)}[mode] || '';
  return {op, mode, width, operand, target};
}
const hw = new Map(Object.entries({
  '2000':'PPUCTRL', '2001':'PPUMASK', '2002':'PPUSTATUS', '2003':'OAMADDR',
  '2004':'OAMDATA', '2005':'PPUSCROLL', '2006':'PPUADDR', '2007':'PPUDATA',
  '4014':'OAMDMA', '4015':'APU_STATUS', '4016':'JOY1', '4017':'JOY2 / APU_FRAME',
}).map(([k,v]) => [parseInt(k,16),v]));
const labelAt = (bank, pc) => 'B' + bank + '_' + hex(pc);
const objects = banks.map(bank => path.join(tmp, 'bank' + bank + '.o'));
const allSymbols = [];
const entries = [];
const edges = [];
const metrics = [];
try {
  for (const b of banks) {
    execFileSync(ca65, ['-I',path.join(ref,'inc'),'-l',path.join(tmp,b+'.lst'),'-o',objects[b],path.join(ref,'src','prg'+b+'.asm')]);
  }
  execFileSync(ld65, ['-C',path.join(ref,'nes.cfg'), ...objects], {cwd:tmp});
  for (const b of banks) {
    const code = new Map(), names = new Map(), words = new Set();
    const offset = 16 + b * 16384;
    const bytes = rom.subarray(offset,offset + 16384);
    const baseline = fs.readFileSync(path.join(tmp,'prg'+b+'.bin'));
    let active = false, segmentOffset = 0;
    const addName = (at, name) => names.set(at, [...(names.get(at) || []), name]);
    for (const line of fs.readFileSync(path.join(tmp,b+'.lst'),'utf8').split(/\r?\n/)) {
      if (!/^[\da-f]{6}r 1 /i.test(line)) continue;
      const src = line.slice(24).split(';')[0].trim();
      if (src.startsWith('.segment')) {
        active = src.includes('"PRG'+b+'"') || src.includes('"VECTORS"');
        segmentOffset = src.includes('"VECTORS"') ? 0x3ffa : 0;
        continue;
      }
      if (!active) continue;
      const at = parseInt(line.slice(0,6),16) + segmentOffset;
      const label = src.match(/^([a-z_]\w*):$/i);
      if (label && !/^L[0-9A-F]{4}$/i.test(label[1])) addName(at,label[1]);
      const op = src.match(/^(?:[:@\w]+:\s*)?([a-z]{3})\b/i)?.[1]?.toUpperCase();
      if (mnemonics.has(op)) code.set(at,src);
      if (/^\.word\s+[^,]+$/i.test(src)) words.add(at);
    }
    // In the source project the reset copies in 0..6 were commented out.
    // This cart really contains them. The collection-specific $FF50 tail is
    // entered by a JMP at $C9FA, replacing three original one-byte operations.
    const extra = b === 7 ? [[0x3f50,0x3f62]] : [[0x3f70,0x3fe0]];
    if (b === 5) {
      // $B233 dispatches via the three words at $B236. The first target
      // loads the selection submode, then dispatches via three more words.
      extra.push([0x3242,0x3248]);
      for(const a of [0x3236,0x3238,0x323a,0x323c,0x323e,0x3240,0x3248,0x324a,0x324c]) words.add(a);
      addName(0x323c,'Save_Name_Pointers');
      addName(0x3242,'File_Select_Submode_Dispatch');
      addName(0x39ca,'Write_Save_Slot');
    }
    if (b === 7) {
      for (let a=0x09fa;a<0x09fd;a++) code.delete(a);
      code.set(0x09fa,'JMP collection_palette');
      addName(0x3f50, 'Collection_Palette_Selection');
    } else {
      addName(0x3f70,'Reset_copy');
      addName(0x3f9d,'MMC1_control_copy');
      addName(0x3fb1,'MMC1_CHR_copy');
      addName(0x3fcc,'MMC1_PRG_copy');
      for(const a of [0x3ffa,0x3ffc,0x3ffe]) words.add(a);
    }
    for (const [start,end] of extra) {
      for (let a=start;a<end;) {
        const inst = decode(bytes,a,base(b)+a);
        if (!inst || a+inst.width>end) throw Error('Unrecognized revision-specific code '+hex(a));
        code.set(a,inst.op);
        a+=inst.width;
      }
    }
    entries.push({b,offset,bytes,baseline,code,names,words});
    for (const [a,labels] of names) for (const name of labels) {
      allSymbols.push({bank:b,pc:base(b)+a,name,kind:code.has(a)?'code':'data'});
    }
  }
  for (const {b,offset,bytes,baseline,code,names,words} of entries) {
    let instructions=0,instructionBytes=0,refDifferences=0;
    const fixed = entries[7].names;
    const listing = ['; Zelda II (USA, Zelda Collection) | offsets include the 16-byte iNES header.',
      '; Labels follow Trax / z2disassembly where applicable. All encoded values are from the local cartridge.',
      '.setcpu "6502"', '.segment "PRG'+b+'"','.org '+addr(base(b)), ''];
    for (let a=0;a<bytes.length;) {
      const pc=base(b)+a;
      const labels=names.get(a);
      if (labels) listing.push('',...labels.map(name=>'; '+name));
      const inst=code.has(a) ? decode(bytes,a,pc) : null;
      let len=1, stmt, note='';
      if (inst) {
        const {op,mode,width,operand,target}=inst;
        len=width; instructions++; instructionBytes+=len;
        stmt=op + (operand?' '+operand:'');
        if(mode==='r' || op==='JSR' || op==='JMP'){
          const indirect=mode==='ind';
          // Some fixed-bank helpers call into a known switchable bank by name.
          // Keep ambiguous windows unresolved if the reference has no bank tag.
          let targetBank=target>=0xc000?7:b<7&&target>=0x8000?b:null;
          const declared=code.get(a).match(/\bbank([0-6])_/i);
          if(b===7 && target>=0x8000 && target<0xc000 && declared) targetBank=Number(declared[1]);
          if (b===7 && target>=0x8000 && target<0xc000 && a>=5 && code.has(a-5) && code.has(a-3)
              && bytes[a-5]===0xa9 && bytes[a-4]<7 && bytes[a-3]===0x20 && bytes.readUInt16LE(a-2)===0xffcc) {
            targetBank=bytes[a-4];
          }
          const targetName = !indirect && targetBank!==null ? entries[targetBank].names.get(target-base(targetBank))?.[0] || '' : '';
          edges.push([b,addr(pc),op,indirect?'indirect':mode==='r'?'conditional':'direct',indirect?'':targetBank??'switched',addr(target),targetName]);
          note=targetName;
        } else if (['w','wx','wy'].includes(mode)) {
          note=hw.get(target) || '';
          if(!note && target>=0x4000 && target<=0x4013) note='APU';
          if(!note && target>=0x8000) {
            if (op.startsWith('ST')) note='MMC1 serial register';
            else note=(target>=0xc000?fixed.get(target-0xc000):b<7?names.get(target-0x8000):null)?.[0] || '';
          }
        }
      } else if (words.has(a) && a+1 < bytes.length) {
        len=2; stmt='.word '+addr(bytes.readUInt16LE(a));
      } else {
        while(len<12 && a+len<bytes.length && !code.has(a+len) && !names.has(a+len) && !words.has(a+len)) len++;
        stmt='.byte '+[...bytes.subarray(a,a+len)].map(x=>'$'+hex(x,2)).join(', ');
      }
      // Every instruction has a stable unique bank/address symbol. Byte groups
      // are split at semantic labels and pointers, including otherwise unused bytes.
      listing.push(labelAt(b,pc)+': '+stmt.padEnd(24)+' ; file $'+hex(offset+a,5)+(note?' | '+note:''));
      a+=len;
    }
    for(let i=0;i<bytes.length;i++) if(bytes[i]!==baseline[i]) refDifferences++;
    emit('prg'+b+'.asm',listing.join('\n')+'\n');
    metrics.push({bank:b,instructions,instructionBytes,literalAndPointerBytes:16384-instructionBytes,
      referenceBuildDifferingBytes:refDifferences,sha256:sha(bytes)});
  }
  emit('symbols.tsv','bank\tcpu\tkind\tname\n'+allSymbols.map(s=>[s.bank,addr(s.pc),s.kind,s.name].join('\t')).join('\n')+'\n');
  emit('control-flow.tsv','bank\tcpu\top\tform\ttargetBank\ttargetCpu\ttargetSymbol\n'+edges.map(e=>e.join('\t')).join('\n')+'\n');
  emit('coverage.json',JSON.stringify({referenceRevision:revision,romSha256:sha(rom),
    payloadSha1:crypto.createHash('sha1').update(rom.subarray(16)).digest('hex'),banks:metrics},null,2)+'\n');
  console.table(metrics.map(({bank,instructions,instructionBytes,referenceBuildDifferingBytes})=>({bank,instructions,instructionBytes,referenceBuildDifferingBytes})));
} finally {
  fs.rmSync(tmp,{recursive:true,force:true});
}
