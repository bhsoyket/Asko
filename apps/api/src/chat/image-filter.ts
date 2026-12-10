/**
 * Removes Markdown images whose URL is not in the allowed set, so an invented or
 * injected link never reaches a visitor. A URL can arrive in several pieces, so
 * text is held back from "![" until the image is complete.
 */
export async function* filterImages(
  pieces: AsyncIterable<string>,
  allowedUrls: ReadonlySet<string>,
): AsyncGenerator<string> {
  let pending = '';
  for await (const piece of pieces) {
    pending += piece;
    const held = startOfUnfinishedImage(pending);
    const ready = removeImages(pending.slice(0, held), allowedUrls);
    pending = pending.slice(held);
    if (ready) yield ready;
  }
  // An image that never finished is not shown.
  const rest = pending.replace(/!\[[\s\S]*$/, '');
  if (rest) yield rest;
}

function removeImages(text: string, allowedUrls: ReadonlySet<string>): string {
  return text.replace(IMAGE, (image, url: string) =>
    allowedUrls.has(url) ? image : '',
  );
}

const IMAGE = /!\[[^\]]*\]\(\s*<?([^\s)>]*)>?[^)]*\)/g;

function startOfUnfinishedImage(text: string): number {
  const start = text.lastIndexOf('![');
  if (start !== -1) {
    const rest = text.slice(start);
    const complete = new RegExp(`^${IMAGE.source}`).test(rest);
    // "![note] text" can no longer become an inline image.
    const impossible = /^!\[[^\]]*\][^(]/.test(rest);
    if (!complete && !impossible) return start;
  }
  return text.endsWith('!') ? text.length - 1 : text.length;
}
