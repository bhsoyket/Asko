import { DOMParser, type Element, XMLSerializer } from '@xmldom/xmldom';
import JSZip from 'jszip';
import { convertLegacyBangla, isLegacyBanglaFont } from './legacy-bangla.js';

const TEXT_PARTS = /^word\/(document|footnotes|endnotes)\.xml$/;

interface Style {
  font: string | undefined;
  basedOn: string | undefined;
}

interface Styles {
  byId: Map<string, Style>;
  defaultParagraph: string | undefined;
  defaultFont: string | undefined;
}

/** Rewrites Bijoy text inside a .docx as Unicode, found by its font as Word resolves it. */
export async function convertLegacyFonts(data: Buffer): Promise<Buffer> {
  const zip = await JSZip.loadAsync(data);
  const styles = readStyles(await zip.file('word/styles.xml')?.async('string'));
  let changed = false;
  for (const name of Object.keys(zip.files).filter((n) => TEXT_PARTS.test(n))) {
    const root = parseXml(await zip.file(name)!.async('string'));
    let partChanged = false;
    for (const paragraph of descendants(root, 'w:p')) {
      partChanged = convertParagraph(paragraph, styles) || partChanged;
    }
    if (partChanged) {
      zip.file(name, new XMLSerializer().serializeToString(root));
      changed = true;
    }
  }
  return changed ? zip.generateAsync({ type: 'nodebuffer' }) : data;
}

/**
 * Word often splits one word over several runs, and a Bijoy vowel sign can stand
 * before its consonant. So neighbouring Bijoy runs are converted as one text.
 */
function convertParagraph(paragraph: Element, styles: Styles): boolean {
  let group: Element[] = [];
  let changed = false;
  const flush = () => {
    const [first, ...rest] = group;
    if (first) {
      first.textContent = convertLegacyBangla(
        group.map((t) => t.textContent ?? '').join(''),
      );
      for (const t of rest) t.textContent = '';
      changed = true;
    }
    group = [];
  };

  const paragraphStyle =
    attribute(child(child(paragraph, 'w:pPr'), 'w:pStyle'), 'w:val') ??
    styles.defaultParagraph;
  for (const run of descendants(paragraph, 'w:r')) {
    // Text boxes hold paragraphs of their own, which are handled separately.
    if (closest(run, 'w:p') !== paragraph) continue;
    const properties = child(run, 'w:rPr');
    const font =
      fontOf(properties) ??
      styleFont(styles, attribute(child(properties, 'w:rStyle'), 'w:val')) ??
      styleFont(styles, paragraphStyle) ??
      styles.defaultFont;
    const legacy = isLegacyBanglaFont(font);
    for (const node of children(run)) {
      if (node.tagName === 'w:rPr') continue;
      if (legacy && node.tagName === 'w:t') group.push(node);
      else flush();
    }
  }
  flush();
  return changed;
}

function readStyles(xml: string | undefined): Styles {
  const styles: Styles = {
    byId: new Map(),
    defaultParagraph: undefined,
    defaultFont: undefined,
  };
  if (!xml) return styles;
  const root = parseXml(xml);
  styles.defaultFont = fontOf(
    child(descendants(root, 'w:rPrDefault')[0], 'w:rPr'),
  );
  for (const style of descendants(root, 'w:style')) {
    const id = attribute(style, 'w:styleId');
    if (!id) continue;
    styles.byId.set(id, {
      font: fontOf(child(style, 'w:rPr')),
      basedOn: attribute(child(style, 'w:basedOn'), 'w:val'),
    });
    if (
      attribute(style, 'w:type') === 'paragraph' &&
      ['1', 'true', 'on'].includes(attribute(style, 'w:default') ?? '')
    ) {
      styles.defaultParagraph = id;
    }
  }
  return styles;
}

function styleFont(styles: Styles, id: string | undefined): string | undefined {
  const seen = new Set<string>();
  let current = id;
  while (current && !seen.has(current)) {
    seen.add(current);
    const style = styles.byId.get(current);
    if (style?.font) return style.font;
    current = style?.basedOn;
  }
  return undefined;
}

/** A theme font is never Bijoy, but it does override a font set further up. */
function fontOf(properties: Element | undefined): string | undefined {
  const fonts = child(properties, 'w:rFonts');
  return (
    attribute(fonts, 'w:asciiTheme') ??
    attribute(fonts, 'w:ascii') ??
    attribute(fonts, 'w:hAnsi')
  );
}

function parseXml(xml: string): Element {
  const root = new DOMParser().parseFromString(xml, 'text/xml').documentElement;
  if (!root) throw new Error('Empty XML part');
  return root;
}

function descendants(element: Element, tag: string): Element[] {
  return [...element.getElementsByTagName(tag)];
}

function children(element: Element): Element[] {
  return [...element.childNodes].filter(
    (node): node is Element => node.nodeType === 1,
  );
}

function child(element: Element | undefined, tag: string): Element | undefined {
  return element && children(element).find((c) => c.tagName === tag);
}

function closest(element: Element, tag: string): Element | undefined {
  let current = element.parentElement;
  while (current && current.tagName !== tag) current = current.parentElement;
  return current ?? undefined;
}

function attribute(
  element: Element | undefined,
  name: string,
): string | undefined {
  return element?.getAttribute(name) || undefined;
}
