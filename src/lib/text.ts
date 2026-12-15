export const MAX_INSTRUCTION_BYTES = 8_000;

export function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}
