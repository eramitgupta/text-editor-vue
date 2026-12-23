import { closestElement } from '../utils/dom';
import type { CellPropertiesValue, TablePropertiesValue } from '../types';

export function executeTableCommand(root: HTMLElement, id: string): boolean {
    const cell = closestElement(root, 'td') ?? closestElement(root, 'th');
    const row = cell?.parentElement as HTMLTableRowElement | null;
    const table = closestElement(root, 'table');
    if (!table || !cell || !row) return false;
    if (id === 'deleteTable') {
        table.remove();
        return true;
    }
    if (id === 'deleteRow') {
        row.remove();
        return true;
    }
    if (id === 'rowBefore' || id === 'rowAfter') {
        const clone = emptyRow(row);
        row.parentElement?.insertBefore(clone, id === 'rowBefore' ? row : row.nextSibling);
        return true;
    }
    if (id === 'columnBefore' || id === 'columnAfter') {
        const grid = tableGrid(table);
        const start = columnOf(grid, row.rowIndex, cell);
        insertColumn(table, grid, id === 'columnAfter' ? start + cell.colSpan : start);
        return true;
    }
    if (id === 'deleteColumn') {
        const grid = tableGrid(table);
        deleteColumn(table, grid, columnOf(grid, row.rowIndex, cell));
        return true;
    }
    if (id === 'mergeCells') return mergeWithNextCell(cell);
    if (id === 'splitCell' && cell.colSpan > 1) {
        cell.colSpan -= 1;
        dropSingleSpans(cell);
        const next = document.createElement(cell.tagName.toLowerCase());
        next.innerHTML = '<br>';
        cell.after(next);
        return true;
    }
    if (id === 'splitCell' && cell.rowSpan > 1) return splitRowSpan(table, row.rowIndex, cell);
    if (id === 'cellProperties') {
        cell.toggleAttribute('data-erag-selected');
        return true;
    }
    return false;
}
/** The table as rows of visual columns; a merged cell fills every slot it covers. */
export function tableGrid(table: HTMLTableElement): HTMLTableCellElement[][] {
    const grid: HTMLTableCellElement[][] = [];
    [...table.rows].forEach((row, rowIndex) => {
        grid[rowIndex] ??= [];
        let column = 0;
        for (const cell of [...row.cells]) {
            while (grid[rowIndex]![column]) column += 1;
            for (let r = 0; r < Math.max(cell.rowSpan, 1); r += 1) {
                const slots = (grid[rowIndex + r] ??= []);
                for (let c = 0; c < Math.max(cell.colSpan, 1); c += 1) slots[column + c] = cell;
            }
            column += Math.max(cell.colSpan, 1);
        }
    });
    return grid;
}

function columnOf(
    grid: HTMLTableCellElement[][],
    rowIndex: number,
    cell: HTMLTableCellElement,
): number {
    return Math.max(grid[rowIndex]?.indexOf(cell) ?? 0, 0);
}

/** Adds a column at the visual position `column`; a merged cell crossing it grows instead. */
function insertColumn(
    table: HTMLTableElement,
    grid: HTMLTableCellElement[][],
    column: number,
): void {
    const widened = new Set<HTMLTableCellElement>();
    [...table.rows].forEach((row, rowIndex) => {
        const slots = grid[rowIndex] ?? [];
        const crossing = column > 0 && slots[column] && slots[column] === slots[column - 1];
        if (crossing) {
            const merged = slots[column]!;
            if (!widened.has(merged)) merged.colSpan += 1;
            widened.add(merged);
            return;
        }
        const neighbour = slots[column] ?? slots[column - 1];
        const cell = document.createElement(neighbour?.localName === 'th' ? 'th' : 'td');
        cell.innerHTML = '<br>';
        const before = [...row.cells].find((candidate) => slots.indexOf(candidate) >= column);
        if (before) before.before(cell);
        else row.append(cell);
    });
}

/** Removes the visual column `column`; a merged cell crossing it shrinks instead. */
function deleteColumn(
    table: HTMLTableElement,
    grid: HTMLTableCellElement[][],
    column: number,
): void {
    const handled = new Set<HTMLTableCellElement>();
    for (const slots of grid) {
        const cell = slots[column];
        if (!cell || handled.has(cell)) continue;
        handled.add(cell);
        if (cell.colSpan > 1) {
            cell.colSpan -= 1;
            dropSingleSpans(cell);
        } else cell.remove();
    }
    if (!table.querySelector('td,th')) table.remove();
}

/** Gives the last row a merged cell covers its own empty cell back, at the same column. */
function splitRowSpan(
    table: HTMLTableElement,
    rowIndex: number,
    cell: HTMLTableCellElement,
): boolean {
    const grid = tableGrid(table);
    const column = columnOf(grid, rowIndex, cell);
    const lastIndex = rowIndex + cell.rowSpan - 1;
    const lastRow = table.rows[lastIndex];
    if (!lastRow) return false;
    const next = [...lastRow.cells].find((item) => columnOf(grid, lastIndex, item) > column);
    const fresh = document.createElement(cell.localName);
    fresh.innerHTML = '<br>';
    lastRow.insertBefore(fresh, next ?? null);
    cell.rowSpan -= 1;
    dropSingleSpans(cell);
    return true;
}

/** A span of 1 is the default, so `rowspan="1"` and `colspan="1"` are left out. */
export function dropSingleSpans(cell: HTMLTableCellElement): void {
    if (cell.rowSpan === 1) cell.removeAttribute('rowspan');
    if (cell.colSpan === 1) cell.removeAttribute('colspan');
}

function mergeWithNextCell(cell: HTMLTableCellElement): boolean {
    const next = cell.nextElementSibling;
    if (!(next instanceof HTMLTableCellElement)) return false;
    if (next.textContent?.trim()) {
        if (cell.textContent?.trim()) cell.append(document.createElement('br'));
        else cell.replaceChildren();
        cell.append(...next.childNodes);
    }
    cell.colSpan += next.colSpan;
    next.remove();
    return true;
}
function emptyRow(source: HTMLTableRowElement): HTMLTableRowElement {
    const row = document.createElement('tr');
    for (const sourceCell of [...source.cells]) {
        const cell = document.createElement(sourceCell.tagName.toLowerCase());
        cell.innerHTML = '<br>';
        row.append(cell);
    }
    return row;
}

export function applyTableProperties(root: HTMLElement, values: Record<string, string>): boolean {
    const table = closestElement(root, 'table');
    if (!table) return false;
    table.style.width = values.width || '';
    table.style.borderWidth = values.borderWidth || '';
    table.style.borderStyle = values.borderStyle || '';
    table.style.borderColor = values.borderColor || '';
    table.style.backgroundColor = values.backgroundColor || '';
    table.style.marginLeft =
        values.alignment === 'center' ? 'auto' : values.alignment === 'right' ? 'auto' : '0';
    table.style.marginRight =
        values.alignment === 'left' ? 'auto' : values.alignment === 'center' ? 'auto' : '0';
    for (const cell of table.querySelectorAll<HTMLElement>('td,th'))
        cell.style.padding = values.cellPadding || '';
    return true;
}

export function getTableProperties(
    root: HTMLElement | null,
    range: Range | null,
): TablePropertiesValue {
    const table = root ? (selectedCell(root, range)?.closest('table') ?? null) : null;
    const style = table?.style;
    const centered = style?.marginLeft === 'auto' && style.marginRight === 'auto';
    return {
        width: style?.width || '100%',
        cellPadding: table?.querySelector<HTMLElement>('td,th')?.style.padding || '8px',
        borderWidth: style?.borderWidth || '1px',
        borderStyle: style?.borderStyle || 'solid',
        borderColor: hexColor(style?.borderColor) || '#d9dce1',
        backgroundColor: hexColor(style?.backgroundColor) || '#ffffff',
        alignment: centered ? 'center' : style?.marginLeft === 'auto' ? 'right' : 'left',
    };
}

/** Color inputs only accept `#rrggbb`, while inline styles read back as `rgb(...)`. */
function hexColor(value: string | undefined): string {
    if (!value) return '';
    if (/^#[\da-f]{6}$/i.test(value)) return value;
    const channels = value.match(/\d+/g)?.slice(0, 3).map(Number);
    if (channels?.length !== 3) return '';
    return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

export function getCellProperties(
    root: HTMLElement | null,
    range: Range | null,
): CellPropertiesValue {
    const cell = root ? selectedCell(root, range) : null;

    return {
        target: 'cell',
        cellType: cell?.tagName.toLowerCase() === 'th' ? 'th' : 'td',
        scope:
            cell?.getAttribute('scope') === 'row'
                ? 'row'
                : cell?.getAttribute('scope') === 'col'
                  ? 'col'
                  : '',
        horizontalAlign:
            cell?.style.textAlign === 'left' ||
            cell?.style.textAlign === 'center' ||
            cell?.style.textAlign === 'right'
                ? cell.style.textAlign
                : '',
        verticalAlign:
            cell?.style.verticalAlign === 'top' ||
            cell?.style.verticalAlign === 'middle' ||
            cell?.style.verticalAlign === 'bottom'
                ? cell.style.verticalAlign
                : '',
    };
}

export function applyCellProperties(
    root: HTMLElement,
    range: Range | null,
    values: CellPropertiesValue,
): boolean {
    const currentCell = selectedCell(root, range);
    const table = closestElement(root, 'table', range);
    if (!currentCell || !table) return false;

    const cells =
        values.target === 'first-row' ? [...(table.rows.item(0)?.cells ?? [])] : [currentCell];
    if (cells.length === 0) return false;

    for (const cell of cells) {
        const updatedCell = replaceCellType(cell, values.cellType);
        updatedCell.style.textAlign = values.horizontalAlign;
        updatedCell.style.verticalAlign = values.verticalAlign;
        if (values.cellType === 'th' && values.scope) {
            updatedCell.setAttribute('scope', values.scope);
        } else {
            updatedCell.removeAttribute('scope');
        }
    }

    return true;
}

function selectedCell(root: HTMLElement, range: Range | null): HTMLTableCellElement | null {
    return closestElement(root, 'td', range) ?? closestElement(root, 'th', range);
}

function replaceCellType(
    cell: HTMLTableCellElement,
    cellType: CellPropertiesValue['cellType'],
): HTMLTableCellElement {
    if (cell.tagName.toLowerCase() === cellType) return cell;

    const replacement = document.createElement(cellType);
    for (const attribute of [...cell.attributes]) {
        replacement.setAttribute(attribute.name, attribute.value);
    }
    while (cell.firstChild) replacement.append(cell.firstChild);
    cell.replaceWith(replacement);

    return replacement;
}

export function navigateTableCell(root: HTMLElement, backwards: boolean): boolean {
    const cell = closestElement(root, 'td') ?? closestElement(root, 'th');
    const table = closestElement(root, 'table');
    if (!cell || !table) return false;
    const cells = [...table.querySelectorAll<HTMLElement>('td,th')];
    const index = cells.indexOf(cell);
    const next = cells[index + (backwards ? -1 : 1)];
    if (!next) return false;
    const range = document.createRange();
    range.selectNodeContents(next);
    range.collapse(true);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    next.scrollIntoView({ block: 'nearest' });
    return true;
}
