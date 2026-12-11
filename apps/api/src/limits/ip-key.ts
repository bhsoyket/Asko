import ipaddr from 'ipaddr.js';

/**
 * What counts as one address. With IPv6 a single connection has billions of them, which
 * all start with the same 64 bits.
 */
export function ipKey(ip: string): string {
  if (!ipaddr.isValid(ip)) return ip;
  const address = ipaddr.process(ip);
  return address instanceof ipaddr.IPv6
    ? address.parts
        .slice(0, 4)
        .map((part) => part.toString(16))
        .join(':')
    : address.toString();
}
