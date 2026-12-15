import sanitizeHtml from 'sanitize-html';

// §14.2 inline HTML, answers 3328-3331: every rich text box is cleaned with this one sanitize-html allow-list before it
// is stored, so what reaches a browser or an email is only simple formatting and safe links, plus these exact forms:
//   tables           table/colgroup/col/thead/tbody/tr/th/td, colspan and rowspan as small numbers, nothing else
//   alignment        class yx-align-left|center|right on a paragraph or heading
//   fonts            class yx-font-<one of FONT_CLASSES> on a span
//   @mention         <span data-type="mention" data-id="<employee id>" data-label="Name">@Name</span>
//   image            <img data-file-id="<id>" src="/api/v1/…/files/<id>">: a YukthiX file only, never a remote link
//   file chip        <a data-type="file" data-file-id="<id>" href="/api/v1/…/files/<id>">: name, type and size
// No styles, no scripts, no event handlers, no video (3330: a video link stays a plain link).
export const ALIGN_CLASSES = ['yx-align-left', 'yx-align-center', 'yx-align-right'] as const;
export const FONT_CLASSES = ['yx-font-noto', 'yx-font-serif', 'yx-font-mono', 'yx-font-arial', 'yx-font-georgia', 'yx-font-verdana'] as const;

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const ID = new RegExp(`^${UUID}$`, 'i');
// A file served by a YukthiX record route; any origin in front is dropped, so a stored link can only reach YukthiX.
const FILE_URL = new RegExp(`^(?:https?://[^/?#\\s]+)?(/api/v1(?:/[A-Za-z0-9_-]+)+/files/(${UUID}))$`, 'i');

/** The YukthiX path of a file link, or null when it is anything else (remote, data:, another file's id). */
function filePath(url: string | undefined, fileId: string | undefined): string | null {
  const m = FILE_URL.exec(url ?? '');
  return m && fileId && m[2].toLowerCase() === fileId.toLowerCase() ? m[1] : null;
}

const span = (attribs: sanitizeHtml.Attributes): sanitizeHtml.Attributes => {
  if (attribs['data-type'] === 'mention') {
    return ID.test(attribs['data-id'] ?? '') ? { 'data-type': 'mention', 'data-id': attribs['data-id'], 'data-label': attribs['data-label'] ?? '', class: 'yx-mention' } : {};
  }
  // Only a fixed font class survives (allowedClasses); an unknown class leaves nothing, so the span is unwrapped.
  const font = (attribs.class ?? '').split(/\s+/).find((c) => (FONT_CLASSES as readonly string[]).includes(c));
  return font ? { class: font } : {};
};
const cell = (attribs: sanitizeHtml.Attributes): sanitizeHtml.Attributes => {
  const out: sanitizeHtml.Attributes = {};
  for (const k of ['colspan', 'rowspan']) if (/^([1-9]|[1-4]\d|50)$/.test(attribs[k] ?? '')) out[k] = attribs[k];
  return out;
};

const ALLOW: sanitizeHtml.IOptions = {
  allowedTags: [
    'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'a', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'h2', 'h3', 'h4', 'hr',
    'span', 'img', 'table', 'colgroup', 'col', 'thead', 'tbody', 'tr', 'th', 'td',
  ],
  allowedAttributes: {
    a: ['href', 'rel', 'target', 'class', 'data-type', 'data-file-id', 'data-name', 'data-mime', 'data-size'],
    span: ['class', 'data-type', 'data-id', 'data-label'],
    img: ['src', 'alt', 'data-file-id'],
    th: ['colspan', 'rowspan'],
    td: ['colspan', 'rowspan'],
  },
  allowedClasses: {
    p: [...ALIGN_CLASSES],
    h2: [...ALIGN_CLASSES],
    h3: [...ALIGN_CLASSES],
    h4: [...ALIGN_CLASSES],
    span: [...FONT_CLASSES, 'yx-mention'],
    a: ['yx-file-chip'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: [] },
  allowedSchemesAppliedToAttributes: ['href', 'src'],
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  transformTags: {
    a: (tagName, attribs) => {
      // A file chip keeps only its YukthiX link and facts; any other link opens away from YukthiX and passes nothing back.
      if (attribs['data-type'] === 'file' || attribs.class === 'yx-file-chip') {
        const href = filePath(attribs.href, attribs['data-file-id']);
        if (!href) return { tagName: 'yx-unwrap', attribs: {} };
        const facts = Object.fromEntries(
          [['data-name', attribs['data-name']], ['data-mime', attribs['data-mime']], ['data-size', /^\d{1,12}$/.test(attribs['data-size'] ?? '') ? attribs['data-size'] : '']].filter(([, v]) => v),
        );
        return { tagName, attribs: { 'data-type': 'file', 'data-file-id': attribs['data-file-id'].toLowerCase(), ...facts, href, class: 'yx-file-chip', rel: 'noopener noreferrer nofollow', target: '_blank' } };
      }
      const kept = Object.fromEntries(Object.entries(attribs).filter(([k]) => k === 'href' || k === 'target'));
      return { tagName, attribs: { ...kept, rel: 'noopener noreferrer nofollow', target: '_blank' } };
    },
    img: (tagName, attribs) => {
      const src = filePath(attribs.src, attribs['data-file-id']);
      const kept: sanitizeHtml.Attributes = src ? { src, 'data-file-id': attribs['data-file-id'].toLowerCase(), alt: attribs.alt ?? '' } : {};
      return { tagName: src ? tagName : 'yx-drop', attribs: kept };
    },
    // A span with nothing kept (a broken mention, an old style span) is unwrapped to its text, as before spans were allowed.
    span: (tagName, attribs) => {
      const kept = span(attribs);
      return { tagName: Object.keys(kept).length ? tagName : 'yx-unwrap', attribs: kept };
    },
    th: (tagName, attribs) => ({ tagName, attribs: cell(attribs) }),
    td: (tagName, attribs) => ({ tagName, attribs: cell(attribs) }),
    col: (tagName) => ({ tagName, attribs: {} }),
  },
  // A mention with no valid person id falls back to its text (above); an image that is not a YukthiX file goes.
  exclusiveFilter: (frame) => frame.tag === 'yx-drop',
};

const TEXT_ONLY: sanitizeHtml.IOptions = { allowedTags: [], allowedAttributes: {} };
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`, 'i').exec(tag)?.[1] ?? '';

/** Clean HTML from the editor or a saved reply. */
export function cleanHtml(html: string): string {
  return sanitizeHtml(html, ALLOW).trim();
}

/** One table as text lines: cells joined by " | ", one row per line (exports, search, SMS, the email text part). */
function tableText(inner: string): string {
  const rows = inner.split(/<tr\b[^>]*>/i).slice(1);
  return rows
    .map((r) =>
      r
        .split(/<t[hd]\b[^>]*>/i)
        .slice(1)
        .map((c) => sanitizeHtml(c.replace(/<br\s*\/?>|<\/(p|li|h2|h3|h4)>/gi, ' '), TEXT_ONLY).replace(/\s+/g, ' ').trim())
        .join(' | '),
    )
    .join('<br>');
}

/** The plain text of cleaned HTML (search, exports, SMS, email text part, emptiness check). */
export function htmlToText(html: string): string {
  let s = html;
  // Innermost table first, so a table inside a cell becomes text before its parent row is split.
  for (let i = 0; i < 20; i++) {
    const next = s.replace(/<table\b[^>]*>((?:(?!<table\b)[\s\S])*?)<\/table>/i, (_m, inner: string) => `<p>${tableText(inner)}</p>`);
    if (next === s) break;
    s = next;
  }
  s = s
    .replace(/<a\b[^>]*data-type="file"[^>]*>[\s\S]*?<\/a>/gi, (tag) => `[File: ${attr(tag, 'data-name')}]`)
    .replace(/<img\b[^>]*data-file-id="[^"]*"[^>]*>/gi, (tag) => (attr(tag, 'alt') ? `[Image: ${attr(tag, 'alt')}]` : '[Image]'));
  const withBreaks = s.replace(/<br\s*\/?>|<\/(p|li|h2|h3|h4|blockquote|pre)>/gi, '$&\n');
  return sanitizeHtml(withBreaks, TEXT_ONLY)
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (e) => ENTITIES[e])
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** The person ids of the @mentions in cleaned HTML, each once. */
export function mentionIds(html: string): string[] {
  return [...new Set([...html.matchAll(/<span\b[^>]*data-type="mention"[^>]*>/gi)].map((m) => attr(m[0], 'data-id').toLowerCase()).filter((id) => ID.test(id)))];
}

/** The file ids of the images and file chips in cleaned HTML, each once. */
export function fileIds(html: string): string[] {
  return [...new Set([...html.matchAll(/<(?:img|a)\b[^>]*data-file-id="([^"]*)"[^>]*>/gi)].map((m) => m[1].toLowerCase()).filter((id) => ID.test(id)))];
}

/** Turns the mentions of people not in `keep` back into plain text and drops images and chips of files not in `files`. */
export function dropOutOfScope(html: string, keep: ReadonlySet<string>, files: ReadonlySet<string>): string {
  return html
    .replace(/<span\b[^>]*data-type="mention"[^>]*>([\s\S]*?)<\/span>/gi, (tag, text: string) => (keep.has(attr(tag, 'data-id').toLowerCase()) ? tag : text))
    .replace(/<img\b[^>]*data-file-id="([^"]*)"[^>]*>/gi, (tag, id: string) => (files.has(id.toLowerCase()) ? tag : ''))
    .replace(/<a\b[^>]*data-file-id="([^"]*)"[^>]*>[\s\S]*?<\/a>/gi, (tag, id: string) => (files.has(id.toLowerCase()) ? tag : ''));
}

/** Plain text typed by a requester, as safe HTML paragraphs. */
export function textToHtml(text: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return text
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br />')}</p>`)
    .join('');
}
