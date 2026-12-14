export const CONTENT_W = 324
export const SLOT_W = 46
export const SLOT_H = 58
export const SLOT_COUNT = 6
export const SLOT_GAP = (CONTENT_W - SLOT_W * SLOT_COUNT) / (SLOT_COUNT - 1)
export const BUTTON_H = 52
export const slotX = (i: number) => i * (SLOT_W + SLOT_GAP)
