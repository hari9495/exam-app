import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import Highlight from '@tiptap/extension-highlight';
import { Color, FontSize, TextStyle } from '@tiptap/extension-text-style';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import Mention from '@tiptap/extension-mention';
import Image from '@tiptap/extension-image';
import FileHandler from '@tiptap/extension-file-handler';
import { Extension, Node, mergeAttributes } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import {
  ALargeSmall,
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  AtSign,
  Baseline,
  Bold,
  Braces,
  Check,
  Code,
  Heading2,
  Heading3,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  MoreHorizontal,
  Paperclip,
  Quote,
  Redo2,
  ShieldCheck,
  Smile,
  Strikethrough,
  Table,
  Type,
  Underline,
  Undo2,
} from 'lucide-react';
import { cx } from '../lib/cx';
import { formatBytes } from '../lib/format';
import { Button, IconButton } from './button';
import { PersonLabel } from './display';
import { FormField, useFieldControl } from './field';
import { Icon, type IconComponent } from './foundations';
import { TextField } from './inputs';
import { Menu, MenuCheckboxItem, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from './menu';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from './popover';
import { Segment } from './segment';
import type { PersonOption } from './select';
import { typesLabel } from './upload';

export interface MergeField {
  /** Path inserted as {{value}}, e.g. "employee.name". */
  value: string;
  /** Shown in the menu: "Employee name". */
  label: string;
}

export const DEFAULT_MERGE_FIELDS: MergeField[] = [
  { value: 'employee.name', label: 'Employee name' },
  { value: 'employee.designation', label: 'Designation' },
  { value: 'employee.joining_date', label: 'Joining date' },
  { value: 'employee.ctc', label: 'Annual CTC' },
  { value: 'manager.name', label: 'Reporting manager' },
  { value: 'company.name', label: 'Company name' },
];

/** A toolbar button; `hide` takes these. */
export type EditorTool =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'heading2'
  | 'heading3'
  | 'bulletList'
  | 'orderedList'
  | 'highlight'
  | 'color'
  | 'fontSize'
  | 'quote'
  | 'link'
  | 'code'
  | 'align'
  | 'font'
  | 'table'
  | 'emoji'
  | 'mention'
  | 'image'
  | 'file'
  | 'undo'
  | 'redo';

/** For editors whose server keeps no inline styles (the service desk's HTML allow-list). */
export const STYLE_TOOLS: EditorTool[] = ['highlight', 'color', 'fontSize'];
/** Answers 3328-3329: the document tools. A place whose server can't keep them (letters, made into Word and PDF) hides them. */
export const RICH_TOOLS: EditorTool[] = ['align', 'font', 'table', 'emoji', 'mention', 'image', 'file'];

// Fixed lists only, never free input: the server keeps exactly these classes (apps/api/src/common/rich-text.ts).
export const EDITOR_ALIGNMENTS = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Centre' },
  { value: 'right', label: 'Right' },
];
/** '' is the default font. Noto Sans is self-hosted (Indian scripts); the rest are on every computer, nothing downloaded. */
export const EDITOR_FONTS = [
  { value: '', label: 'Default' },
  { value: 'noto', label: 'Noto Sans' },
  { value: 'serif', label: 'Serif' },
  { value: 'mono', label: 'Monospace' },
  { value: 'arial', label: 'Arial' },
  { value: 'georgia', label: 'Georgia' },
  { value: 'verdana', label: 'Verdana' },
];
export const EDITOR_EMOJI = [
  ['😀', 'Grinning face'], ['😊', 'Smiling face'], ['😂', 'Tears of joy'], ['🙂', 'Slight smile'], ['😉', 'Wink'], ['😍', 'Heart eyes'],
  ['🤔', 'Thinking'], ['😮', 'Surprised'], ['😢', 'Crying'], ['🙏', 'Folded hands'], ['👍', 'Thumbs up'], ['👎', 'Thumbs down'],
  ['👏', 'Clapping'], ['🙌', 'Raised hands'], ['👋', 'Waving hand'], ['💪', 'Flexed arm'], ['🤝', 'Handshake'], ['✅', 'Check mark'],
  ['❌', 'Cross mark'], ['⚠️', 'Warning'], ['❗', 'Exclamation'], ['❓', 'Question'], ['⭐', 'Star'], ['🌟', 'Glowing star'],
  ['🎉', 'Party popper'], ['🎂', 'Birthday cake'], ['🎁', 'Gift'], ['🏆', 'Trophy'], ['🔥', 'Fire'], ['💡', 'Light bulb'],
  ['📌', 'Pin'], ['📅', 'Calendar'], ['⏰', 'Alarm clock'], ['📎', 'Paper clip'], ['📝', 'Memo'], ['📢', 'Loudspeaker'],
  ['❤️', 'Red heart'], ['🪔', 'Diya lamp'], ['🌸', 'Blossom'], ['☕', 'Hot drink'], ['🚀', 'Rocket'], ['✨', 'Sparkles'],
].map(([value, label]) => ({ value, label }));

/** The attachment types an editor takes by default: pictures go inline, a PDF becomes a file chip. */
export const EDITOR_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
export const EDITOR_ATTACH_TYPES = [...EDITOR_IMAGE_TYPES, 'application/pdf'];

// A YukthiX file: /api/v1/<record route>/files/<id>. Anything else (a remote link, data:) never becomes an image or chip.
const FILE_PATH = /^\/api\/v1(?:\/[A-Za-z0-9_-]+)+\/files\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
// The saved HTML keeps the path only; the server drops any origin in front too.
const pathOf = (url: string | null) => (url ?? '').replace(/^https?:\/\/[^/?#\s]+(?=\/)/i, '');
const isFile = (url: string | null, id: string | null) => Boolean(id) && FILE_PATH.exec(pathOf(url))?.[1]?.toLowerCase() === id?.toLowerCase();
// A promise when the screen must fetch the file with its sign-in first (e.g. into a blob: link); the element waits for it.
type FileUrl = (path: string) => string | Promise<string>;
const same: FileUrl = (p) => p;
function setUrl(el: HTMLElement, attr: 'src' | 'href', url: string | Promise<string>) {
  if (typeof url === 'string') el.setAttribute(attr, url);
  else void url.then((u) => el.setAttribute(attr, u)).catch(() => el.setAttribute('aria-invalid', 'true'));
}

/** Alignment as a fixed class (yx-align-*), never an inline style. */
const AlignClass = TextAlign.extend({
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (el: HTMLElement) => EDITOR_ALIGNMENTS.find((a) => el.classList.contains(`yx-align-${a.value}`))?.value ?? null,
            renderHTML: (a: Record<string, unknown>) => (EDITOR_ALIGNMENTS.some((x) => x.value === a.textAlign) ? { class: `yx-align-${a.textAlign as string}` } : {}),
          },
        },
      },
    ];
  },
});

/** The font as a fixed class (yx-font-*) on the text style, never a free font name. */
const FontClass = Extension.create({
  name: 'yxFontClass',
  addGlobalAttributes() {
    return [
      {
        types: ['textStyle'],
        attributes: {
          fontClass: {
            default: null,
            parseHTML: (el: HTMLElement) => EDITOR_FONTS.find((f) => f.value && el.classList.contains(`yx-font-${f.value}`))?.value ?? null,
            renderHTML: (a: Record<string, unknown>) => (EDITOR_FONTS.some((f) => f.value && f.value === a.fontClass) ? { class: `yx-font-${a.fontClass as string}` } : {}),
          },
        },
      },
    ];
  },
});
// A font span has a class and no style, which TextStyle alone doesn't read back.
const TextStyleWithFont = TextStyle.extend({
  parseHTML() {
    return [...(this.parent?.() ?? []), { tag: 'span[class*="yx-font-"]', consuming: false }];
  },
});

/** A picture is a YukthiX file only: pasted or loaded <img> pointing anywhere else is dropped (tracking pixels). */
// The saved HTML keeps /api/v1/…/files/<id>; on screen the picture loads from fileUrl(path) (the screen's API origin).
const FileImage = Image.extend<{ fileUrl: FileUrl } & Record<string, unknown>>({
  addOptions() {
    return { ...this.parent?.(), fileUrl: same } as never;
  },
  addAttributes() {
    return {
      src: { default: null, parseHTML: (el: HTMLElement) => pathOf(el.getAttribute('src')) },
      fileId: { default: null, parseHTML: (el: HTMLElement) => el.getAttribute('data-file-id'), renderHTML: (a: Record<string, unknown>) => ({ 'data-file-id': a.fileId }) },
      alt: { default: '' },
    };
  },
  parseHTML() {
    return [{ tag: 'img[data-file-id]', getAttrs: (el: HTMLElement) => (isFile(el.getAttribute('src'), el.getAttribute('data-file-id')) ? null : false) }];
  },
  addNodeView() {
    const fileUrl = (this.options as { fileUrl: FileUrl }).fileUrl;
    return ({ node, HTMLAttributes }) => {
      const img = document.createElement('img');
      // The saved path is not loadable as it is (the sign-in goes as a header): only the link fileUrl gives is set.
      for (const [k, v] of Object.entries(HTMLAttributes)) if (v != null && k !== 'src') img.setAttribute(k, String(v));
      setUrl(img, 'src', fileUrl(node.attrs.src as string));
      return { dom: img };
    };
  },
});

/** A file inside the text: name, type and size, linking to the YukthiX file (opened with the record's access rules). */
const FileChip = Node.create<{ fileUrl: FileUrl }>({
  name: 'fileChip',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addOptions: () => ({ fileUrl: same }),
  addAttributes() {
    const data = (attr: string, k: string) => ({ default: null, parseHTML: (el: HTMLElement) => el.getAttribute(`data-${k}`), renderHTML: (a: Record<string, unknown>) => (a[attr] ? { [`data-${k}`]: a[attr] } : {}) });
    return {
      fileId: data('fileId', 'file-id'),
      name: data('name', 'name'),
      mime: data('mime', 'mime'),
      size: data('size', 'size'),
      href: { default: null, parseHTML: (el: HTMLElement) => pathOf(el.getAttribute('href')) },
    };
  },
  parseHTML() {
    return [{ tag: 'a[data-type="file"]', priority: 1100, getAttrs: (el: HTMLElement) => (isFile(el.getAttribute('href'), el.getAttribute('data-file-id')) ? null : false) }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return ['a', mergeAttributes({ 'data-type': 'file', class: 'yx-file-chip', target: '_blank', rel: 'noopener noreferrer nofollow' }, HTMLAttributes), chipText(node.attrs)];
  },
  addNodeView() {
    const fileUrl = this.options.fileUrl;
    return ({ node, HTMLAttributes }) => {
      const a = document.createElement('a');
      const attrs = mergeAttributes({ 'data-type': 'file', class: 'yx-file-chip', target: '_blank', rel: 'noopener noreferrer nofollow' }, HTMLAttributes);
      for (const [k, v] of Object.entries(attrs)) if (v != null && k !== 'href') a.setAttribute(k, String(v));
      setUrl(a, 'href', fileUrl(node.attrs.href as string));
      a.textContent = chipText(node.attrs);
      return { dom: a };
    };
  },
  renderText: ({ node }) => `[File: ${node.attrs.name as string}]`,
});

function chipText(a: Record<string, unknown>): string {
  const type = a.mime ? typesLabel([a.mime as string]) : '';
  const size = Number(a.size);
  return [a.name as string, type, Number.isFinite(size) && size > 0 ? formatBytes(size) : ''].filter(Boolean).join(' · ');
}

/** Old plain text (no tags) is shown as paragraphs, never rewritten in bulk (answer 3328). */
export function textAsHtml(value: string): string {
  if (!value || /<[a-z][^>]*>/i.test(value)) return value;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return value
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

const matches = (p: PersonOption, q: string) => [p.name, p.email, p.role, p.department].some((s) => s?.toLowerCase().includes(q.toLowerCase()));

// Preset lists only, never free input: the letters API accepts exactly these (apps/api documents/letters/dto.ts).
// Highlights are Word's own highlight colours, so a letter looks the same in the editor, in Word and in the PDF.
export const TEXT_COLOURS = [
  { value: '#595959', label: 'Grey' },
  { value: '#C00000', label: 'Red' },
  { value: '#C55A11', label: 'Orange' },
  { value: '#548235', label: 'Green' },
  { value: '#2F5496', label: 'Blue' },
  { value: '#7030A0', label: 'Purple' },
];
export const HIGHLIGHT_COLOURS = [
  { value: '#FFFF00', label: 'Yellow' },
  { value: '#00FF00', label: 'Green' },
  { value: '#00FFFF', label: 'Turquoise' },
  { value: '#C0C0C0', label: 'Grey' },
];
/** '' is the normal size (no font-size mark). */
export const FONT_SIZES = [
  { value: '9pt', label: 'Small' },
  { value: '', label: 'Normal' },
  { value: '14pt', label: 'Large' },
  { value: '18pt', label: 'Extra large' },
];

const MERGE_RE = /\{\{\s*[#/^]?[\w.]+\s*\}\}/g;

/** Highlights {{merge.fields}} and {{#section}} tags without changing the stored HTML, so templates stay plain text. */
const MergeFieldHighlight = Extension.create({
  name: 'yxMergeFieldHighlight',
  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('yxMergeFieldHighlight'),
        props: {
          decorations(state) {
            const decos: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (!node.isText || !node.text) return;
              for (const m of node.text.matchAll(MERGE_RE)) {
                decos.push(Decoration.inline(pos + m.index, pos + m.index + m[0].length, { class: 'yx-editor__merge' }));
              }
            });
            return DecorationSet.create(state.doc, decos);
          },
        },
      }),
    ];
  },
});

export interface RichTextEditorProps {
  /** HTML. */
  value?: string;
  defaultValue?: string;
  onChange?: (html: string) => void;
  /** When focus leaves the text (a box that saves itself, e.g. 1:1 notes). Not called for the toolbar's own buttons. */
  onBlur?: () => void;
  placeholder?: string;
  /** Shows the formatted content without the toolbar. */
  readOnly?: boolean;
  disabled?: boolean;
  required?: boolean;
  /** Fields offered by "Insert field". Pass [] to hide the button. */
  mergeFields?: MergeField[];
  /** Buttons this place can't keep, e.g. letters hide 'code' and RICH_TOOLS. */
  hide?: EditorTool[];
  /**
   * @mention: the same people (and scope) this screen's PersonPicker offers, as a list or as a search the server
   * answers as the person types (a large directory). Without it there is no @mention.
   */
  people?: PersonOption[] | ((query: string) => Promise<PersonOption[]>);
  /**
   * Pasted, dropped or chosen pictures and files go through the screen's file upload. Resolve only once the file is stored
   * and virus-scanned clean, with its id and its YukthiX link (/api/v1/…/files/<id>, origin optional); reject with an Error
   * whose message says what to do. Without it pictures and files can't be added.
   */
  upload?: (file: File) => Promise<{ id: string; url: string }>;
  /** Attachment types (MIME). Pictures go inline, anything else becomes a file chip. Default: pictures and PDF. */
  accept?: string[];
  /** Bytes. Default 10 MB, as FileUpload. */
  maxSize?: number;
  /** Where a saved /api/v1/…/files/<id> loads from on this screen, e.g. (p) => apiOrigin + p. The saved HTML keeps the path. */
  fileUrl?: (path: string) => string | Promise<string>;
  id?: string;
  /** Needed only outside a FormField. */
  'aria-label'?: string;
  className?: string;
}

/** True when the editor's HTML has no words, picture or file (an emptied box still holds <p></p>). */
export function richTextIsEmpty(html: string): boolean {
  if (/<img\b|data-type="(?:file|mention)"/.test(html)) return false;
  return !html.replace(/<[^>]*>/g, '').replace(/&nbsp;|\u00a0/g, ' ').trim();
}

/** The words of rich text, for a one-line place (a list row, a quote); plain text as it is. */
export function richTextPlain(html: string): string {
  if (!/<[a-z][^>]*>/i.test(html)) return html.trim();
  const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };
  return html
    .replace(/<(?:br|\/p|\/li|\/h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ENT[e]!)
    .trim();
}

/** How many characters of words the HTML holds (the server counts the same for its limits). */
export function richTextLength(html: string): number {
  return richTextPlain(html).length;
}

/** What a screen hands its rich text boxes (answer 3328): who may be @mentioned, how files go up and how they load. */
export type RichTextSupport = Pick<RichTextEditorProps, 'people' | 'upload' | 'fileUrl'>;

/** Letter and message editor (TipTap). Put it inside <FormField> for label, help and error. */
export function RichTextEditor({
  value,
  defaultValue = '',
  onChange,
  onBlur,
  placeholder = 'Start typing',
  readOnly,
  disabled,
  required,
  mergeFields = DEFAULT_MERGE_FIELDS,
  hide,
  people,
  upload,
  accept = EDITOR_ATTACH_TYPES,
  maxSize = 10 * 1024 * 1024,
  fileUrl = same,
  id,
  'aria-label': ariaLabel,
  className,
}: RichTextEditorProps) {
  const { controlProps } = useFieldControl({ id, required, disabled });
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onBlurRef = useRef(onBlur);
  onBlurRef.current = onBlur;
  const rootRef = useRef<HTMLDivElement>(null);
  const [labelId, setLabelId] = useState<string | undefined>();
  const peopleRef = useRef(people);
  peopleRef.current = people;
  const [mention, setMention] = useState<MentionState | null>(null);
  const mentionRef = useRef(mention);
  mentionRef.current = mention;
  const [busy, setBusy] = useState<{ key: number; name: string }[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const addRef = useRef<(files: File[], pos?: number) => void>(() => undefined);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: true } }),
      TextStyleWithFont,
      Color,
      FontSize,
      FontClass,
      Highlight.configure({ multicolor: true }),
      Placeholder.configure({ placeholder }),
      MergeFieldHighlight,
      AlignClass.configure({ types: ['heading', 'paragraph'], alignments: EDITOR_ALIGNMENTS.map((a) => a.value) }),
      TableKit.configure({ table: { resizable: false } }),
      FileImage.configure({ fileUrl }),
      FileChip.configure({ fileUrl }),
      FileHandler.configure({ onPaste: (_e, files) => addRef.current(files), onDrop: (_e, files, pos) => addRef.current(files, pos) }),
      Mention.configure({
        HTMLAttributes: { class: 'yx-mention' },
        suggestion: {
          allow: () => Boolean(peopleRef.current),
          items: async ({ query }) => {
            const from = peopleRef.current;
            const list = typeof from === 'function' ? await from(query).catch(() => []) : (from ?? []).filter((p) => matches(p, query));
            return list.filter((p) => !p.disabled).slice(0, 8);
          },
          render: () => {
            const show = (p: { items: PersonOption[]; query: string; command: (a: { id: string; label: string }) => void; clientRect?: (() => DOMRect | null) | null }) =>
              setMention((was) => ({ items: p.items, query: p.query, index: was && was.query === p.query ? was.index : 0, rect: p.clientRect?.() ?? null, pick: (o) => p.command({ id: o.id, label: o.name }) }));
            return {
              onStart: show,
              onUpdate: show,
              onExit: () => setMention(null),
              onKeyDown: ({ event }) => {
                const m = mentionRef.current;
                if (!m) return false;
                if (event.key === 'Escape') return setMention(null), true;
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  const n = m.items.length || 1;
                  setMention({ ...m, index: (m.index + (event.key === 'ArrowDown' ? 1 : n - 1)) % n });
                  return true;
                }
                if (event.key === 'Enter' || event.key === 'Tab') {
                  const o = m.items[m.index];
                  if (o) m.pick(o);
                  return Boolean(o);
                }
                return false;
              },
            };
          },
        },
      }),
    ],
    content: textAsHtml(value ?? defaultValue),
    editable: !readOnly && !disabled,
    onUpdate: ({ editor: e }) => onChangeRef.current?.(e.getHTML()),
    onBlur: ({ event }) => {
      // Clicking the toolbar of the same box is not leaving it.
      const to = (event as FocusEvent).relatedTarget as HTMLElement | null;
      if (to && rootRef.current?.contains(to)) return;
      onBlurRef.current?.();
    },
  });

  // A <label for> can't name a contenteditable, so point aria-labelledby at the FormField label.
  useEffect(() => {
    const lbl = Array.from(document.getElementsByTagName('label')).find((l) => l.htmlFor === controlProps.id);
    if (!lbl) return;
    if (!lbl.id) lbl.id = `${controlProps.id}-label`;
    setLabelId(lbl.id);
  }, [controlProps.id]);

  const invalid = controlProps['aria-invalid'];
  const describedBy = controlProps['aria-describedby'];
  useEffect(() => {
    if (!editor) return;
    const attributes: Record<string, string> = {
      id: controlProps.id,
      class: 'yx-editor__content',
      role: 'textbox',
      'aria-multiline': 'true',
    };
    if (labelId) attributes['aria-labelledby'] = labelId;
    else if (ariaLabel) attributes['aria-label'] = ariaLabel;
    if (describedBy) attributes['aria-describedby'] = describedBy;
    if (invalid) attributes['aria-invalid'] = 'true';
    if (required) attributes['aria-required'] = 'true';
    if (readOnly || disabled) attributes['aria-readonly'] = 'true';
    editor.setOptions({ editorProps: { ...editor.options.editorProps, attributes } });
    editor.setEditable(!readOnly && !disabled, false);
  }, [editor, controlProps.id, labelId, ariaLabel, describedBy, invalid, required, readOnly, disabled]);

  // Controlled value from outside (e.g. switching templates).
  useEffect(() => {
    if (editor && value != null && value !== editor.getHTML()) editor.commands.setContent(textAsHtml(value), { emitUpdate: false });
  }, [editor, value]);

  // Pasted, dropped or chosen files: checked here for type and size, then stored and scanned by the screen before they show.
  addRef.current = (files, pos) => {
    if (!editor) return;
    setProblems([]);
    for (const f of files) {
      const say = (msg: string) => setProblems((p) => [...p, msg]);
      if (!upload || readOnly || disabled) {
        say(`${f.name} can't be added here.`);
        continue;
      }
      if (!accept.includes(f.type)) {
        say(`${f.name} can't be added. Use ${typesLabel(accept)}.`);
        continue;
      }
      if (f.size > maxSize) {
        say(`${f.name} is larger than ${formatBytes(maxSize)}. Make it smaller and add it again.`);
        continue;
      }
      const key = ++uploads;
      setBusy((b) => [...b, { key, name: f.name }]);
      upload(f)
        .then((r) => {
          if (!isFile(r.url, r.id)) throw new Error('it did not come back as a YukthiX file.');
          const path = pathOf(r.url);
          const node = EDITOR_IMAGE_TYPES.includes(f.type)
            ? { type: 'image', attrs: { src: path, fileId: r.id, alt: f.name } }
            : { type: 'fileChip', attrs: { fileId: r.id, name: f.name, mime: f.type, size: String(f.size), href: path } };
          if (pos != null) editor.chain().insertContentAt(pos, node).run();
          else editor.chain().focus().insertContent(node).run();
        })
        .catch((e: unknown) => say(`${f.name} was not added: ${e instanceof Error ? e.message : 'try again.'}`))
        .finally(() => setBusy((b) => b.filter((x) => x.key !== key)));
    }
  };
  const fileInput = useRef<HTMLInputElement>(null);
  const [picking, setPicking] = useState<string[]>(accept);
  const pick = (kind: 'image' | 'file') => {
    setPicking(kind === 'image' ? accept.filter((t) => EDITOR_IMAGE_TYPES.includes(t)) : accept);
    // The input's accept is set before the dialog opens.
    setTimeout(() => fileInput.current?.click(), 0);
  };

  return (
    <div
      ref={rootRef}
      className={cx('yx-editor', className)}
      data-invalid={invalid}
      data-readonly={readOnly || undefined}
      data-disabled={disabled || undefined}
    >
      {editor && !readOnly && (
        <Toolbar
          editor={editor}
          mergeFields={mergeFields}
          hide={[...(hide ?? []), ...(people ? [] : (['mention'] as const)), ...(upload ? [] : (['image', 'file'] as const))]}
          disabled={disabled}
          pick={pick}
          canPictures={accept.some((t) => EDITOR_IMAGE_TYPES.includes(t))}
        />
      )}
      <EditorContent editor={editor} className="yx-editor__area" />
      {upload && !readOnly && (
        <input ref={fileInput} type="file" hidden multiple accept={picking.join(',')} onChange={(e) => (addRef.current([...(e.target.files ?? [])]), (e.target.value = ''))} />
      )}
      {(busy.length > 0 || problems.length > 0) && (
        <div className="yx-editor__status" aria-live="polite">
          {busy.map((b) => (
            <p key={b.key} className="yx-editor__status-line">
              <Icon icon={ShieldCheck} size="sm" />
              Uploading {b.name} and checking it for viruses
            </p>
          ))}
          {problems.map((p) => (
            <p key={p} className="yx-editor__status-line yx-editor__status-line--error" role="alert">
              <Icon icon={AlertCircle} size="sm" />
              {p}
            </p>
          ))}
        </div>
      )}
      {mention && <MentionList state={mention} onHover={(index) => setMention({ ...mention, index })} />}
    </div>
  );
}

let uploads = 0;

interface MentionState {
  items: PersonOption[];
  query: string;
  index: number;
  rect: DOMRect | null;
  pick: (p: PersonOption) => void;
}

/** The @mention list, under the caret: only the people this screen's picker offers. */
function MentionList({ state, onHover }: { state: MentionState; onHover: (i: number) => void }) {
  const r = state.rect;
  return (
    <div className="yx-editor__mentions" role="listbox" aria-label="People to mention" style={r ? { top: r.bottom, left: r.left } : undefined}>
      {state.items.length === 0 ? (
        <p className="yx-editor__mentions-empty">No one in your list matches “{state.query}”.</p>
      ) : (
        state.items.map((p, i) => (
          <div
            key={p.id}
            role="option"
            aria-selected={i === state.index}
            className="yx-editor__mention-option"
            onMouseEnter={() => onHover(i)}
            // Keep the caret in the text while choosing.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => state.pick(p)}
          >
            <PersonLabel name={p.name} src={p.photoUrl} secondary={[p.role, p.department].filter(Boolean).join(' · ') || undefined} />
          </div>
        ))
      )}
    </div>
  );
}

type Chain = ReturnType<Editor['chain']>;
interface Tool {
  key: EditorTool;
  label: string;
  icon: IconComponent;
  /** Toggles have a pressed state; undo and redo don't. */
  active?: boolean;
  disabled?: boolean;
  apply?: (c: Chain) => Chain;
  /** Something other than an editor command, e.g. opening the file chooser. */
  act?: () => void;
  /** A picker: its panel opens in a popover. */
  panel?: (close: () => void) => ReactNode;
}
type Slot = Tool | 'divider';

function Toolbar({
  editor,
  mergeFields,
  hide = [],
  disabled,
  pick,
  canPictures,
}: {
  editor: Editor;
  mergeFields: MergeField[];
  hide?: readonly EditorTool[];
  disabled?: boolean;
  pick: (kind: 'image' | 'file') => void;
  canPictures: boolean;
}) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      bullet: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      highlight: (e.getAttributes('highlight').color as string | undefined) ?? '',
      color: (e.getAttributes('textStyle').color as string | undefined) ?? '',
      fontSize: (e.getAttributes('textStyle').fontSize as string | undefined) ?? '',
      align: (['center', 'right', 'left'].find((a) => e.isActive({ textAlign: a })) ?? '') as string,
      font: (e.getAttributes('textStyle').fontClass as string | undefined) ?? '',
      table: e.isActive('table'),
      quote: e.isActive('blockquote'),
      code: e.isActive('code'),
      link: e.isActive('link'),
      href: (e.getAttributes('link').href as string | undefined) ?? '',
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  // Which picker is open, and whether from its own button or from the "More formatting" menu.
  const [picker, setPicker] = useState<{ key: EditorTool; at: 'bar' | 'more' } | null>(null);
  const close = () => setPicker(null);
  // TipTap gives the editor focus on the next animation frame. A menu or popover that closes because of the action must
  // not then move focus back to its button: which came last depended on timing (it lost under load). An action marks it.
  const editorTakesFocus = useRef(false);
  const run = (fn: (c: Chain) => Chain) => {
    editorTakesFocus.current = true;
    // Focus now, not on TipTap's next animation frame: a late frame took focus from a picker opened just after (its
    // popover then closed by itself, and under load the colour or highlight was never chosen).
    editor.view.focus();
    return fn(editor.chain().focus()).run();
  };
  const keepEditorFocus = (e: Event, also = false) => {
    if (editorTakesFocus.current || also) e.preventDefault();
    editorTakesFocus.current = false;
  };

  const groups: Tool[][] = [
    [
      { key: 'bold', label: 'Bold', icon: Bold, active: s.bold, apply: (c) => c.toggleBold() },
      { key: 'italic', label: 'Italic', icon: Italic, active: s.italic, apply: (c) => c.toggleItalic() },
      { key: 'underline', label: 'Underline', icon: Underline, active: s.underline, apply: (c) => c.toggleUnderline() },
      { key: 'strike', label: 'Strikethrough', icon: Strikethrough, active: s.strike, apply: (c) => c.toggleStrike() },
    ],
    [
      { key: 'heading2', label: 'Heading 2', icon: Heading2, active: s.h2, apply: (c) => c.toggleHeading({ level: 2 }) },
      { key: 'heading3', label: 'Heading 3', icon: Heading3, active: s.h3, apply: (c) => c.toggleHeading({ level: 3 }) },
      { key: 'bulletList', label: 'Bulleted list', icon: List, active: s.bullet, apply: (c) => c.toggleBulletList() },
      { key: 'orderedList', label: 'Numbered list', icon: ListOrdered, active: s.ordered, apply: (c) => c.toggleOrderedList() },
    ],
    [
      {
        key: 'highlight',
        label: 'Highlight',
        icon: Highlighter,
        active: Boolean(s.highlight),
        panel: (done) => (
          <Swatches label="Highlight" none="No highlight" colours={HIGHLIGHT_COLOURS} value={s.highlight} onPick={(v) => (run((c) => (v ? c.setHighlight({ color: v }) : c.unsetHighlight())), done())} />
        ),
      },
      {
        key: 'color',
        label: 'Text colour',
        icon: Baseline,
        active: Boolean(s.color),
        panel: (done) => (
          <Swatches label="Text colour" none="Default colour" colours={TEXT_COLOURS} value={s.color} onPick={(v) => (run((c) => (v ? c.setColor(v) : c.unsetColor())), done())} />
        ),
      },
      {
        key: 'fontSize',
        label: 'Font size',
        icon: ALargeSmall,
        active: Boolean(s.fontSize),
        panel: () => (
          <div className="yx-editor__panel">
            <Segment label="Font size" options={FONT_SIZES} value={s.fontSize} onChange={(v) => (v ? editor.chain().setFontSize(v).run() : editor.chain().unsetFontSize().run())} />
          </div>
        ),
      },
    ],
    [
      {
        key: 'align',
        label: 'Alignment',
        icon: s.align === 'center' ? AlignCenter : s.align === 'right' ? AlignRight : AlignLeft,
        active: Boolean(s.align && s.align !== 'left'),
        panel: () => (
          <div className="yx-editor__panel">
            <Segment label="Alignment" options={EDITOR_ALIGNMENTS} value={s.align || 'left'} onChange={(v) => editor.chain().focus().setTextAlign(v).run()} />
          </div>
        ),
      },
      {
        key: 'font',
        label: 'Font',
        icon: Type,
        active: Boolean(s.font),
        panel: () => (
          <div className="yx-editor__panel">
            <Segment label="Font" orientation="vertical" options={EDITOR_FONTS} value={s.font} onChange={(v) => editor.chain().focus().setMark('textStyle', { fontClass: v || null }).removeEmptyTextStyle().run()} />
          </div>
        ),
      },
      { key: 'table', label: 'Table', icon: Table, active: s.table, panel: (done) => <TablePanel editor={editor} run={run} done={done} /> },
      { key: 'emoji', label: 'Emoji', icon: Smile, panel: (done) => <EmojiPanel onPick={(e) => (run((c) => c.insertContent(e)), done())} /> },
    ],
    [
      {
        key: 'mention',
        label: 'Mention someone',
        icon: AtSign,
        // The list opens after "@" typed at the start of a word.
        apply: (c) => {
          const at = editor.state.selection.from;
          const before = editor.state.doc.textBetween(Math.max(0, at - 1), at);
          return c.insertContent(before && !/\s/.test(before) ? ' @' : '@');
        },
      },
      ...(canPictures ? [{ key: 'image' as const, label: 'Add picture', icon: ImagePlus, act: () => pick('image') }] : []),
      { key: 'file', label: 'Attach file', icon: Paperclip, act: () => pick('file') },
    ],
    [
      { key: 'quote', label: 'Quote', icon: Quote, active: s.quote, apply: (c) => c.toggleBlockquote() },
      { key: 'link', label: 'Link', icon: Link2, active: s.link, panel: (done) => <LinkPanel editor={editor} active={s.link} href={s.href} done={done} /> },
      { key: 'code', label: 'Code', icon: Code, active: s.code, apply: (c) => c.toggleCode() },
    ],
    [
      { key: 'undo', label: 'Undo', icon: Undo2, disabled: !s.canUndo, apply: (c) => c.undo() },
      { key: 'redo', label: 'Redo', icon: Redo2, disabled: !s.canRedo, apply: (c) => c.redo() },
    ],
  ];
  const slots: Slot[] = groups
    .map((g) => g.filter((t) => !hide.includes(t.key)))
    .filter((g) => g.length)
    .flatMap((g, i) => (i ? ['divider' as const, ...g] : g));

  // Buttons that don't fit move into "More formatting". Each slot's right edge is measured once with all of them shown
  // (the buttons don't change size), so a resize only recounts.
  const toolsRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLButtonElement>(null);
  const ends = useRef<number[]>([]);
  const measuredFor = useRef('');
  const [shown, setShown] = useState(slots.length);
  const refocus = useRef(false);
  const key = slots.map((t) => (t === 'divider' ? '|' : t.key)).join();
  useLayoutEffect(() => {
    const el = toolsRef.current;
    if (!el) return;
    if (measuredFor.current !== key) {
      if (shown !== slots.length) {
        setShown(slots.length);
        return;
      }
      measuredFor.current = key;
      ends.current = [];
    }
    const fit = () => {
      // Measured once laid out (a hidden toolbar measures 0), while every slot is still shown.
      if (!ends.current[slots.length - 1]) {
        const kids = [...el.children] as HTMLElement[];
        ends.current = kids.slice(0, slots.length).map((k) => k.offsetLeft - kids[0].offsetLeft + k.offsetWidth);
      }
      const e = ends.current;
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      let n = slots.length;
      if (e[n - 1] > el.clientWidth) {
        // The first slot is always a button: "More formatting" is as wide.
        const room = el.clientWidth - e[0] - gap;
        while (n > 0 && (e[n - 1] > room || slots[n - 1] === 'divider')) n--;
      }
      setShown((was) => {
        if (n < was && [...el.children].slice(n, was).some((k) => k.contains(document.activeElement))) refocus.current = true;
        return n;
      });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- slots change with key
  }, [key, shown]);
  useEffect(() => {
    if (refocus.current) moreRef.current?.focus();
    refocus.current = false;
  }, [shown]);

  const visible = slots.slice(0, shown);
  const extra = slots.slice(shown);
  while (extra[0] === 'divider') extra.shift();
  const morePanel = picker?.at === 'more' ? slots.find((t): t is Tool => t !== 'divider' && t.key === picker.key)?.panel : undefined;

  return (
    <div className="yx-editor__toolbar" role="toolbar" aria-label="Formatting">
      <div className="yx-editor__tools" ref={toolsRef}>
        {visible.map((t, i) =>
          t === 'divider' ? (
            <span key={`d${i}`} className="yx-editor__divider" aria-hidden="true" />
          ) : t.panel ? (
            <Popover key={t.key} open={picker?.key === t.key && picker.at === 'bar'} onOpenChange={(o) => { if (o) editorTakesFocus.current = false; setPicker(o ? { key: t.key, at: 'bar' } : null); }}>
              <PopoverTrigger asChild>
                <IconButton icon={t.icon} label={t.label} aria-pressed={t.active} disabled={disabled} />
              </PopoverTrigger>
              <PopoverContent className={t.key === 'link' ? 'yx-editor__link' : undefined} onCloseAutoFocus={(e) => keepEditorFocus(e)}>
                {t.panel(close)}
              </PopoverContent>
            </Popover>
          ) : (
            <IconButton key={t.key} icon={t.icon} label={t.label} aria-pressed={t.active} disabled={disabled || t.disabled} onClick={() => (t.act ? t.act() : run(t.apply!))} />
          ),
        )}
        {extra.length > 0 && (
          <Popover open={Boolean(morePanel)} onOpenChange={(o) => !o && close()}>
            <Menu onOpenChange={(o) => o && (editorTakesFocus.current = false)}>
              <PopoverAnchor asChild>
                <MenuTrigger asChild>
                  <IconButton ref={moreRef} icon={MoreHorizontal} label="More formatting" disabled={disabled} />
                </MenuTrigger>
              </PopoverAnchor>
              {/* A picker chosen here opens in a popover by this button; the menu mustn't take focus back first. */}
              <MenuContent align="end" onCloseAutoFocus={(e) => keepEditorFocus(e, picker?.at === 'more')}>
                {extra.map((t, i) =>
                  t === 'divider' ? (
                    <MenuSeparator key={`d${i}`} />
                  ) : t.panel ? (
                    <MenuItem key={t.key} icon={t.icon} onSelect={() => setPicker({ key: t.key, at: 'more' })}>
                      {t.label}
                    </MenuItem>
                  ) : t.active === undefined ? (
                    <MenuItem key={t.key} icon={t.icon} disabled={t.disabled} onSelect={() => (t.act ? t.act() : run(t.apply!))}>
                      {t.label}
                    </MenuItem>
                  ) : (
                    <MenuCheckboxItem key={t.key} checked={t.active} onSelect={() => run(t.apply!)}>
                      {t.label}
                    </MenuCheckboxItem>
                  ),
                )}
              </MenuContent>
            </Menu>
            <PopoverContent align="end" className={picker?.key === 'link' ? 'yx-editor__link' : undefined} onCloseAutoFocus={(e) => keepEditorFocus(e)}>
              {morePanel?.(close)}
            </PopoverContent>
          </Popover>
        )}
      </div>
      {mergeFields.length > 0 && (
        <Menu onOpenChange={(o) => o && (editorTakesFocus.current = false)}>
          <MenuTrigger asChild>
            <Button size="sm" icon={Braces} disabled={disabled}>
              Insert field
            </Button>
          </MenuTrigger>
          <MenuContent align="end" onCloseAutoFocus={(e) => keepEditorFocus(e)}>
            {mergeFields.map((f) => (
              <MenuItem key={f.value} onSelect={() => run((c) => c.insertContent(`{{${f.value}}}`))} shortcut={<code>{`{{${f.value}}}`}</code>}>
                {f.label}
              </MenuItem>
            ))}
          </MenuContent>
        </Menu>
      )}
    </div>
  );
}

/** Table actions: only the ones that apply where the cursor is (merge needs two or more cells selected). */
function TablePanel({ editor, run, done }: { editor: Editor; run: (fn: (c: Chain) => Chain) => boolean; done: () => void }) {
  const actions: [string, (c: Chain) => Chain][] = editor.isActive('table')
    ? [
        ['Add row above', (c) => c.addRowBefore()],
        ['Add row below', (c) => c.addRowAfter()],
        ['Delete row', (c) => c.deleteRow()],
        ['Add column left', (c) => c.addColumnBefore()],
        ['Add column right', (c) => c.addColumnAfter()],
        ['Delete column', (c) => c.deleteColumn()],
        ['Merge cells', (c) => c.mergeCells()],
        ['Split cell', (c) => c.splitCell()],
        ['Header row on or off', (c) => c.toggleHeaderRow()],
        ['Delete table', (c) => c.deleteTable()],
      ]
    : [['Insert table', (c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true })]];
  return (
    <div className="yx-editor__panel yx-editor__actions" role="group" aria-label="Table">
      {actions
        .filter(([, f]) => f(editor.can().chain()).run())
        .map(([label, f]) => (
          <Button key={label} size="sm" onClick={() => (run(f), done())}>
            {label}
          </Button>
        ))}
    </div>
  );
}

function EmojiPanel({ onPick }: { onPick: (e: string) => void }) {
  return (
    <div className="yx-editor__panel" role="group" aria-label="Emoji">
      <div className="yx-editor__emoji">
        {EDITOR_EMOJI.map((e) => (
          <button key={e.value} type="button" className="yx-editor__swatch yx-editor__emoji-button" aria-label={e.label} title={e.label} onClick={() => onPick(e.value)}>
            {e.value}
          </button>
        ))}
      </div>
    </div>
  );
}

function Swatches({ label, none, colours, value, onPick }: { label: string; none: string; colours: { value: string; label: string }[]; value: string; onPick: (v: string | null) => void }) {
  const current = value.toUpperCase();
  return (
    <div className="yx-editor__panel" role="group" aria-label={label}>
      <div className="yx-editor__swatches">
        {colours.map((c) => (
          <button key={c.value} type="button" className="yx-editor__swatch" style={{ background: c.value }} aria-label={c.label} aria-pressed={current === c.value} title={c.label} onClick={() => onPick(c.value)}>
            {current === c.value && <Icon icon={Check} size="sm" />}
          </button>
        ))}
      </div>
      <Button size="sm" disabled={!value} onClick={() => onPick(null)}>
        {none}
      </Button>
    </div>
  );
}

const SAFE_HREF = /^(https:\/\/|mailto:)\S+$/i;

function LinkPanel({ editor, active, href, done }: { editor: Editor; active: boolean; href: string; done: () => void }) {
  const [text, setText] = useState(href);
  const [error, setError] = useState<string | null>(null);
  const apply = () => {
    const url = text.trim();
    if (!SAFE_HREF.test(url)) {
      setError('Enter a full address starting with https:// or mailto:');
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
    done();
  };
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
    >
      <FormField label="Link address" error={error}>
        <TextField type="url" value={text} onChange={setText} placeholder="https://" autoFocus />
      </FormField>
      <div className="yx-editor__link-actions">
        {active && (
          <Button
            size="sm"
            onClick={() => {
              editor.chain().focus().extendMarkRange('link').unsetLink().run();
              done();
            }}
          >
            Remove link
          </Button>
        )}
        <Button size="sm" variant="primary" type="submit">
          Apply link
        </Button>
      </div>
    </form>
  );
}
