import type { SpecialCharacterCategory, SpecialCharacterItem } from '../types';

/** Pairs each character with its name; names are separated by `|` in the same order. */
function named(category: string, values: string, names: string): SpecialCharacterItem[] {
    const labels = names.split('|');
    return [...values].map((value, index) => ({
        value,
        label: labels[index] ?? category,
        category,
    }));
}

const LATIN_MARKS: Record<string, string> = {
    '̀': 'grave',
    '́': 'acute',
    '̂': 'circumflex',
    '̃': 'tilde',
    '̈': 'diaeresis',
    '̊': 'ring above',
    '̧': 'cedilla',
};
const LATIN_SPECIAL: Record<string, string> = {
    Æ: 'Capital AE',
    æ: 'Small ae',
    Ð: 'Capital eth',
    ð: 'Small eth',
    Ø: 'Capital O with stroke',
    ø: 'Small o with stroke',
    Þ: 'Capital thorn',
    þ: 'Small thorn',
    ß: 'Small sharp s',
};

/** "Capital A with grave" from the character's base letter and accent. */
function latinName(value: string): string {
    if (LATIN_SPECIAL[value]) return LATIN_SPECIAL[value];
    const [base = value, ...marks] = [...value.normalize('NFD')];
    const size = base === base.toUpperCase() ? 'Capital' : 'Small';
    const accent = marks.map((mark) => LATIN_MARKS[mark] ?? '').join(' ');
    return `${size} ${base}${accent ? ` with ${accent}` : ''}`;
}

const GREEK_NAMES =
    'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega'.split(
        ' ',
    );

function greek(values: string, size: string): SpecialCharacterItem[] {
    return [...values].map((value, index) => ({
        value,
        label: `Greek ${size} ${GREEK_NAMES[index] ?? ''}`.trim(),
        category: 'Greek character',
    }));
}

const currency = named(
    'Currency symbol',
    '$¢€£¥¤₠₡₢₣₤₥₦₧₨₩₪₫₭₮₯₰₱₲₳₴₵₶₷₸₹₺₼₽₾₿',
    'Dollar sign|Cent sign|Euro sign|Pound sign|Yen sign|Currency sign|Euro-currency sign|Colon sign|Cruzeiro sign|French franc sign|Lira sign|Mill sign|Naira sign|Peseta sign|Rupee sign|Won sign|New sheqel sign|Dong sign|Kip sign|Tugrik sign|Drachma sign|German penny sign|Peso sign|Guarani sign|Austral sign|Hryvnia sign|Cedi sign|Livre tournois sign|Spesmilo sign|Tenge sign|Indian rupee sign|Turkish lira sign|Manat sign|Ruble sign|Lari sign|Bitcoin sign',
);
const text = named(
    'Text symbol',
    '©®™℠℗§¶†‡•‣‧‰‱№℅ℓ℮℞ℹ',
    'Copyright sign|Registered sign|Trade mark sign|Service mark|Sound recording copyright|Section sign|Pilcrow sign|Dagger|Double dagger|Bullet|Triangular bullet|Hyphenation point|Per mille sign|Per ten thousand sign|Numero sign|Care of|Script small l|Estimated symbol|Prescription take|Information source',
);
const quotations = named(
    'Quotation mark',
    '‘’‚‛“”„‟‹›«»′″‴‵‶‷',
    'Left single quotation mark|Right single quotation mark|Single low-9 quotation mark|Single high-reversed-9 quotation mark|Left double quotation mark|Right double quotation mark|Double low-9 quotation mark|Double high-reversed-9 quotation mark|Single left-pointing angle quotation mark|Single right-pointing angle quotation mark|Left-pointing double angle quotation mark|Right-pointing double angle quotation mark|Prime|Double prime|Triple prime|Reversed prime|Reversed double prime|Reversed triple prime',
);
const mathematical = named(
    'Mathematical symbol',
    '±×÷−√∞≈≠≤≥∑∏∫∂∆∇∈∉∋∅∧∨∩∪∝∠∴∵⊂⊃⊆⊇⊕⊗',
    'Plus-minus sign|Multiplication sign|Division sign|Minus sign|Square root|Infinity|Almost equal to|Not equal to|Less-than or equal to|Greater-than or equal to|N-ary summation|N-ary product|Integral|Partial differential|Increment|Nabla|Element of|Not an element of|Contains as member|Empty set|Logical and|Logical or|Intersection|Union|Proportional to|Angle|Therefore|Because|Subset of|Superset of|Subset of or equal to|Superset of or equal to|Circled plus|Circled times',
);
const extendedLatin: SpecialCharacterItem[] = [
    ...'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþÿ',
].map((value) => ({ value, label: latinName(value), category: 'Extended Latin character' }));
const symbols = named(
    'Symbol',
    '✓✔✕✖★☆♠♣♥♦♪♫☀☁☂☃☎⌛⌚⚑⚐⚠⚡',
    'Check mark|Heavy check mark|Multiplication x|Heavy multiplication x|Black star|White star|Black spade suit|Black club suit|Black heart suit|Black diamond suit|Eighth note|Beamed eighth notes|Sun|Cloud|Umbrella|Snowman|Telephone|Hourglass|Watch|Black flag|White flag|Warning sign|High voltage sign',
);
const arrows = named(
    'Arrow',
    '←↑→↓↔↕↖↗↘↙⇐⇑⇒⇓⇔⇕➔➜➝➞➟➠',
    'Leftwards arrow|Upwards arrow|Rightwards arrow|Downwards arrow|Left right arrow|Up down arrow|North west arrow|North east arrow|South east arrow|South west arrow|Leftwards double arrow|Upwards double arrow|Rightwards double arrow|Downwards double arrow|Left right double arrow|Up down double arrow|Heavy wide-headed rightwards arrow|Heavy round-tipped rightwards arrow|Triangle-headed rightwards arrow|Heavy triangle-headed rightwards arrow|Dashed triangle-headed rightwards arrow|Heavy dashed triangle-headed rightwards arrow',
);
const greekLetters = [
    ...greek('ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ', 'capital'),
    ...greek('αβγδεζηθικλμνξοπρστυφχψω', 'small'),
];

export const SPECIAL_CHARACTER_CATEGORIES: SpecialCharacterCategory[] = [
    { name: 'Currency', items: currency },
    { name: 'Text', items: text },
    { name: 'Quotations', items: quotations },
    { name: 'Mathematical', items: mathematical },
    { name: 'Extended Latin', items: extendedLatin },
    { name: 'Symbols', items: symbols },
    { name: 'Arrows', items: arrows },
    { name: 'Greek', items: greekLetters },
];

export const ALL_SPECIAL_CHARACTERS = SPECIAL_CHARACTER_CATEGORIES.flatMap(
    (category) => category.items,
);
