// Official NMOS 6502 instruction matrix. Addressing modes determine both
// operand width and ca65 syntax (force absolute when its value is below $100).
export const matrix = [
  'BRK ORA.ix - - - ORA.z ASL.z - PHP ORA.i ASL.a - - ORA.w ASL.w -',
  'BPL.r ORA.iy - - - ORA.zx ASL.zx - CLC ORA.wy - - - ORA.wx ASL.wx -',
  'JSR.w AND.ix - - BIT.z AND.z ROL.z - PLP AND.i ROL.a - BIT.w AND.w ROL.w -',
  'BMI.r AND.iy - - - AND.zx ROL.zx - SEC AND.wy - - - AND.wx ROL.wx -',
  'RTI EOR.ix - - - EOR.z LSR.z - PHA EOR.i LSR.a - JMP.w EOR.w LSR.w -',
  'BVC.r EOR.iy - - - EOR.zx LSR.zx - CLI EOR.wy - - - EOR.wx LSR.wx -',
  'RTS ADC.ix - - - ADC.z ROR.z - PLA ADC.i ROR.a - JMP.ind ADC.w ROR.w -',
  'BVS.r ADC.iy - - - ADC.zx ROR.zx - SEI ADC.wy - - - ADC.wx ROR.wx -',
  '- STA.ix - - STY.z STA.z STX.z - DEY - TXA - STY.w STA.w STX.w -',
  'BCC.r STA.iy - - STY.zx STA.zx STX.zy - TYA STA.wy TXS - - STA.wx - -',
  'LDY.i LDA.ix LDX.i - LDY.z LDA.z LDX.z - TAY LDA.i TAX - LDY.w LDA.w LDX.w -',
  'BCS.r LDA.iy - - LDY.zx LDA.zx LDX.zy - CLV LDA.wy TSX - LDY.wx LDA.wx LDX.wy -',
  'CPY.i CMP.ix - - CPY.z CMP.z DEC.z - INY CMP.i DEX - CPY.w CMP.w DEC.w -',
  'BNE.r CMP.iy - - - CMP.zx DEC.zx - CLD CMP.wy - - - CMP.wx DEC.wx -',
  'CPX.i SBC.ix - - CPX.z SBC.z INC.z - INX SBC.i NOP - CPX.w SBC.w INC.w -',
  'BEQ.r SBC.iy - - - SBC.zx INC.zx - SED SBC.wy - - - SBC.wx INC.wx -',
].flatMap(row => row.split(' ').map(entry => entry.split('.')));
