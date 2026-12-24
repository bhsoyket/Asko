import { type ComponentChildren, createContext } from 'preact';
import { useContext } from 'preact/hooks';

// The part of Markdown that answers use. Everything becomes elements made here
// and raw HTML stays plain text, because answers are untrusted.

const LIST_ITEM = /^(\s*)([-*+•]|\d{1,4}[.)])\s+(.*)$/;
const TABLE_LINE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const HEADING = /^\s{0,3}#{1,6}\s+(.+?)\s*#*$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const FENCE = /^\s*```/;

/** Shows an order button on product pictures, when the widget can take orders. */
export const PictureActions = createContext<
  { label: string; onOrder: (product: string) => void } | undefined
>(undefined);

export function Markdown({ text }: { text: string }) {
  return <>{blocks(text.split('\n'))}</>;
}

function blocks(lines: string[]): ComponentChildren[] {
  const out: ComponentChildren[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    if (paragraph.length > 0) out.push(<p>{inlineLines(paragraph)}</p>);
    paragraph = [];
  };

  let i = 0;
  /** Takes lines for as long as `belongs` says so. */
  const take = (belongs: (line: string, index: number) => boolean) => {
    const start = i;
    while (i < lines.length && belongs(lines[i] ?? '', i)) i++;
    return lines.slice(start, i);
  };

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const heading = HEADING.exec(line)?.[1];
    if (!line.trim()) {
      flush();
      i++;
    } else if (FENCE.test(line)) {
      flush();
      i++;
      const code = take((l) => !FENCE.test(l));
      i++;
      out.push(<pre>{code.join('\n')}</pre>);
    } else if (heading) {
      flush();
      i++;
      out.push(
        <p>
          <strong>{inline(heading)}</strong>
        </p>,
      );
    } else if (RULE.test(line)) {
      flush();
      i++;
      out.push(<hr />);
    } else if (LIST_ITEM.test(line)) {
      flush();
      out.push(
        list(
          take(
            (l, n) =>
              LIST_ITEM.test(l) ||
              /^\s+\S/.test(l) ||
              (!l.trim() && LIST_ITEM.test(lines[n + 1] ?? '')),
          ),
        ),
      );
    } else if (line.includes('|') && isTableLine(lines[i + 1])) {
      flush();
      out.push(table(take((l) => l.includes('|'))));
    } else {
      paragraph.push(line);
      i++;
    }
  }
  flush();
  return out;
}

const isTableLine = (line = '') => line.includes('|') && TABLE_LINE.test(line);

function list(lines: string[]): ComponentChildren {
  const first = LIST_ITEM.exec(lines[0] ?? '');
  const indent = first?.[1]?.length ?? 0;
  const items: string[][] = [];
  for (const line of lines) {
    const item = LIST_ITEM.exec(line);
    if (item && (item[1]?.length ?? 0) <= indent) items.push([item[3] ?? '']);
    // Text or a list inside the item. Its own indent no longer matters here.
    else items.at(-1)?.push(item ? line : line.trim());
  }
  const children = items.map((item) => <li>{blocks(item)}</li>);
  const start = Number.parseInt(first?.[2] ?? '', 10);
  return Number.isNaN(start) ? (
    <ul>{children}</ul>
  ) : (
    <ol start={start}>{children}</ol>
  );
}

/** The cells of one table row. */
function cells(line: string): ComponentChildren[][] {
  return line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => inline(cell.trim()));
}

function table(lines: string[]): ComponentChildren {
  const [head = '', , ...rows] = lines;
  return (
    <div class="table">
      <table>
        <thead>
          <tr>
            {cells(head).map((cell) => (
              <th>{cell}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr>
              {cells(row).map((cell) => (
                <td>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Two spaces or a backslash at the end of a line keep the line break. */
function inlineLines(lines: string[]): ComponentChildren[] {
  return lines.flatMap((line, n) => {
    const isLast = n === lines.length - 1;
    const text = isLast ? line : line.replace(/\\$/, '');
    const breaks = !isLast && / {2,}$|\\$/.test(line);
    return [inline(text.trim()), isLast ? null : breaks ? <br /> : ' '];
  });
}

const TARGET = String.raw`\(\s*<?([^\s()<>]+)>?(?:\s+"[^"]*")?\s*\)`;
const INLINE = new RegExp(
  [
    String.raw`\\([\\\x60*_{}[\]()#+\-.!|~>])`,
    String.raw`!\[([^\]]*)\]${TARGET}`,
    String.raw`\[([^[\]]+)\]${TARGET}`,
    String.raw`\x60([^\x60]+)\x60`,
    String.raw`\*\*(?=\S)(.+?)\*\*(?!\*)`,
    String.raw`\*([^\s*](?:[^*]*[^\s*])?)\*`,
    String.raw`~~(.+?)~~`,
    String.raw`(https?:\/\/[^\s<>()[\]*]*[^\s<>()[\]*.,!?;:'"।])`,
  ].join('|'),
  'g',
);

function inline(text: string): ComponentChildren[] {
  const out: ComponentChildren[] = [];
  let end = 0;
  for (const match of text.matchAll(INLINE)) {
    out.push(text.slice(end, match.index));
    end = match.index + match[0].length;
    const [all, escaped, alt, src, label, href, code, bold, italic, gone, url] =
      match;
    if (escaped) out.push(escaped);
    else if (src) out.push(image(src, alt ?? ''));
    else if (href) out.push(link(href, inline(label ?? '')));
    else if (code) out.push(<code>{code}</code>);
    else if (bold) out.push(<strong>{inline(bold)}</strong>);
    else if (italic) out.push(<em>{inline(italic)}</em>);
    else if (gone) out.push(<s>{inline(gone)}</s>);
    else out.push(link(url ?? all, all));
  }
  out.push(text.slice(end));
  return out;
}

function link(href: string, children: ComponentChildren): ComponentChildren {
  if (!/^(https?:|mailto:|tel:)/i.test(href)) return <>{children}</>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow">
      {children}
    </a>
  );
}

function image(src: string, alt: string): ComponentChildren {
  if (!/^https?:/i.test(src)) return alt;
  return <Picture src={src} alt={alt} />;
}

/** A product card: the picture, its name and a button to order it. */
function Picture({ src, alt }: { src: string; alt: string }) {
  const actions = useContext(PictureActions);
  return (
    <span class="picture">
      <img src={src} alt={alt} />
      {alt && <span>{alt}</span>}
      {alt && actions && (
        <button type="button" onClick={() => actions.onOrder(alt)}>
          {actions.label}
        </button>
      )}
    </span>
  );
}
