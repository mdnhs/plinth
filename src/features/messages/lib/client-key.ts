const HEXTET = /^[0-9a-f]{1,4}$/u;
// An embedded IPv4 tail starts at a ':' boundary ("::ffff:1.2.3.4"), never inside a hextet ("::a1.2.3.4").
const IPV4_TAIL = /(?<=:)(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/u;
/** "[v6]" or "[v6]:port". */
const BRACKETED = /^\[([^\]]+)\](?::\d+)?$/u;
/** "1.2.3.4:port". */
const V4_PORT = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/u;

/** The eight hextets of an IPv6 address (an embedded IPv4 tail included), or null when it is not one. */
function hextets(address: string): number[] | null {
  let value = address;
  const v4 = IPV4_TAIL.exec(value);
  if (v4) {
    const bytes = v4.slice(1).map(Number);
    if (bytes.some((byte) => byte > 255)) return null;
    const high = ((bytes[0]! << 8) | bytes[1]!).toString(16);
    const low = ((bytes[2]! << 8) | bytes[3]!).toString(16);
    value = `${value.slice(0, v4.index)}${high}:${low}`;
  }
  const halves = value.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 2 ? missing < 1 : missing !== 0) return null;
  const groups = [...head, ...Array.from({ length: missing }, () => "0"), ...tail];
  if (!groups.every((group) => HEXTET.test(group))) return null;
  return groups.map((group) => parseInt(group, 16));
}

/**
 * The client a contact budget counts (MSG-012, MSG-022): an IPv4 address as it is, an IPv6 address by its /64 prefix
 * (one subscriber usually holds a whole /64, so rotating the low bits must not buy a fresh budget), an IPv4-mapped IPv6
 * address as its IPv4 address. Anything else (e.g. "unknown") is used as given. The caller HMACs the result.
 */
export function contactClientKey(address: string): string {
  // A port never buys a fresh budget: "[v6]:port" and "v4:port" lose it.
  const trimmed = address.trim().toLowerCase();
  const unwrapped = BRACKETED.exec(trimmed)?.[1] ?? V4_PORT.exec(trimmed)?.[1] ?? trimmed;
  const value = unwrapped.split("%")[0]!;
  if (!value.includes(":")) return value;
  const groups = hextets(value);
  if (!groups) return value;
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) {
    return [groups[6]! >> 8, groups[6]! & 255, groups[7]! >> 8, groups[7]! & 255].join(".");
  }
  return `${groups
    .slice(0, 4)
    .map((g) => g.toString(16))
    .join(":")}::/64`;
}
