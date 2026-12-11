import type { Website } from './crawler.service.js';

/** The name of the source in the dashboard, such as "example.com/about (12 pages)". */
export function websiteName(address: string, website?: Website): string {
  const url = new URL(address);
  const path = readable(url.pathname + url.search).replace(/\/$/, '');
  const name = (url.host.replace(/^www\./, '') + path).slice(0, 200);
  if (!website || (website.pages === 1 && !website.partial)) return name;
  const { pages, partial } = website;
  return `${name} (${partial ? 'first ' : ''}${pages} ${pages === 1 ? 'page' : 'pages'})`;
}

/** Shows Bangla addresses as Bangla instead of %E0%A6… */
export function readable(path: string): string {
  try {
    return decodeURI(path);
  } catch {
    return path;
  }
}
