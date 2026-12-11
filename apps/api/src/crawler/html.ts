import { type ChildNode, type Element, isTag, isText } from 'domhandler';
import { DomUtils, parseDocument } from 'htmlparser2';
import { normalizeText } from '../ingestion/chunker.js';

export interface HtmlPage {
  title: string;
  text: string;
  /** Header, footer and sidebars, which are usually the same on every page. */
  shared: string[];
  /** Absolute addresses, in the order of the page. */
  links: URL[];
}

const SKIPPED = new Set(
  'script style noscript template svg math iframe object video audio canvas nav button input textarea dialog head'.split(
    ' ',
  ),
);
const SKIPPED_ROLES = new Set(['navigation', 'dialog', 'alertdialog']);
const SHARED = new Set(['header', 'footer', 'aside']);
/** Their header and footer belong to the content. */
const CONTENT = new Set(['main', 'article', 'section', 'li']);
const PARAGRAPHS = new Set(
  'h1 h2 h3 h4 h5 h6 article section table ul ol dl'.split(' '),
);
const LINES = new Set(
  'p div li tr dt dd br hr main header footer aside address blockquote pre figure figcaption form fieldset details summary caption tbody thead'.split(
    ' ',
  ),
);

const OLD_PRICE =
  /(?:old|was|previous|compare(?:-at)?)[-_]?price|price[-_]*(?:old|was|compare)/i;
/** Icon fonts spell the icon's name: "shopping_cart". */
const ICON = /\bmaterial-(?:icons|symbols)/;
const MAX_CHOICES = 30;
/** Marks a gap where a chunk may well end. A plain line break is a weaker one. */
const GAP = '\u2029';

/** What a visitor can read on the page, without menus and code. */
export function readHtml(html: string, address: URL): HtmlPage {
  const document = parseDocument(html);
  const shared: string[] = [];
  const text = tidy(textOf(document.children, shared, false));
  return {
    title: titleOf(document.children),
    text,
    shared: shared.map(tidy).filter(Boolean),
    links: linksOf(document.children, address),
  };
}

/** Nested boxes leave many breaks in a row. The strongest one counts. */
function tidy(text: string): string {
  return normalizeText(
    text.replace(/\s+/g, (space) => {
      if (space.includes(GAP)) return '\n\n';
      return space.includes('\n') ? '\n' : ' ';
    }),
  );
}

function titleOf(nodes: ChildNode[]): string {
  // An SVG icon can have a <title> too.
  const head = DomUtils.getElementsByTagName('head', nodes, true, 1);
  const [title] = DomUtils.getElementsByTagName('title', head, true, 1);
  const [heading] = DomUtils.getElementsByTagName('h1', nodes, true, 1);
  return (lineOf(title) || lineOf(heading)).slice(0, 200);
}

function lineOf(element: Element | undefined): string {
  if (!element) return '';
  return normalizeText(DomUtils.textContent(element)).replaceAll('\n', ' ');
}

function linksOf(nodes: ChildNode[], address: URL): URL[] {
  const [base] = DomUtils.getElementsByTagName('base', nodes, true, 1);
  const from = parseUrl(base?.attribs['href'] ?? '', address) ?? address;
  return DomUtils.getElementsByTagName('a', nodes).flatMap((link) => {
    const { href, rel = '' } = link.attribs;
    // Shops mark links that do something, such as "add to cart", with nofollow.
    if (!href || /\bnofollow\b/i.test(rel)) return [];
    const url = parseUrl(href, from);
    return url ? [url] : [];
  });
}

function parseUrl(address: string, base: URL): URL | undefined {
  return URL.parse(address.trim(), base) ?? undefined;
}

/** `shared` collects parts that belong to the site and not to this page. */
function textOf(
  nodes: ChildNode[],
  shared: string[],
  inContent: boolean,
): string {
  let text = '';
  let afterElement = false;
  for (const node of nodes) {
    if (isText(node)) {
      text += node.data.replace(/\s+/g, ' ');
      afterElement = false;
    } else if (isTag(node)) {
      // CSS draws the gap in <span>1200 BDT</span><span>In stock</span>.
      if (afterElement) text += ' ';
      text += elementText(node, shared, inContent);
      afterElement = true;
    }
  }
  return text;
}

function elementText(
  element: Element,
  shared: string[],
  inContent: boolean,
): string {
  const { name } = element;
  if (SKIPPED.has(name) || isHidden(element)) return '';
  if (name === 'select') return `\n${choicesText(element)}\n`;
  if (name === 'table') return `${GAP}${tableText(element, shared)}${GAP}`;

  const inner = textOf(
    element.children,
    shared,
    inContent || CONTENT.has(name),
  );
  if (SHARED.has(name) && !inContent) {
    shared.push(inner);
    return '\n';
  }
  if (name === 'a') return inner + contactOf(element, inner);
  // A crossed-out price must not look like the price.
  if (isOldPrice(element, inner)) {
    return inner.trim() && ` (old, no longer valid: ${inner.trim()}) `;
  }
  if (/^h[1-6]$/.test(name)) return `${GAP}${inner}\n`;
  if (PARAGRAPHS.has(name)) return `${GAP}${inner}${GAP}`;
  return LINES.has(name) ? `\n${inner}\n` : inner;
}

/** Shops hide texts such as "Sold out" until they are true. */
function isHidden({ attribs }: Element): boolean {
  const role = attribs['role'] ?? '';
  if (SKIPPED_ROLES.has(role) || ICON.test(attribs['class'] ?? '')) return true;
  // A tab that is not open yet still says something about the product.
  if (role === 'tabpanel') return false;
  return (
    'hidden' in attribs || /display\s*:\s*none/i.test(attribs['style'] ?? '')
  );
}

/** Shops cross a price out with a tag, or with a class such as "price-old". */
function isOldPrice({ name, attribs }: Element, text: string): boolean {
  if (name === 'del' || name === 's' || name === 'strike') return true;
  return (
    OLD_PRICE.test(attribs['class'] ?? '') &&
    /\d|[০-৯]/.test(text) &&
    text.length < 40
  );
}

/** "Call us" says nothing without the number that only the link has. */
function contactOf(link: Element, text: string): string {
  const href = link.attribs['href'] ?? '';
  const contact =
    /^(?:tel|mailto):([^?]+)/i.exec(href)?.[1] ??
    /^https?:\/\/(?:wa\.me|m\.me)\/[^?]+/i.exec(href)?.[0];
  if (!contact || text.replace(/[\s-]/g, '').includes(contact)) return '';
  return ` (${contact})`;
}

/** Sizes and colours are often only in a list like this. A list of countries is not. */
function choicesText(select: Element): string {
  const options = DomUtils.getElementsByTagName('option', select);
  if (options.length > MAX_CHOICES) return '';
  return options
    .map((option) => DomUtils.textContent(option).trim())
    .filter(Boolean)
    .join(', ');
}

/** Each row repeats the column names, because rows can end up in different chunks. */
function tableText(table: Element, shared: string[]): string {
  const rows = DomUtils.getElementsByTagName('tr', table).map((row) =>
    row.children
      .filter((node) => isTag(node))
      .filter(({ name }) => name === 'td' || name === 'th')
      .map((cell) => ({
        heading: cell.name === 'th',
        text: textOf(cell.children, shared, true).replace(/\s+/g, ' ').trim(),
      })),
  );
  const [first = [], ...rest] = rows;
  const names =
    first.length > 1 && first.every(({ heading }) => heading) ? first : [];
  return (names.length > 0 ? rest : rows)
    .map((cells) =>
      cells
        .map(({ text }, i) => {
          const name = cells.length === names.length ? names[i]!.text : '';
          return text && name ? `${name}: ${text}` : text;
        })
        .filter(Boolean)
        .join(' | '),
    )
    .join('\n');
}
