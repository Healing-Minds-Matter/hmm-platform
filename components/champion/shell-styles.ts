const RING = 'focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-hmm-focus'

/** Square icon button in the top bar. */
export const ICON_BTN = `relative grid h-[38px] w-[38px] flex-none place-items-center rounded-[10px] text-hmm-ink-2 transition-colors hover:bg-hmm-subtle ${RING}`

/** One row of the account menu. */
export const MENU_ITEM = `flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-[13.5px] font-medium transition-colors hover:bg-hmm-subtle focus-visible:bg-hmm-subtle focus-visible:-outline-offset-2 ${RING}`

/** Half-width button at the bottom of a small pop-up. */
export const DIALOG_BTN = `h-[42px] flex-1 rounded-hmm-md px-4 text-[13.5px] font-semibold focus-visible:outline-offset-2 disabled:cursor-progress disabled:opacity-50 ${RING}`
