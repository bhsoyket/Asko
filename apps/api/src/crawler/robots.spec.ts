import { describe, expect, it } from 'vitest';
import { parseRobots } from './robots.js';

const allows = (text: string, path: string) =>
  parseRobots(text).allows(new URL(path, 'https://shop.test'));

describe('parseRobots', () => {
  it('allows everything without rules', () => {
    expect(allows('', '/a')).toBe(true);
    expect(allows('User-agent: *\nDisallow:', '/a')).toBe(true);
  });

  it('uses the longest rule, with wildcards', () => {
    const text = `User-agent: *
Disallow: /admin # private
Allow: /admin/help
Disallow: /*?sort=
Disallow: /*.php$`;
    expect(allows(text, '/admin/users')).toBe(false);
    expect(allows(text, '/admin/help')).toBe(true);
    expect(allows(text, '/shoes?sort=price')).toBe(false);
    expect(allows(text, '/shoes')).toBe(true);
    expect(allows(text, '/index.php')).toBe(false);
    expect(allows(text, '/index.php5')).toBe(true);
  });

  it('prefers the rules written for this crawler', () => {
    const text = `User-agent: OtherBot
User-agent: AskoBot
Disallow: /secret

User-agent: *
Disallow: /`;
    expect(allows(text, '/about')).toBe(true);
    expect(allows(text, '/secret')).toBe(false);
  });

  it('finds the sitemaps', () => {
    expect(parseRobots('Sitemap: https://shop.test/map.xml').sitemaps).toEqual([
      'https://shop.test/map.xml',
    ]);
  });
});
