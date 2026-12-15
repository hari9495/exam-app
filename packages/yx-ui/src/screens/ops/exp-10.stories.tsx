import type { Meta, StoryObj } from '@storybook/react-vite';
import { PettyCashScreen } from './expenses-petty-cash';
import { PETTY_BOX, PETTY_LIST, pettyLive } from './expenses-petty-cash-samples';

// Answer 3303 (7): petty cash boxes, a box with its entries, and the off state.
const meta: Meta = { title: 'Screens/Expenses/EXP-10 · Petty cash', parameters: { layout: 'fullscreen' } };
export default meta;
type S = StoryObj;

export const Boxes: S = { render: () => <PettyCashScreen live={pettyLive()} /> };
export const Box: S = { name: 'A box (finance sees a top-up to decide)', render: () => <PettyCashScreen live={pettyLive({ box: PETTY_BOX })} /> };
export const Holder: S = { name: "The holder's box (no approving their own top-up)", render: () => <PettyCashScreen live={pettyLive({ list: { ...PETTY_LIST, finance: false }, box: { ...PETTY_BOX, entries: PETTY_BOX.entries.map((e) => ({ ...e, canDecide: false })) } })} /> };
export const Off: S = { name: 'Petty cash off', render: () => <PettyCashScreen live={pettyLive({ list: { enabled: false, finance: false, boxes: [] } })} /> };
export const Loading: S = { render: () => <PettyCashScreen live={pettyLive({ state: 'loading', list: null })} /> };
