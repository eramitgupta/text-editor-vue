import { describe, expect, it } from 'vitest';
import { mount } from '../helpers/editor';
import {
    applyCellProperties,
    applyTableProperties,
    executeTableCommand,
    getCellProperties,
    getTableProperties,
    navigateTableCell,
} from '../../src/commands/tableCommands';
import type { CellPropertiesValue } from '../../src/types';

const table = (...rows: string[]): string =>
    `<table><tbody>${rows.map((row) => `<tr>${row}</tr>`).join('')}</tbody></table>`;
const cells = (...texts: string[]): string => texts.map((text) => `<td>${text}</td>`).join('');
const EMPTY = '<br>';

/** A 2×3 table with the caret in the middle cell of the second row. */
const GRID = table(cells('a1', 'b1', 'c1'), cells('a2', 'b|2', 'c2'));

const cellValues = (value: Partial<CellPropertiesValue>): CellPropertiesValue => ({
    target: 'cell',
    cellType: 'td',
    scope: '',
    horizontalAlign: '',
    verticalAlign: '',
    ...value,
});

function rangeIn(node: Node): Range {
    const range = document.createRange();
    range.setStart(node, 0);
    return range;
}

describe('executeTableCommand', () => {
    it('deletes the table', () => {
        const root = mount(`<p>x</p>${GRID}`);

        expect(executeTableCommand(root, 'deleteTable')).toBe(true);
        expect(root.innerHTML).toBe('<p>x</p>');
    });

    it('deletes the row', () => {
        const root = mount(GRID);

        expect(executeTableCommand(root, 'deleteRow')).toBe(true);
        expect(root.innerHTML).toBe(table(cells('a1', 'b1', 'c1')));
    });

    it.each([
        [
            'rowBefore',
            table(cells('a1', 'b1', 'c1'), cells(EMPTY, EMPTY, EMPTY), cells('a2', 'b2', 'c2')),
        ],
        [
            'rowAfter',
            table(cells('a1', 'b1', 'c1'), cells('a2', 'b2', 'c2'), cells(EMPTY, EMPTY, EMPTY)),
        ],
        ['columnBefore', table(cells('a1', EMPTY, 'b1', 'c1'), cells('a2', EMPTY, 'b2', 'c2'))],
        ['columnAfter', table(cells('a1', 'b1', EMPTY, 'c1'), cells('a2', 'b2', EMPTY, 'c2'))],
        ['deleteColumn', table(cells('a1', 'c1'), cells('a2', 'c2'))],
    ])('%s changes the grid', (id, html) => {
        const root = mount(GRID);

        expect(executeTableCommand(root, id)).toBe(true);
        expect(root.innerHTML).toBe(html);
    });

    it('adds a row of header cells next to a header row', () => {
        const root = mount('<table><thead><tr><th>h|</th><td>x</td></tr></thead></table>');

        expect(executeTableCommand(root, 'rowAfter')).toBe(true);
        expect(root.innerHTML).toBe(
            '<table><thead><tr><th>h</th><td>x</td></tr><tr><th><br></th><td><br></td></tr></thead></table>',
        );
    });

    it('adds header cells to a header row when inserting a column', () => {
        const root = mount(table('<th>h|</th><th>i</th>', cells('a', 'b')));

        expect(executeTableCommand(root, 'columnAfter')).toBe(true);
        expect(root.innerHTML).toBe(
            table(`<th>h</th><th>${EMPTY}</th><th>i</th>`, cells('a', EMPTY, 'b')),
        );
    });

    it('inserts a column at the same visual position next to a merged cell', () => {
        const root = mount(
            table(
                '<td colspan="2">A1</td><td>C1</td>',
                cells('A2', 'B2', 'C2'),
                cells('A3', 'B3', 'C|3'),
            ),
        );

        expect(executeTableCommand(root, 'columnBefore')).toBe(true);
        expect(root.innerHTML).toBe(
            table(
                `<td colspan="2">A1</td><td>${EMPTY}</td><td>C1</td>`,
                cells('A2', 'B2', EMPTY, 'C2'),
                cells('A3', 'B3', EMPTY, 'C3'),
            ),
        );
    });

    it('widens a merged cell that crosses the new column', () => {
        const root = mount(table('<td colspan="2">A1</td><td>C1</td>', cells('A|2', 'B2', 'C2')));

        expect(executeTableCommand(root, 'columnAfter')).toBe(true);
        expect(root.innerHTML).toBe(
            table('<td colspan="3">A1</td><td>C1</td>', cells('A2', EMPTY, 'B2', 'C2')),
        );
    });

    it('deletes the visual column in every row next to a merged cell', () => {
        const root = mount(
            table(
                '<td colspan="2">A1</td><td>C1</td>',
                cells('A2', 'B2', 'C2'),
                cells('A3', 'B3', 'C|3'),
            ),
        );

        expect(executeTableCommand(root, 'deleteColumn')).toBe(true);
        expect(root.innerHTML).toBe(
            table('<td colspan="2">A1</td>', cells('A2', 'B2'), cells('A3', 'B3')),
        );
    });

    it('narrows a merged cell that crosses the deleted column', () => {
        const root = mount(table('<td colspan="2">A1</td><td>C1</td>', cells('A2', 'B|2', 'C2')));

        expect(executeTableCommand(root, 'deleteColumn')).toBe(true);
        expect(root.innerHTML).toBe(table('<td>A1</td><td>C1</td>', cells('A2', 'C2')));
    });

    it('deletes a column that is missing from shorter rows', () => {
        const root = mount(table(cells('a1', 'b1|'), cells('a2')));

        expect(executeTableCommand(root, 'deleteColumn')).toBe(true);
        expect(root.innerHTML).toBe(table(cells('a1'), cells('a2')));
    });

    it('merges the cell with the next one, joining their content on a new line', () => {
        const root = mount(GRID);

        expect(executeTableCommand(root, 'mergeCells')).toBe(true);
        expect(root.innerHTML).toBe(
            table(cells('a1', 'b1', 'c1'), '<td>a2</td><td colspan="2">b2<br>c2</td>'),
        );
    });

    it('merges an empty cell by taking the next cell content', () => {
        const root = mount(table(`<td>${EMPTY}|</td><td>b</td>`));

        expect(executeTableCommand(root, 'mergeCells')).toBe(true);
        expect(root.innerHTML).toBe(table('<td colspan="2">b</td>'));
    });

    it('merges with an empty next cell by keeping the content', () => {
        const root = mount(table(`<td>a|</td><td>${EMPTY}</td>`));

        expect(executeTableCommand(root, 'mergeCells')).toBe(true);
        expect(root.innerHTML).toBe(table('<td colspan="2">a</td>'));
    });

    it('adds the next cell span when merging', () => {
        const root = mount(table('<td>a|</td><td colspan="2">b</td>'));

        executeTableCommand(root, 'mergeCells');

        expect(root.innerHTML).toBe(table('<td colspan="3">a<br>b</td>'));
    });

    it('does not merge the last cell of a row', () => {
        const root = mount(table(cells('a', 'b|')));

        expect(executeTableCommand(root, 'mergeCells')).toBe(false);
        expect(root.innerHTML).toBe(table(cells('a', 'b')));
    });

    it('splits a merged cell one column at a time', () => {
        const root = mount(table('<td colspan="3">a|</td>'));

        expect(executeTableCommand(root, 'splitCell')).toBe(true);
        expect(root.innerHTML).toBe(table(`<td colspan="2">a</td><td>${EMPTY}</td>`));
    });

    it('splits a header cell into header cells', () => {
        const root = mount(table('<th colspan="2">a|</th>'));

        executeTableCommand(root, 'splitCell');

        expect(root.innerHTML).toBe(table(`<th>a</th><th>${EMPTY}</th>`));
    });

    it('splits a cell merged across rows back into one cell per row', () => {
        const root = mount(
            '<table><tbody><tr><td rowspan="2" colspan="1">A1|<br>A2</td><td>B1</td></tr>' +
                '<tr><td>B2</td></tr></tbody></table>',
        );

        expect(executeTableCommand(root, 'splitCell')).toBe(true);
        expect(root.innerHTML).toBe(
            '<table><tbody><tr><td>A1<br>A2</td><td>B1</td></tr>' +
                `<tr><td>${EMPTY}</td><td>B2</td></tr></tbody></table>`,
        );
    });

    it('splits one row off a cell merged across three rows', () => {
        const root = mount(
            '<table><tbody><tr><td>A1</td><td rowspan="3">B|</td></tr>' +
                '<tr><td>A2</td></tr><tr><td>A3</td></tr></tbody></table>',
        );

        executeTableCommand(root, 'splitCell');

        expect(root.innerHTML).toBe(
            '<table><tbody><tr><td>A1</td><td rowspan="2">B</td></tr>' +
                `<tr><td>A2</td></tr><tr><td>A3</td><td>${EMPTY}</td></tr></tbody></table>`,
        );
    });

    it('does not split a single cell', () => {
        const root = mount(GRID);

        expect(executeTableCommand(root, 'splitCell')).toBe(false);
        expect(root.innerHTML).toBe(GRID.replace('|', ''));
    });

    it('cellProperties marks and unmarks the cell as selected', () => {
        const root = mount(GRID);

        expect(executeTableCommand(root, 'cellProperties')).toBe(true);
        expect(root.innerHTML).toBe(
            table(
                cells('a1', 'b1', 'c1'),
                '<td>a2</td><td data-erag-selected="">b2</td><td>c2</td>',
            ),
        );

        expect(executeTableCommand(root, 'cellProperties')).toBe(true);
        expect(root.innerHTML).toBe(GRID.replace('|', ''));
    });

    it('returns false for an unknown command', () => {
        const root = mount(GRID);

        expect(executeTableCommand(root, 'unknown')).toBe(false);
        expect(root.innerHTML).toBe(GRID.replace('|', ''));
    });

    it('returns false outside a table', () => {
        const root = mount(`<p>a|</p>${table(cells('x'))}`);

        expect(executeTableCommand(root, 'deleteTable')).toBe(false);
        expect(root.innerHTML).toBe(`<p>a</p>${table(cells('x'))}`);
    });
});

describe('applyTableProperties', () => {
    it('styles the table and pads every cell', () => {
        const root = mount(table(cells('a|', 'b')));

        expect(
            applyTableProperties(root, {
                width: '50%',
                borderWidth: '2px',
                borderStyle: 'dashed',
                borderColor: '#ff0000',
                backgroundColor: '#00ff00',
                alignment: 'center',
                cellPadding: '4px',
            }),
        ).toBe(true);
        expect(root.innerHTML).toBe(
            '<table style="width: 50%; border-width: 2px; border-style: dashed; border-color: #ff0000; background-color: #00ff00; margin-left: auto; margin-right: auto;"><tbody><tr><td style="padding: 4px;">a</td><td style="padding: 4px;">b</td></tr></tbody></table>',
        );
    });

    it.each([
        ['left', 'margin-left: 0px; margin-right: auto;'],
        ['right', 'margin-left: auto; margin-right: 0px;'],
        ['', 'margin-left: 0px; margin-right: 0px;'],
    ])('aligns the table %j', (alignment, style) => {
        const root = mount(table(cells('a|')));

        applyTableProperties(root, { alignment });

        expect(root.querySelector('table')?.getAttribute('style')).toBe(style);
    });

    it('removes styles that are left empty', () => {
        const root = mount(
            '<table style="width: 50%; border-color: red;"><tbody><tr><td style="padding: 4px;">a|</td></tr></tbody></table>',
        );

        applyTableProperties(root, { alignment: 'left' });

        expect(root.innerHTML).toBe(
            '<table style="margin-left: 0px; margin-right: auto;"><tbody><tr><td>a</td></tr></tbody></table>',
        );
    });

    it('returns false outside a table', () => {
        const root = mount('<p>a|</p>');

        expect(applyTableProperties(root, { width: '50%' })).toBe(false);
        expect(root.innerHTML).toBe('<p>a</p>');
    });
});

describe('getTableProperties', () => {
    const DEFAULTS = {
        width: '100%',
        cellPadding: '8px',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: '#d9dce1',
        backgroundColor: '#ffffff',
        alignment: 'left',
    };

    it('reads back what applyTableProperties wrote, with colours as hex', () => {
        const root = mount(table(cells('a|')));
        applyTableProperties(root, {
            width: '50%',
            borderWidth: '2px',
            borderStyle: 'dashed',
            borderColor: 'rgb(255, 0, 0)',
            backgroundColor: 'rgb(0, 128, 255)',
            alignment: 'center',
            cellPadding: '4px',
        });

        expect(getTableProperties(root, null)).toEqual({
            width: '50%',
            cellPadding: '4px',
            borderWidth: '2px',
            borderStyle: 'dashed',
            borderColor: '#ff0000',
            backgroundColor: '#0080ff',
            alignment: 'center',
        });
    });

    it.each([
        ['left', 'left'],
        ['right', 'right'],
    ])('reads a %s-aligned table', (alignment, expected) => {
        const root = mount(table(cells('a|')));
        applyTableProperties(root, { alignment });

        expect(getTableProperties(root, null).alignment).toBe(expected);
    });

    it('reads the table at the given range instead of the selection', () => {
        const root = mount(
            `${table(cells('a|'))}<table style="width: 30%;"><tbody><tr><td>b</td></tr></tbody></table>`,
        );
        const other = root.querySelectorAll('td')[1]?.firstChild as Node;

        expect(getTableProperties(root, rangeIn(other)).width).toBe('30%');
    });

    it('falls back to defaults for an unstyled table', () => {
        const root = mount(table(cells('a|')));

        expect(getTableProperties(root, null)).toEqual(DEFAULTS);
    });

    it('falls back to defaults outside a table or without an editor', () => {
        const root = mount('<p>a|</p>');

        expect(getTableProperties(root, null)).toEqual(DEFAULTS);
        expect(getTableProperties(null, null)).toEqual(DEFAULTS);
    });
});

describe('getCellProperties', () => {
    it('reads the header cell at the caret', () => {
        const root = mount(
            table('<th scope="col" style="text-align: center; vertical-align: bottom;">h|</th>'),
        );

        expect(getCellProperties(root, null)).toEqual(
            cellValues({
                cellType: 'th',
                scope: 'col',
                horizontalAlign: 'center',
                verticalAlign: 'bottom',
            }),
        );
    });

    it('reads the cell at the given range', () => {
        const root = mount(table('<th scope="row">h|</th><td style="text-align: right;">x</td>'));
        const other = root.querySelector('td')?.firstChild as Node;

        expect(getCellProperties(root, rangeIn(other))).toEqual(
            cellValues({ horizontalAlign: 'right' }),
        );
    });

    it('ignores unsupported scope and alignment values', () => {
        const root = mount(
            table(
                '<th scope="rowgroup" style="text-align: justify; vertical-align: baseline;">h|</th>',
            ),
        );

        expect(getCellProperties(root, null)).toEqual(cellValues({ cellType: 'th' }));
    });

    it('falls back to defaults outside a table or without an editor', () => {
        const root = mount('<p>a|</p>');

        expect(getCellProperties(root, null)).toEqual(cellValues({}));
        expect(getCellProperties(null, null)).toEqual(cellValues({}));
    });
});

describe('applyCellProperties', () => {
    it('turns the cell into an aligned header cell with a scope', () => {
        const root = mount(GRID);

        expect(
            applyCellProperties(
                root,
                null,
                cellValues({
                    cellType: 'th',
                    scope: 'row',
                    horizontalAlign: 'right',
                    verticalAlign: 'top',
                }),
            ),
        ).toBe(true);
        expect(root.innerHTML).toBe(
            table(
                cells('a1', 'b1', 'c1'),
                '<td>a2</td><th style="text-align: right; vertical-align: top;" scope="row">b2</th><td>c2</td>',
            ),
        );
    });

    it('turns the whole first row into column headers', () => {
        const root = mount(GRID);

        expect(
            applyCellProperties(
                root,
                null,
                cellValues({ target: 'first-row', cellType: 'th', scope: 'col' }),
            ),
        ).toBe(true);
        expect(root.innerHTML).toBe(
            table(
                '<th scope="col">a1</th><th scope="col">b1</th><th scope="col">c1</th>',
                cells('a2', 'b2', 'c2'),
            ),
        );
    });

    it('turns a header cell back into a data cell, keeping its other attributes', () => {
        const root = mount(table('<th id="k" scope="col">h|</th>'));

        applyCellProperties(
            root,
            null,
            cellValues({ scope: 'col', horizontalAlign: 'left', verticalAlign: 'middle' }),
        );

        expect(root.innerHTML).toBe(
            table('<td id="k" style="text-align: left; vertical-align: middle;">h</td>'),
        );
    });

    it('removes the scope from a header cell when none is chosen', () => {
        const root = mount(table('<th scope="col">h|</th>'));

        applyCellProperties(root, null, cellValues({ cellType: 'th' }));

        expect(root.innerHTML).toBe(table('<th>h</th>'));
    });

    it('applies to the cell at the given range', () => {
        const root = mount(table(cells('a|', 'b')));
        const other = root.querySelectorAll('td')[1]?.firstChild as Node;

        applyCellProperties(root, rangeIn(other), cellValues({ cellType: 'th' }));

        expect(root.innerHTML).toBe(table('<td>a</td><th>b</th>'));
    });

    it('returns false outside a table', () => {
        const root = mount('<p>a|</p>');

        expect(applyCellProperties(root, null, cellValues({ cellType: 'th' }))).toBe(false);
        expect(root.innerHTML).toBe('<p>a</p>');
    });
});

describe('navigateTableCell', () => {
    function caretCellText(): string | null | undefined {
        const anchor = document.getSelection()?.anchorNode;
        return (anchor instanceof Element ? anchor : anchor?.parentElement)?.closest('td,th')
            ?.textContent;
    }

    it('Tab moves the caret to the start of the next cell, across rows', () => {
        const root = mount(table(cells('a1', 'b1|'), cells('a2', 'b2')));

        expect(navigateTableCell(root, false)).toBe(true);
        expect(caretCellText()).toBe('a2');
        expect(document.getSelection()?.isCollapsed).toBe(true);
        expect(document.getSelection()?.anchorOffset).toBe(0);
    });

    it('Shift+Tab moves the caret to the previous cell, across rows', () => {
        const root = mount(table(cells('a1', 'b1'), cells('a|2', 'b2')));

        expect(navigateTableCell(root, true)).toBe(true);
        expect(caretCellText()).toBe('b1');
    });

    it('moves between header and data cells', () => {
        const root = mount(
            '<table><thead><tr><th>h|</th></tr></thead><tbody><tr><td>d</td></tr></tbody></table>',
        );

        expect(navigateTableCell(root, false)).toBe(true);
        expect(caretCellText()).toBe('d');
    });

    it.each([
        ['forwards from the last cell', table(cells('a', 'b|')), false],
        ['backwards from the first cell', table(cells('a|', 'b')), true],
        ['outside a table', `<p>a|</p>${table(cells('x'))}`, false],
    ])('does not move %s', (_, html, backwards) => {
        const root = mount(html);
        const anchor = document.getSelection()?.anchorNode;

        expect(navigateTableCell(root, backwards)).toBe(false);
        expect(document.getSelection()?.anchorNode).toBe(anchor);
    });
});
