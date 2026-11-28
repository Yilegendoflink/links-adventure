import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export function readCartridge(explicitPath) {
  if (explicitPath) return fs.readFileSync(explicitPath);
  const inputs = ['analysis/code/program.prg','analysis/assets/graphics.chr'].map(p=>path.join(root,p));
  if (inputs.every(file => fs.existsSync(file))) {
    const banks = inputs.map(file=>fs.readFileSync(file));
    if (banks.some(data=>data.length!==131072)) throw Error('PRG 和 CHR 各应为 128 KiB');
    return Buffer.concat([Buffer.from('4e45531a081012000000000000000000','hex'),...banks]);
  }
  const original = fs.readdirSync(root).find(name=>name.endsWith('.nes'));
  if (!original) throw Error('请提供已拆解的 PRG/CHR 文件或原始卡带');
  return fs.readFileSync(path.join(root,original));
}
