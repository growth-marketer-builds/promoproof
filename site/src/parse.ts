// Reads an uploaded file into plain text, entirely in the browser. Nothing is sent anywhere.

export interface Parsed {
  text: string;
  /** True when the file holds images, whose text FairPromo cannot read. */
  hasImages: boolean;
}

export const ACCEPT = '.txt,.md,.html,.htm,.docx,.pdf';

/** A problem with a file, said in plain words the page can show as it is. */
export class ReadError extends Error {}

const PLAIN: Record<string, string> = {
  pdf: "We couldn't read that PDF. Try a Word file or paste the text.",
  docx: "We couldn't read that Word file. Try saving it again as .docx, or paste the text.",
  other: "We couldn't read that file. Try another file or paste the text.",
};

/**
 * Reads a file into text. Any failure comes back as a ReadError in plain words: a broken or locked file never
 * shows the reading library's own message, which means nothing to the person who uploaded it.
 */
export async function parseFile(file: File): Promise<Parsed> {
  const name = file.name.toLowerCase();
  const kind = name.endsWith('.pdf') ? 'pdf' : name.endsWith('.docx') ? 'docx' : 'other';
  if (name.endsWith('.doc')) throw new ReadError('FairPromo reads Word files saved as .docx, not the older .doc. Save it as .docx, or paste the text.');
  if (!/\.(?:docx|pdf|html?|txt|md)$/.test(name)) throw new ReadError('FairPromo reads Word (.docx), PDF, web page, Markdown and text files. Try one of those, or paste the text.');
  try {
    if (kind === 'docx') return await parseDocx(await file.arrayBuffer());
    if (kind === 'pdf') return await parsePdf(await file.arrayBuffer());
    if (name.endsWith('.html') || name.endsWith('.htm')) return parseHtml(await file.text());
    return { text: await file.text(), hasImages: false };
  } catch (e) {
    if (e instanceof ReadError) throw e;
    // A PDF locked with a password can be opened once the password is taken off.
    if (kind === 'pdf' && (e as { name?: string } | null)?.name === 'PasswordException') {
      throw new ReadError('That PDF is locked with a password. Remove the password and try again, or paste the text.');
    }
    throw new ReadError(PLAIN[kind]);
  }
}

async function parseDocx(arrayBuffer: ArrayBuffer): Promise<Parsed> {
  // mammoth is CommonJS, so its functions live on the default export.
  const mammoth = (await import('mammoth')).default;
  const [{ value: text }, { value: html }] = await Promise.all([
    mammoth.extractRawText({ arrayBuffer }),
    mammoth.convertToHtml({ arrayBuffer }),
  ]);
  return { text: text.replace(/\n{3,}/g, '\n\n').trim(), hasImages: /<img\b/i.test(html) };
}

const BLOCK = 'p,div,li,h1,h2,h3,h4,h5,h6,br,tr,section,article,header,footer,blockquote';

/** True when pasted text is web page code (tags), not words, so it can be turned into plain text. */
export function looksLikeHtml(text: string): boolean {
  return /<\/?(?:p|div|span|b|i|em|strong|h[1-6]|a|br|ul|ol|li|img|script|style|table|tr|td|section|article|header|footer|body|html)\b[^>]*>/i.test(text) || /&(?:nbsp|amp|#\d+|#x[0-9a-f]+);/i.test(text) && /<[a-z]/i.test(text);
}

export function parseHtml(html: string): Parsed {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,style,noscript,template').forEach((el) => el.remove());
  const hasImages = doc.querySelector('img,svg,picture,video') !== null;
  doc.querySelectorAll(BLOCK).forEach((el) => el.append('\n'));
  const text = (doc.body?.textContent ?? '')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { text, hasImages };
}

async function parsePdf(data: ArrayBuffer): Promise<Parsed> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.min.mjs', document.baseURI).href;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
  const pages: string[] = [];
  let hasImages = false;
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    let line = '';
    const lines: string[] = [];
    for (const item of content.items) {
      if (!('str' in item)) continue;
      line += item.str;
      if (item.hasEOL) {
        lines.push(line.trim());
        line = '';
      }
    }
    if (line.trim()) lines.push(line.trim());
    pages.push(lines.join('\n'));
    if (!hasImages) {
      const ops = await page.getOperatorList();
      hasImages = ops.fnArray.some((fn) => fn === pdfjs.OPS.paintImageXObject || fn === pdfjs.OPS.paintInlineImageXObject);
    }
  }
  return { text: pages.join('\n\n').replace(/\n{3,}/g, '\n\n').trim(), hasImages };
}
