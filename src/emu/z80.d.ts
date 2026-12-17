export interface Z80Core {
  mem_read(addr: number): number;
  mem_write(addr: number, value: number): void;
  io_read(port: number): number;
  io_write(port: number, value: number): void;
}
export interface Z80State { pc: number; sp: number; [k: string]: unknown }
export interface Z80Cpu {
  getState(): Z80State;
  setState(s: Z80State): void;
  reset(): void;
  run_instruction(): number;
  interrupt(nonMaskable: boolean, data: number): void;
}
declare function Z80(core: Z80Core): Z80Cpu;
export default Z80;
