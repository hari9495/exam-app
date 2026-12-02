import { useEffect, useState, type ReactNode } from 'react';
import {
  AArrowDown,
  AArrowUp,
  Accessibility,
  ALargeSmall,
  Focus,
  LetterText,
  MousePointer2,
  Pause,
  RotateCcw,
  Underline,
  UnfoldVertical,
  type LucideIcon,
} from 'lucide-react';
import { Button, IconButton } from './button';
import { Icon } from './foundations';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import { Segment } from './segment';
import { useToastIfAny } from './notify';
import { useYxT } from '../i18n';
import {
  DEFAULT_ACCESSIBILITY,
  TEXT_SIZES,
  applyAccessibility,
  parseAccessibility,
  readAccessibility,
  writeAccessibility,
  type AccessibilityPrefs,
  type SwitchKey,
} from '../lib/accessibility-prefs';

/* ======================= Accessibility menu (answers 2330 to 2334) ======================= */

export * from '../lib/accessibility-prefs';
export interface UseAccessibilityOptions {
  /** Signed in: saves the choices on the person's account (PATCH /users/me). A rejection is shown as an error toast. */
  onSave?: (p: AccessibilityPrefs) => Promise<unknown> | void;
}

/**
 * The Accessibility menu's state: read from this browser at first, applied to <html> and kept in this browser on every
 * change, and saved on the account when `onSave` is given. `adopt` takes the account's saved choices (they win).
 */
export function useAccessibility({ onSave }: UseAccessibilityOptions = {}) {
  // 2950: the menu's words in the reader's language.
  const ta = useYxT('a11y');
  const [prefs, setPrefs] = useState<AccessibilityPrefs>(DEFAULT_ACCESSIBILITY);
  const toasts = useToastIfAny();
  useEffect(() => {
    setPrefs(readAccessibility());
  }, []);
  const use = (p: AccessibilityPrefs) => {
    setPrefs(p);
    applyAccessibility(p);
    writeAccessibility(p);
  };
  const change = (p: AccessibilityPrefs) => {
    use(p);
    const saving = onSave?.(p);
    if (saving)
      saving.catch(() =>
        toasts?.toast({ tone: 'error', title: ta('notSaved'), description: ta('notSavedText') }),
      );
  };
  /** The account's saved choices; null (never saved) keeps what this browser has. */
  const adopt = (saved: unknown) => {
    if (saved != null) use(parseAccessibility(saved));
  };
  return { prefs, setPrefs: change, adopt };
}

/* ---------- the panel: a grid of tiles in groups (answer 2334, india.gov.in's Accessibility Tools layout) ---------- */

interface TileProps {
  icon: LucideIcon;
  children: ReactNode;
  onClick: () => void;
  /** An on/off tile; omit for an action (Bigger text). */
  pressed?: boolean;
}

export function AccessibilityTile({ icon, children, onClick, pressed }: TileProps) {
  const ta = useYxT('a11y');
  return (
    <button type="button" className="yx-a11y-tile" aria-pressed={pressed} onClick={onClick}>
      <Icon icon={icon} size="md" />
      <span className="yx-a11y-tile__label">{children}</span>
      {pressed !== undefined && <span className="yx-a11y-tile__state" aria-hidden="true">{pressed ? ta('on') : ta('off')}</span>}
    </button>
  );
}

function Group({ title, name, children }: { title: string; name: string; children: ReactNode }) {
  const id = `yx-a11y-${name}`;
  return (
    <section className="yx-a11y__group" aria-labelledby={id}>
      <h3 id={id} className="yx-a11y__group-title">
        {title}
      </h3>
      {children}
    </section>
  );
}

export interface AccessibilityPanelProps {
  value: AccessibilityPrefs;
  onChange: (p: AccessibilityPrefs) => void;
}

/** The Accessibility tools: Contrast, Text size, Text spacing and Line height, Others, and Reset all. */
export function AccessibilityPanel({ value, onChange }: AccessibilityPanelProps) {
  // 2950: the panel in the reader's language.
  const ta = useYxT('a11y');
  const toasts = useToastIfAny();
  const set = (patch: Partial<AccessibilityPrefs>) => onChange({ ...value, ...patch });
  const at = TEXT_SIZES.indexOf(value.textSize);
  const step = (d: number) => set({ textSize: TEXT_SIZES[Math.min(TEXT_SIZES.length - 1, Math.max(0, at + d))] });
  const toggle = (k: SwitchKey) => () => set({ [k]: !value[k] });
  const sizeNote = at === TEXT_SIZES.length - 1 ? ta('largest') : at === 0 ? ta('smallest') : '';
  return (
    <div className="yx-a11y">
      <Group name="contrast" title={ta('contrast')}>
        <Segment
          label={ta('contrast')}
          options={[
            { value: 'normal', label: ta('normal') },
            { value: 'high', label: ta('high') },
          ]}
          value={value.contrast}
          onChange={(contrast) => set({ contrast })}
        />
      </Group>
      <Group name="text-size" title={ta('textSize')}>
        <div className="yx-a11y__tiles">
          <AccessibilityTile icon={AArrowUp} onClick={() => step(1)}>
            {ta('bigger')}
          </AccessibilityTile>
          <AccessibilityTile icon={AArrowDown} onClick={() => step(-1)}>
            {ta('smaller')}
          </AccessibilityTile>
          <AccessibilityTile icon={ALargeSmall} onClick={() => set({ textSize: 100 })}>
            {ta('normalSize')}
          </AccessibilityTile>
        </div>
        <p className="yx-a11y__note" role="status">
          {`${ta('sizeNote', { n: value.textSize })}${sizeNote}`}
        </p>
      </Group>
      <Group name="text-spacing-and-line-height" title={ta('spacing')}>
        <div className="yx-a11y__tiles">
          <AccessibilityTile icon={LetterText} pressed={value.textSpacing} onClick={toggle('textSpacing')}>
            {ta('textSpacing')}
          </AccessibilityTile>
          <AccessibilityTile icon={UnfoldVertical} pressed={value.lineHeight} onClick={toggle('lineHeight')}>
            {ta('lineHeight')}
          </AccessibilityTile>
        </div>
      </Group>
      <Group name="others" title={ta('others')}>
        <div className="yx-a11y__tiles">
          <AccessibilityTile icon={MousePointer2} pressed={value.bigCursor} onClick={toggle('bigCursor')}>
            {ta('bigCursor')}
          </AccessibilityTile>
          <AccessibilityTile icon={Pause} pressed={value.reduceMotion} onClick={toggle('reduceMotion')}>
            {ta('reduceMotion')}
          </AccessibilityTile>
          <AccessibilityTile icon={Focus} pressed={value.strongFocus} onClick={toggle('strongFocus')}>
            {ta('strongFocus')}
          </AccessibilityTile>
          <AccessibilityTile icon={Underline} pressed={value.underlineLinks} onClick={toggle('underlineLinks')}>
            {ta('underline')}
          </AccessibilityTile>
        </div>
      </Group>
      <div className="yx-a11y__foot">
        <Button
          icon={RotateCcw}
          onClick={() => {
            onChange({ ...DEFAULT_ACCESSIBILITY });
            toasts?.toast({ tone: 'success', title: ta('resetDone') });
          }}
        >
          {ta('reset')}
        </Button>
      </div>
    </div>
  );
}

export interface AccessibilityMenuProps {
  /** Controlled (signed in: from useAccessibility with onSave). Omit both to keep the choices in this browser only. */
  value?: AccessibilityPrefs;
  onChange?: (p: AccessibilityPrefs) => void;
  defaultOpen?: boolean;
}

/**
 * The Accessibility button and its panel, on the staff top bar, the sign-in, candidate and careers pages and the exam
 * screens (answer 2331). A company can never turn it off, so it has no "hidden" option.
 */
export function AccessibilityMenu({ value, onChange, defaultOpen }: AccessibilityMenuProps) {
  const ta = useYxT('a11y');
  const own = useAccessibility();
  const prefs = value ?? own.prefs;
  const change = onChange ?? own.setPrefs;
  return (
    <Popover defaultOpen={defaultOpen}>
      <PopoverTrigger asChild>
        <IconButton icon={Accessibility} label={ta('title')} />
      </PopoverTrigger>
      <PopoverContent className="yx-a11y-pop" align="end" aria-label={ta('title')}>
        <h2 className="yx-a11y-pop__title">{ta('title')}</h2>
        <AccessibilityPanel value={prefs} onChange={change} />
      </PopoverContent>
    </Popover>
  );
}
