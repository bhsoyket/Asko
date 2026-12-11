import { lookup } from 'node:dns';
import { isIP, type LookupFunction } from 'node:net';
import ipaddr from 'ipaddr.js';

/** The address is inside a network that only this server can reach. */
export class BlockedAddressError extends Error {}

/**
 * Only ordinary internet addresses. This leaves out localhost, private networks, the
 * cloud's metadata server (169.254.169.254) and IPv6 forms that wrap any of them.
 */
export function isPublicAddress(address: string): boolean {
  return (
    ipaddr.isValid(address) && ipaddr.process(address).range() === 'unicast'
  );
}

/** Node does not look up a host that is already an IP address, so check it here. */
export function isBlockedHost(hostname: string): boolean {
  const address = hostname.replace(/^\[|\]$/g, '');
  return isIP(address) !== 0 && !isPublicAddress(address);
}

/**
 * A DNS lookup that refuses private addresses. The connection uses the very address
 * that was checked, so a name that resolves differently the second time gains nothing.
 */
export function publicLookup(allowedHosts: string[]): LookupFunction {
  return (hostname, options, callback) => {
    lookup(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) return callback(error, '');
      const blocked =
        !allowedHosts.includes(hostname) &&
        addresses.some(({ address }) => !isPublicAddress(address));
      if (blocked) return callback(new BlockedAddressError(hostname), '');
      if (options.all) return callback(null, addresses);
      const [first] = addresses;
      return callback(null, first?.address ?? '', first?.family);
    });
  };
}
