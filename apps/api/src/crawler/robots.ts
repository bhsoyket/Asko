import { USER_AGENT } from './web-client.js';

export interface Robots {
  allows(url: URL): boolean;
  sitemaps: string[];
}

interface Rule {
  allow: boolean;
  path: string;
}

/** The rules a website has for crawlers. They also keep us out of carts and logins. */
export function parseRobots(text: string): Robots {
  const groups = new Map<string, Rule[]>();
  const sitemaps: string[] = [];
  let agents: string[] = [];
  let inRules = false;
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([\w-]+)\s*:\s*([^#]*)/.exec(line);
    if (!match) continue;
    const field = match[1]!.toLowerCase();
    const value = match[2]!.trim();
    if (field === 'sitemap') sitemaps.push(value);
    if (field === 'user-agent') {
      if (inRules) agents = [];
      inRules = false;
      agents.push(value.toLowerCase());
    }
    if (field === 'allow' || field === 'disallow') {
      inRules = true;
      if (!value) continue;
      for (const agent of agents) {
        const rules = groups.get(agent) ?? [];
        rules.push({ allow: field === 'allow', path: value });
        groups.set(agent, rules);
      }
    }
  }
  const rules = groups.get(USER_AGENT.toLowerCase()) ?? groups.get('*') ?? [];
  return {
    sitemaps,
    allows(url) {
      const path = url.pathname + url.search;
      // The longest matching rule wins, and "allow" wins a tie.
      const [best] = rules
        .filter((rule) => matches(rule.path, path))
        .toSorted(
          (a, b) =>
            b.path.length - a.path.length || Number(b.allow) - Number(a.allow),
        );
      return best?.allow ?? true;
    },
  };
}

/** `*` stands for any text and a final `$` for the end. No RegExp: it could be made slow. */
function matches(pattern: string, path: string): boolean {
  const toEnd = pattern.endsWith('$');
  const [start = '', ...parts] = (toEnd ? pattern.slice(0, -1) : pattern).split(
    '*',
  );
  if (!path.startsWith(start)) return false;
  let position = start.length;
  for (const [i, part] of parts.entries()) {
    if (toEnd && i === parts.length - 1) {
      return path.length - part.length >= position && path.endsWith(part);
    }
    const found = path.indexOf(part, position);
    if (found === -1) return false;
    position = found + part.length;
  }
  return !toEnd || position === path.length;
}
