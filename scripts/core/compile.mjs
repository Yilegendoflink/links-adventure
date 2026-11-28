// Static translation of this cartridge's 2A03 code. Operands are bound when
// building, including at indirect-entry candidates in mixed code/data banks.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { crc32 } from 'node:zlib';
import { readCartridge, root } from './read-cartridge.mjs';

const rom = readCartridge(process.argv[2]);
if (rom.length !== 262160 || rom.subarray(0,8).toString('hex') !== '4e45531a08101200') {
  throw Error('转译目标需要 8 个 PRG bank、16 个 CHR bank 的 MMC1 卡带');
}
const hash = createHash('sha256').update(rom).digest('hex');
const prg = rom.subarray(16, 16 + 8 * 16384);
const source = fs.readFileSync(path.join(root, 'node_modules/jsnes/src/cpu.js'), 'utf8');
const opcodes = new Map();
for (const m of source.matchAll(/(0x[0-9a-f]+): \{ ins: INS_([A-Z]+), mode: ADDR_([A-Z]+),\s+size: (\d)/g)) {
  opcodes.set(Number(m[1]), { op: m[2], mode: m[3], size: Number(m[4]) });
}

const branches = { BCC: '!c.F_CARRY', BCS: 'c.F_CARRY', BEQ: '!c.F_ZERO', BNE: 'c.F_ZERO',
  BMI: 'c.F_SIGN', BPL: '!c.F_SIGN', BVC: '!c.F_OVERFLOW', BVS: 'c.F_OVERFLOW' };
const flag = { CLC: 'CARRY = 0', SEC: 'CARRY = 1', CLI: 'INTERRUPT = 0', SEI: 'INTERRUPT = 1',
  CLD: 'DECIMAL = 0', SED: 'DECIMAL = 1', CLV: 'OVERFLOW = 0' };
const transfer = { TAX: ['X','ACC'], TAY: ['Y','ACC'], TXA: ['ACC','X'], TYA: ['ACC','Y'], TSX: ['X','SP'] };
const stepRegister = { DEX: ['X',-1], DEY: ['Y',-1], INX: ['X',1], INY: ['Y',1] };
const load = { LDA:'ACC', LDX:'X', LDY:'Y' };
const store = { STA:'ACC', STX:'X', STY:'Y' };
const compare = { CMP:'ACC', CPX:'X', CPY:'Y' };
const logic = { AND:'&', ORA:'|', EOR:'^' };
const shift = new Set(['ROL','ROR','ASL','LSR']);
const idle = 'c.read(c.REG_PC);';
const fetch = 'c._fetch();';
const setNZ = (reg, value) => `c.REG_${reg} = c.F_ZERO = ${value}; c.F_SIGN = c.REG_${reg} >>> 7;`;

function address(mode, write) {
  const fetchWord = fetch + ' ' + fetch;
  switch (mode) {
    case 'ABS': return fetchWord + ' const a = k;';
    case 'ZP': return fetch + ' const a = k;';
    case 'ZPX': case 'ZPY':
      return `c._fetch(); c.read(k); const a = (k + c.REG_${mode.at(-1)}) & 255;`;
    case 'ABSX': case 'ABSY':
      return `${fetchWord} const a = (k + c.REG_${mode.at(-1)}) & 65535; ${write ? '' : 'if ((a ^ k) & 0xff00) '}c.read((k & 0xff00) | (a & 255));`;
    case 'PREIDXIND':
      return fetch + ' c.read(k); const p = (k + c.REG_X) & 255; const lo = c.read(p); const a = lo | (c.read((p + 1) & 255) << 8);';
    case 'POSTIDXIND':
      return fetch + ` const lo = c.read(k); const b = lo | (c.read((k + 1) & 255) << 8); const a = (b + c.REG_Y) & 65535; ${write ? '' : 'if ((a ^ b) & 0xff00) '}c.read((b & 0xff00) | (a & 255));`;
    default: throw Error('Unhandled address mode ' + mode);
  }
}

// Every emitted routine starts immediately after the opcode bus cycle.
function lower({op,mode}) {
  if (branches[op]) return `branch(c, k, ${branches[op]});`;
  if (flag[op]) return idle + ' c.F_' + flag[op] + ';';
  if (transfer[op]) {
    const [to,from] = transfer[op]; return idle + ' ' + setNZ(to, 'c.REG_' + from);
  }
  if (stepRegister[op]) {
    const [reg,n] = stepRegister[op]; return idle + ' ' + setNZ(reg, `(c.REG_${reg} ${n > 0 ? '+' : '-'} 1) & 255`);
  }
  if (op === 'TXS') return idle + ' c.REG_SP = c.REG_X;';
  if (op === 'NOP') return idle;
  if (op === 'JSR') return fetch + ' c.read(0x100 | c.REG_SP); c.push(c.REG_PC >>> 8); c.push(c.REG_PC & 255); c.read(c.REG_PC); c.REG_PC = k;';
  if (op === 'JMP') return fetch + ' ' + fetch + (mode === 'INDABS'
    ? ' const lo = c.read(k); c.REG_PC = lo | (c.read((k & 0xff00) | ((k + 1) & 255)) << 8);'
    : ' c.REG_PC = k;');
  if (op === 'BRK') return fetch + ' c._interruptSequence(0xfffe, true);';
  if (op === 'RTS' || op === 'RTI') return idle + ' c.read(0x100 | c.REG_SP); ' +
    (op === 'RTI' ? 'c.setStatusFromStack(c.pull()); ' : '') +
    'const lo = c.pull(); c.REG_PC = lo | (c.pull() << 8); ' +
    (op === 'RTS' ? idle + ' c.REG_PC = (c.REG_PC + 1) & 65535;' : '');
  if (op === 'PHA' || op === 'PHP') return idle + (op === 'PHA' ? ' c.push(c.REG_ACC);' : ' c.push(c.getStatus() | 0x30);');
  if (op === 'PLA' || op === 'PLP') return idle + ' c.read(0x100 | c.REG_SP); ' +
    (op === 'PLA' ? setNZ('ACC','c.pull()') : 'c.setStatusFromStack(c.pull());');
  if (mode === 'ACC') return idle + ` c.REG_ACC = c._${op.toLowerCase()}(c.REG_ACC);`;
  let lines = mode === 'IMM' ? fetch : address(mode, Boolean(store[op] || shift.has(op) || ['INC','DEC'].includes(op)));
  if (store[op]) return lines + ` c.write(a, c.REG_${store[op]});`;
  lines += mode === 'IMM' ? ' const v = k;' : ' const v = c.read(a);';
  if (load[op]) return lines + ' ' + setNZ(load[op], 'v');
  if (compare[op]) return lines + ` c._compare(c.REG_${compare[op]}, v);`;
  if (logic[op]) return lines + ' ' + setNZ('ACC', 'c.REG_ACC ' + logic[op] + ' v');
  if (op === 'ADC' || op === 'SBC') return lines + (op === 'ADC' ? ' c._adc(v);' : ' c._adc(v ^ 255);');
  if (op === 'BIT') return lines + ' c.F_SIGN = v >>> 7; c.F_OVERFLOW = (v >>> 6) & 1; c.F_ZERO = v & c.REG_ACC;';
  if (shift.has(op)) return lines + ` c.write(a, v); c.write(a, c._${op.toLowerCase()}(v));`;
  if (op === 'INC' || op === 'DEC') return lines + ` c.write(a, v); const n = (v ${op === 'INC' ? '+' : '-'} 1) & 255; c.F_SIGN = n >>> 7; c.F_ZERO = n; c.write(a, n);`;
  throw Error('Unhandled instruction ' + op);
}

const tables = [null];
const indices = new Map();
const words = Buffer.alloc(prg.length * 2);
const functions = new Map();
const names = new Map();
const declaredOfficial = new Set(source.match(/const INS_[A-Z]+ = \d+;/g).slice(0,56).map(s => s.match(/INS_([A-Z]+)/)[1]));
const hex = n => '0x' + n.toString(16);
function translate(offset) {
  const instruction = opcodes.get(prg[offset]);
  if (!instruction || !declaredOfficial.has(instruction.op)) return;
  const {op,mode,size} = instruction;
  if ((offset & 0x3fff) + size > 0x4000) return;
  const k = size === 3 ? prg.readUInt16LE(offset+1) : size === 2 ? prg[offset+1] : 0;
  const name = op.toLowerCase() + '_' + mode.toLowerCase();
  const call = name + '(' + (size === 1 ? '' : hex(k)) + ')';
  if (!functions.has(name)) {
    functions.set(name, `function ${name}(${size === 1 ? '' : 'k'}) { return c => { ${lower(instruction)} }; }`);
  }
  let index = indices.get(call);
  if (index === undefined) {
    index = tables.length; indices.set(call,index); tables.push(call);
  }
  words.writeUInt16LE(index,offset*2);
  return { name, call, size, lower: lower(instruction), operand:k };
}
for (let i=0; i<prg.length; i++) translate(i);
if (functions.size !== 151) throw Error('Unexpected 6502 opcode definitions ' + functions.size);

const annotated = [
  ['advanceRandomState',0xc185,0xc1a2,'Nine-byte shift register. Bits 1 of $051A and $051B provide feedback.'],
  ['captureControllers',0xd367,0xd382,'Strobe $4016, then shift eight serial bits from each player into $F5/$F6.'],
  ['consumeDoorKey',0xd9da,0xd9e7,'A magic key bypasses consumption. With zero normal keys branch to the return.'],
  ['writeMapperControl',0xff9d,0xffb1,'Write five low bits, least significant first, to MMC1 control.'],
  ['selectChrBank',0xffb1,0xffc5,'Serial register at $A000 selects pattern data.'],
  ['selectPrgBank',0xffcc,0xffe0,'Serial register at $E000 selects the program bank.'],
];
// Give these game features their own source functions in the active dispatch
// table. Physical-PC dispatch also works if bank 7 occupies the low window.
const namedBodies = [];
const verifiedSignatures = ['607239e5a6c18d76','eadcf70d174321d1','07b7718ee5af1f85',
  '4c414aeb12d3aa43','6edd5c643bfafc79','efeb6a945e065cd6'];
for (const [name,start,end,comment] of annotated) {
  const begin = 7*16384 + start-0xc000;
  const digest = createHash('sha256').update(prg.subarray(begin,begin+end-start)).digest('hex');
  if (!digest.startsWith(verifiedSignatures[annotated.findIndex(row => row[0] === name)])) continue;
  const body = [`// ${comment}`, `function ${name}(c, pc) {`, '  switch (pc) {'];
  const index = tables.length;
  tables.push(name);
  for (let pc=start; pc<end;) {
    const offset = 7*16384 + pc-0xc000;
    const ins = translate(offset);
    if (!ins) throw Error('Untranslated byte in named code ' + hex(pc));
    words.writeUInt16LE(index,offset*2);
    body.push(`    case ${hex(pc)}: { // ${ins.call}`);
    for (const line of ins.lower.replace(/\bk\b/g,hex(ins.operand)).split('; ').filter(Boolean)) {
      body.push('      ' + line.replace(/;$/,'') + ';');
    }
    body.push('      return;', '    }');
    pc += ins.size;
  }
  body.push('  }','}'); namedBodies.push(body.join('\n'));
  names.set(name,[hex(start),hex(end-1)]);
}
const preface = '// Generated by node scripts/core/compile.mjs from the local cartridge.\n';
const helper = `function branch(c, offset, taken) {
  c._fetch();
  if (!taken) return;
  if (c.runIrq && !c.prevRunIrq) c.runIrq = false;
  c.read(c.REG_PC);
  const target = (c.REG_PC + ((offset << 24) >> 24)) & 65535;
  if ((target ^ c.REG_PC) & 0xff00) c.read((c.REG_PC & 0xff00) | (target & 255));
  c.REG_PC = target;
}`;
const out = path.join(root,'src/core');
fs.writeFileSync(path.join(out,'features.generated.js'),preface+"import { branch } from './instructions.generated.js';\n\n"+namedBodies.join('\n\n')+'\nexport { '+[...names.keys()].join(', ')+' };\n');
const emitCalls = tables.map((s,i) => i===0 ? 'null' : s);
fs.writeFileSync(path.join(out,'instructions.generated.js'),preface+helper+'\n'+[...functions.values()].join('\n')+'\nexport { branch, '+[...functions.keys()].join(', ')+' };\n');
const b64 = words.toString('base64').match(/.{1,4096}/g);
fs.writeFileSync(path.join(out,'cartridge.generated.js'),preface+
  `export const ROM_SHA256 = '${hash}';\nexport const ROM_CRC32 = ${crc32(rom)};\n`+
  `import { ${[...functions.keys()].join(', ')} } from './instructions.generated.js';\n`+
  `import { ${[...names.keys()].join(', ')} } from './features.generated.js';\n`+
  'export const nativeCode = [\n'+emitCalls.join(',\n')+'\n];\n'+
  'const encoded = '+b64.map(s=>JSON.stringify(s)).join(' +\n')+';\n'+
  'const bytes = atob(encoded);\nexport const entries = new Uint16Array(bytes.length / 2);\n'+
  'for (let i = 0; i < entries.length; i++) entries[i] = bytes.charCodeAt(i*2) | (bytes.charCodeAt(i*2+1) << 8);\n');
console.log('Translated',functions.size,'official instruction forms,',indices.size,'distinct fixed-operand instructions and',names.size,'named features.');
