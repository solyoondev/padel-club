export const CATEGORIES = [
    'PRINCIPIANTE',
    'D8', 'D7', 'D6', 'D5', 'D4', 'D3', 'D2', 'D1',
    'C9', 'C8', 'C7', 'C6', 'C5', 'C4', 'C3', 'C2', 'C1',
] as const;

export type Category = (typeof CATEGORIES)[number];