import { describe, expect, it } from 'vitest';
import { canSanitizeHtml, sanitizeHtml, type SanitizerOptions } from '../../src/utils/sanitizer';

const options: SanitizerOptions = {
    allowedTags: ['p', 'b', 'a', 'span', 'img', 'iframe', 'input', 'video', 'div', 'script'],
    allowedAttributes: {
        '*': ['style', 'class'],
        a: ['href', 'title'],
        img: ['src', 'alt'],
        iframe: ['src'],
        video: ['poster'],
        input: ['type', 'data-erag-checklist-checkbox', 'checked', 'contenteditable'],
        span: ['contenteditable'],
    },
    allowRelativeUrls: true,
};

const clean = (html: string, overrides: Partial<SanitizerOptions> = {}): string =>
    sanitizeHtml(html, { ...options, ...overrides });

describe('canSanitizeHtml', () => {
    it('is true when the DOM APIs exist', () => {
        expect(canSanitizeHtml()).toBe(true);
    });
});

describe('sanitizeHtml', () => {
    it('keeps allowed markup', () => {
        expect(clean('<p class="x">a <b>b</b></p>')).toBe('<p class="x">a <b>b</b></p>');
    });

    it('unwraps tags that are not allowed but keeps their content', () => {
        expect(clean('<p><em>a <b>b</b></em></p>')).toBe('<p>a <b>b</b></p>');
    });

    it.each(['script', 'style', 'noscript', 'template', 'object'])(
        'removes <%s> with its content, even when allowed',
        (tag) => {
            expect(clean(`<p>a<${tag}>bad</${tag}>b</p>`)).toBe('<p>ab</p>');
        },
    );

    it('removes <embed> even when allowed', () => {
        expect(clean('<p>a<embed src="https://e.com/x">b</p>')).toBe('<p>ab</p>');
    });

    it('removes event handlers and attributes that are not allowed', () => {
        expect(clean('<p onclick="x()" id="a" class="k">t</p>')).toBe('<p class="k">t</p>');
    });

    it('removes allowed-looking on* attributes', () => {
        expect(
            clean('<b onmouseover="x()">t</b>', {
                allowedAttributes: { '*': ['onmouseover'] },
            }),
        ).toBe('<b>t</b>');
    });

    it.each([['javascript:alert(1)'], ['java\tscript:alert(1)'], ['data:text/html;base64,PHA+']])(
        'removes the unsafe href %j',
        (href) => {
            expect(clean(`<a href="${href}" title="t">x</a>`)).toBe('<a title="t">x</a>');
        },
    );

    it('keeps safe hrefs', () => {
        expect(clean('<a href="https://e.com">x</a>')).toBe('<a href="https://e.com">x</a>');
    });

    it('drops relative URLs when they are not allowed', () => {
        expect(clean('<a href="/page">x</a>', { allowRelativeUrls: false })).toBe('<a>x</a>');
        expect(clean('<a href="/page">x</a>')).toBe('<a href="/page">x</a>');
    });

    it('allows data images only in img', () => {
        const data = 'data:image/png;base64,AAAA';
        expect(clean(`<img src="${data}" alt="a">`)).toBe(`<img src="${data}" alt="a">`);
        expect(clean(`<video poster="${data}"></video>`)).toBe('<video></video>');
    });

    it('removes images whose src is missing or unsafe', () => {
        expect(clean('<p><img alt="a"><img src="javascript:x" alt="b"></p>')).toBe('<p></p>');
    });

    it('keeps only https iframes and sandboxes them', () => {
        expect(clean('<iframe src="https://v.example/e"></iframe>')).toBe(
            '<iframe src="https://v.example/e" sandbox="allow-same-origin allow-presentation"></iframe>',
        );
        expect(clean('<p><iframe src="http://v.example/e"></iframe></p>')).toBe('<p></p>');
    });

    it('keeps only checklist checkboxes and makes them non-editable', () => {
        expect(
            clean('<input type="checkbox" data-erag-checklist-checkbox="true" checked="">'),
        ).toBe(
            '<input type="checkbox" data-erag-checklist-checkbox="true" checked="" contenteditable="false">',
        );
        expect(clean('<p><input type="checkbox"><input type="text"></p>')).toBe('<p></p>');
    });

    it('removes contenteditable from spans', () => {
        expect(clean('<span contenteditable="false">x</span>')).toBe('<span>x</span>');
    });

    describe('styles', () => {
        it('keeps safe properties and drops the rest', () => {
            expect(clean('<p style="color: red; position: fixed; font-size: 12px">x</p>')).toBe(
                '<p style="color:red;font-size:12px">x</p>',
            );
        });

        it.each([
            ['url()', 'background: url(x.png)'],
            ['an escaped url', 'background: u\\72 l(x.png)'],
            ['expression()', 'width: expression(alert(1))'],
            ['javascript:', 'background: javascript:alert(1)'],
            ['image-set', 'background: image-set("a.png" 1x)'],
            ['a comment', 'color: r/**/ed'],
            ['angle brackets', 'color: <red>'],
        ])('drops a rule containing %s', (_, style) => {
            expect(clean(`<p style='${style}'>x</p>`)).toBe('<p>x</p>');
        });

        it('drops malformed rules and removes an empty style', () => {
            expect(clean('<p style=":red; color; color:">x</p>')).toBe('<p>x</p>');
        });

        it.each([
            ['0 0 0 40px', 'margin-right:0;margin-left:40px'],
            ['10px', 'margin-right:10px;margin-left:10px'],
            ['1px 2px', 'margin-right:2px;margin-left:2px'],
            ['1px 2px 3px', 'margin-right:2px;margin-left:2px'],
        ])('expands margin %j into side margins', (margin, expected) => {
            expect(clean(`<p style="margin: ${margin}">x</p>`)).toBe(
                `<p style="${expected}">x</p>`,
            );
        });

        it('drops a margin with too many values', () => {
            expect(clean('<p style="margin: 1px 2px 3px 4px 5px">x</p>')).toBe('<p>x</p>');
        });
    });

    describe('font tags', () => {
        it('turns <font> into a styled span', () => {
            expect(clean('<font face="Arial" color="red">x</font>')).toBe(
                '<span style="font-family:Arial;color:red">x</span>',
            );
        });

        it('keeps the existing style of a <font>', () => {
            expect(clean('<font style="font-size: 12px" color="blue">x</font>')).toBe(
                '<span style="font-size:12px;color:blue">x</span>',
            );
        });

        it('turns a bare <font> into a plain span', () => {
            expect(clean('<font>x</font>')).toBe('<span>x</span>');
        });

        it('unwraps a <font> when spans are not allowed', () => {
            expect(clean('<p><font color="red">x</font></p>', { allowedTags: ['p'] })).toBe(
                '<p>x</p>',
            );
        });
    });

    describe('mentions and merge tags', () => {
        it('normalizes a valid mention', () => {
            expect(
                clean(
                    '<span class="erag-mention" data-erag-mention="true" data-erag-mention-id="1" data-erag-mention-label="Ann" contenteditable="false" onclick="x()">@Bob</span>',
                ),
            ).toBe(
                '<span class="erag-mention" data-erag-mention="true" data-erag-mention-id="1" data-erag-mention-label="Ann" contenteditable="false">@Ann</span>',
            );
        });

        it('turns an invalid mention into plain text', () => {
            expect(clean('<p><span class="erag-mention"><b>@Ann</b></span></p>')).toBe(
                '<p>@Ann</p>',
            );
        });

        it('normalizes a valid merge tag', () => {
            expect(
                clean(
                    '<span class="erag-merge-tag" data-erag-merge-tag="true" data-erag-merge-tag-value="name" contenteditable="false">x</span>',
                ),
            ).toBe(
                '<span class="erag-merge-tag" data-erag-merge-tag="true" data-erag-merge-tag-value="{{name}}" contenteditable="false">{{name}}</span>',
            );
        });

        it('turns an invalid merge tag into plain text', () => {
            expect(clean('<p><span data-erag-merge-tag="true">{{a}}</span></p>')).toBe(
                '<p>{{a}}</p>',
            );
        });
    });
});
