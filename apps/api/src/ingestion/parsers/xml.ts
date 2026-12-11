import { DOMParser, type Element } from '@xmldom/xmldom';

export function parseXml(xml: string): Element {
  const root = new DOMParser().parseFromString(xml, 'text/xml').documentElement;
  if (!root) throw new Error('Empty XML part');
  return root;
}

export function descendants(
  element: Element | undefined,
  tag: string,
): Element[] {
  return element ? [...element.getElementsByTagName(tag)] : [];
}

export function children(element: Element): Element[] {
  return [...element.childNodes].filter(
    (node): node is Element => node.nodeType === 1,
  );
}

export function child(
  element: Element | undefined,
  tag: string,
): Element | undefined {
  return element && children(element).find((c) => c.tagName === tag);
}

export function closest(element: Element, tag: string): Element | undefined {
  let current = element.parentElement;
  while (current && current.tagName !== tag) current = current.parentElement;
  return current ?? undefined;
}

export function attribute(
  element: Element | undefined,
  name: string,
): string | undefined {
  return element?.getAttribute(name) || undefined;
}
