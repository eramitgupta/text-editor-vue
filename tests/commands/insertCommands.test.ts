import { describe, expect, it } from 'vitest';
import { mount } from '../helpers/editor';
import {
    insertImage,
    insertLink,
    insertMedia,
    insertTable,
    updateLink,
} from '../../src/commands/insertCommands';
import type { ImageValue, LinkValue, MediaValue } from '../../src/types';

const link = (value: Partial<LinkValue>): LinkValue => ({
    url: 'https://x.test/',
    text: '',
    title: '',
    target: '_self',
    ...value,
});
const image = (value: Partial<ImageValue>): ImageValue => ({
    src: 'https://x.test/i.png',
    alt: '',
    width: '',
    height: '',
    ...value,
});
const media = (value: Partial<MediaValue>): MediaValue => ({
    type: 'video',
    src: 'https://x.test/v.mp4',
    width: '',
    height: '',
    poster: '',
    ...value,
});

describe('insertLink', () => {
    it('links the selected text', () => {
        const root = mount('<p>a[bc]d</p>');

        expect(insertLink(root, link({}), false)).toBe(true);
        expect(root.innerHTML).toBe('<p>a<a href="https://x.test/">bc</a>d</p>');
    });

    it('uses the given text over the selection and escapes it', () => {
        const root = mount('<p>a[bc]d</p>');

        expect(insertLink(root, link({ text: '<b>x</b>' }), false)).toBe(true);
        expect(root.innerHTML).toBe('<p>a<a href="https://x.test/">&lt;b&gt;x&lt;/b&gt;</a>d</p>');
    });

    it('uses the URL as text at a caret', () => {
        const root = mount('<p>a|d</p>');

        expect(insertLink(root, link({}), false)).toBe(true);
        expect(root.innerHTML).toBe('<p>a<a href="https://x.test/">https://x.test/</a>d</p>');
    });

    it('escapes the URL and title and opens a new tab safely', () => {
        const root = mount('<p>|</p>');

        insertLink(
            root,
            link({
                url: 'https://x.test/?a=1&b="2"',
                text: 'go',
                title: 'T "q"',
                target: '_blank',
            }),
            false,
        );

        expect(root.innerHTML).toBe(
            '<p><a href="https://x.test/?a=1&amp;b=&quot;2&quot;" title="T &quot;q&quot;" target="_blank" rel="noopener noreferrer">go</a></p>',
        );
    });

    it('allows a relative URL only when relative URLs are allowed', () => {
        const root = mount('<p>|</p>');

        expect(insertLink(root, link({ url: '/docs' }), false)).toBe(false);
        expect(root.innerHTML).toBe('<p></p>');

        expect(insertLink(root, link({ url: '/docs' }), true)).toBe(true);
        expect(root.innerHTML).toBe('<p><a href="/docs">/docs</a></p>');
    });

    it.each(['javascript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,x', ''])(
        'rejects the unsafe URL %j',
        (url) => {
            const root = mount('<p>a|b</p>');

            expect(insertLink(root, link({ url }), true)).toBe(false);
            expect(root.innerHTML).toBe('<p>ab</p>');
        },
    );
});

describe('updateLink', () => {
    it('updates the URL, text and title and drops the new-tab target', () => {
        const root = mount(
            '<p><a href="https://old.test/" target="_blank" rel="noopener noreferrer">old</a></p>',
        );

        updateLink(root.querySelector('a') as HTMLAnchorElement, link({ text: 'new', title: 'T' }));

        expect(root.innerHTML).toBe('<p><a href="https://x.test/" title="T">new</a></p>');
    });

    it('uses the URL as text and opens a new tab safely', () => {
        const root = mount('<p><a href="https://old.test/">old</a></p>');

        updateLink(root.querySelector('a') as HTMLAnchorElement, link({ target: '_blank' }));

        expect(root.innerHTML).toBe(
            '<p><a href="https://x.test/" title="" target="_blank" rel="noopener noreferrer">https://x.test/</a></p>',
        );
    });
});

describe('insertImage', () => {
    it('inserts an image with escaped alt text and its size', () => {
        const root = mount('<p>a|b</p>');

        expect(
            insertImage(root, image({ alt: 'A "q"', width: '120.5', height: '80' }), false),
        ).toBe(true);
        expect(root.innerHTML).toBe(
            '<p>a<img src="https://x.test/i.png" alt="A &quot;q&quot;" width="120" height="80">b</p>',
        );
    });

    it('uses the default width when none is given', () => {
        const root = mount('<p>|</p>');

        insertImage(root, image({}), false, 300);

        expect(root.innerHTML).toBe('<p><img src="https://x.test/i.png" alt="" width="300"></p>');
    });

    it.each([
        ['0', '-4'],
        ['abc', ''],
    ])('leaves out the size %j x %j', (width, height) => {
        const root = mount('<p>|</p>');

        insertImage(root, image({ width, height }), false);

        expect(root.innerHTML).toBe('<p><img src="https://x.test/i.png" alt=""></p>');
    });

    it('accepts a base64 image data URL', () => {
        const root = mount('<p>|</p>');

        expect(insertImage(root, image({ src: 'data:image/png;base64,AAAA' }), false)).toBe(true);
        expect(root.innerHTML).toBe('<p><img src="data:image/png;base64,AAAA" alt=""></p>');
    });

    it.each([
        'data:image/svg+xml;base64,AAAA',
        'data:text/html;base64,AAAA',
        'javascript:x',
        'img.png',
    ])('rejects the source %j', (src) => {
        const root = mount('<p>a|b</p>');

        expect(insertImage(root, image({ src }), false)).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });

    it('accepts a relative source when relative URLs are allowed', () => {
        const root = mount('<p>|</p>');

        expect(insertImage(root, image({ src: 'img.png' }), true)).toBe(true);
        expect(root.innerHTML).toBe('<p><img src="img.png" alt=""></p>');
    });
});

describe('insertMedia', () => {
    it('inserts a video with its size and poster', () => {
        const root = mount('<p>a|b</p>');

        expect(
            insertMedia(
                root,
                media({ width: '640', height: '360', poster: 'https://x.test/p.png' }),
                false,
            ),
        ).toBe(true);
        expect(root.innerHTML).toBe(
            '<p>a<video src="https://x.test/v.mp4" width="640" height="360" poster="https://x.test/p.png" controls=""></video>b</p>',
        );
    });

    it('drops an unsafe poster', () => {
        const root = mount('<p>|</p>');

        insertMedia(root, media({ poster: 'javascript:x' }), false);

        expect(root.innerHTML).toBe(
            '<p><video src="https://x.test/v.mp4" controls=""></video></p>',
        );
    });

    it('inserts audio without a size', () => {
        const root = mount('<p>|</p>');

        expect(
            insertMedia(
                root,
                media({ type: 'audio', src: 'https://x.test/a.mp3', width: '10', height: '10' }),
                false,
            ),
        ).toBe(true);
        expect(root.innerHTML).toBe(
            '<p><audio src="https://x.test/a.mp3" controls=""></audio></p>',
        );
    });

    it('inserts a sandboxed iframe for an https source', () => {
        const root = document.createElement('div');
        root.innerHTML = '<p></p>';

        expect(
            insertMedia(
                root,
                media({ type: 'iframe', src: 'https://x.test/e', width: '640', height: '360' }),
                false,
            ),
        ).toBe(true);
        expect(root.innerHTML).toBe(
            '<p><iframe src="https://x.test/e" width="640" height="360" sandbox="allow-same-origin allow-presentation" title="Embedded media"></iframe></p>',
        );
    });

    it.each([
        ['an http iframe', media({ type: 'iframe', src: 'http://x.test/e' }), true],
        ['a relative iframe', media({ type: 'iframe', src: '/e' }), true],
        ['an unsafe video', media({ src: 'javascript:x' }), true],
        ['an unsafe audio', media({ type: 'audio', src: 'data:audio/mp3;base64,AA' }), true],
        ['a relative video when relative URLs are not allowed', media({ src: 'v.mp4' }), false],
    ])('rejects %s', (_, value, allowRelative) => {
        const root = mount('<p>a|b</p>');

        expect(insertMedia(root, value, allowRelative)).toBe(false);
        expect(root.innerHTML).toBe('<p>ab</p>');
    });
});

describe('insertTable', () => {
    it('inserts a table of empty cells followed by a paragraph', () => {
        const root = mount('<p>|</p>');

        expect(insertTable(root, 2, 3)).toBe(true);
        expect(root.innerHTML).toBe(
            '<table><tbody>' +
                '<tr><td><br></td><td><br></td><td><br></td></tr>'.repeat(2) +
                '</tbody></table><p><br></p>',
        );
    });

    it('inserts at least one row and one column', () => {
        const root = mount('<p>|</p>');

        expect(insertTable(root, 0, -1)).toBe(true);
        expect(root.innerHTML).toBe(
            '<table><tbody><tr><td><br></td></tr></tbody></table><p><br></p>',
        );
    });

    it('splits the paragraph at the caret', () => {
        const root = mount('<p>a|b</p>');

        insertTable(root, 1, 1);

        expect(root.innerHTML).toBe(
            '<p>a</p><table><tbody><tr><td><br></td></tr></tbody></table><p><br></p><p>b</p>',
        );
    });
});
