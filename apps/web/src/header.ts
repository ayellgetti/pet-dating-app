import { createContext } from 'react';

/** The place in the app header, beside the bell, where a screen may put its own button. */
export const HeaderSlot = createContext<HTMLElement | null>(null);
