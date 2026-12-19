export interface SpecialCharacterItem {
    value: string;
    /** The character's name, such as "Copyright sign". */
    label: string;
    /** The group it belongs to, such as "Currency symbol"; search matches it too. */
    category?: string;
}

export interface SpecialCharacterCategory {
    name: string;
    items: SpecialCharacterItem[];
}

export type TextCaseMode = 'lowercase' | 'uppercase' | 'titlecase';
