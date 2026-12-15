import { act, waitFor } from '@testing-library/react';

type EditorBox = { editor?: { commands: { setContent: (html: string, o: { emitUpdate: boolean }) => void } } };

/**
 * Answer 3328: a box that is the kit's rich text editor. jsdom has no layout, so typing into ProseMirror with userEvent
 * drops characters; this sets the editor's content as the person's typing would (plain text becomes one paragraph) and
 * fires the change, after the editor has mounted (a tick after the box).
 */
export async function typeRich(el: HTMLElement, textOrHtml: string): Promise<void> {
  const box = el as unknown as EditorBox;
  await waitFor(() => expect(box.editor).toBeTruthy());
  const html = /<[a-z][^>]*>/i.test(textOrHtml) ? textOrHtml : `<p>${textOrHtml}</p>`;
  await act(() => {
    box.editor!.commands.setContent(html, { emitUpdate: true });
  });
}
