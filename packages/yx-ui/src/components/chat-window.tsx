import { type ReactNode } from 'react';
import * as RD from '@radix-ui/react-dialog';
import { Info, MessageSquareText, Minus, MoreHorizontal, X } from 'lucide-react';
import { IconButton } from './button';
import { AiBadge } from './display';
import { Icon } from './foundations';
import { Menu, MenuContent, MenuTrigger } from './menu';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import { AssistantPanel, type AssistantMessage } from './notify';

/* ---------- Chat launcher and chat window (Ask YukthiX, founder 8 Dec 2026) ---------- */

export interface ChatLauncherProps {
  /** "Open Ask YukthiX". */
  label: string;
  /** The window is open (the launcher says so to screen readers). */
  open?: boolean;
  onOpen: () => void;
}

/** The round button fixed at the bottom right of every app page that opens the chat window. Desk widths only (768+). */
export function ChatLauncher({ label, open, onOpen }: ChatLauncherProps) {
  return (
    <button type="button" className="yx-chat-launcher" aria-label={label} aria-haspopup="dialog" aria-expanded={Boolean(open)} onClick={onOpen}>
      <Icon icon={MessageSquareText} size="md" />
    </button>
  );
}

export interface ChatWindowProps {
  open: boolean;
  /** Esc, the minimise button or a click outside: the window hides and keeps its conversation. */
  onMinimise: () => void;
  /** The close button: the window hides and the next open starts a new conversation. */
  onClose: () => void;
  /** ASSISTANT_NAME. */
  title: string;
  messages: AssistantMessage[];
  onSend: (text: string) => void;
  /** Thumbs on answers that take them (each message's `noFeedback` leaves them out). */
  onFeedback?: (id: string, value: 'up' | 'down') => void;
  generating?: boolean;
  placeholder?: string;
  /** One line under the input ("Nothing is submitted until you confirm · 8 of 30 left this hour"). */
  note: ReactNode;
  /** The longer text behind the (i) beside the note. */
  about: ReactNode;
  /** MenuItems for the header's "More" menu (New conversation, Delete conversation). */
  menu?: ReactNode;
  /** An alert above the conversation (a refusal, no credits left). */
  alert?: ReactNode;
  /** Shown before the first question. */
  empty?: { title: string; description?: string };
}

/**
 * The chat window anchored at the bottom right (about 380 x 560, never taller than the screen less 32px): a header
 * with the AI mark, a menu, minimise and close; the conversation scrolling inside; the input; a one-line note. Focus
 * stays inside while it is open; the page behind stays visible.
 */
export function ChatWindow({ open, onMinimise, onClose, title, messages, onSend, onFeedback, generating, placeholder, note, about, menu, alert, empty }: ChatWindowProps) {
  return (
    <RD.Root open={open} onOpenChange={(o) => !o && onMinimise()}>
      <RD.Portal>
        <RD.Content
          className="yx-chat-window"
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            // Open straight into the message box, so the person can type (and Esc is not taken by a header tooltip).
            const box = (e.currentTarget as HTMLElement | null)?.querySelector('textarea');
            if (box) {
              e.preventDefault();
              box.focus();
            }
          }}
        >
          <header className="yx-chat-window__head">
            <RD.Title className="yx-chat-window__title">{title}</RD.Title>
            <AiBadge />
            <span className="yx-chat-window__tools">
              {menu && (
                <Menu>
                  <MenuTrigger asChild>
                    <IconButton icon={MoreHorizontal} label="Conversation options" size="sm" />
                  </MenuTrigger>
                  <MenuContent align="end">{menu}</MenuContent>
                </Menu>
              )}
              <IconButton icon={Minus} label={`Minimise ${title}`} size="sm" onClick={onMinimise} />
              <IconButton icon={X} label={`Close ${title}`} size="sm" onClick={onClose} />
            </span>
          </header>
          {alert && <div className="yx-chat-window__alert">{alert}</div>}
          <AssistantPanel title={title} framed empty={empty} messages={messages} onSend={onSend} onFeedback={onFeedback} generating={generating} placeholder={placeholder} />
          <p className="yx-chat-window__note">
            <span>{note}</span>
            <Popover>
              <PopoverTrigger asChild>
                <IconButton icon={Info} label={`About ${title}`} size="sm" />
              </PopoverTrigger>
              <PopoverContent align="end" className="yx-chat-window__about">
                {about}
              </PopoverContent>
            </Popover>
          </p>
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  );
}
