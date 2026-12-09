/** Database timestamps retain their fractional ordering after Date's millisecond parse. */
export function inboxEpochMicroseconds(value: string | null | undefined): bigint {
  if (!value) return 0n;
  const milliseconds = Date.parse(value);
  if (!Number.isFinite(milliseconds)) return 0n;
  const fraction = /T\d{2}:\d{2}:\d{2}\.(\d+)(?:Z|[+-]\d{2}:?\d{2})$/i.exec(value)?.[1] ?? "";
  const micros = BigInt((fraction.slice(0, 6) + "000000").slice(0, 6));
  const millis = ((milliseconds % 1000) + 1000) % 1000;
  return BigInt(milliseconds) * 1000n + micros - BigInt(millis) * 1000n;
}
export function compareInboxInstants(left: string | null | undefined, right: string | null | undefined): number {
  const a = inboxEpochMicroseconds(left), b = inboxEpochMicroseconds(right);
  return a < b ? -1 : a > b ? 1 : 0;
}
