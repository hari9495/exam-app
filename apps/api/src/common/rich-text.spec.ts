import { cleanHtml, dropOutOfScope, fileIds, htmlToText, mentionIds, textToHtml } from './rich-text';

// §14.2 / §15 XSS in rich text: the allow-list keeps formatting and safe links only.
describe('rich text cleaning (sanitize-html allow-list)', () => {
  it.each([
    ['<p>Hi<script>alert(1)</script></p>', '<p>Hi</p>'],
    ['<img src=x onerror="alert(1)">', ''],
    ['<p onclick="steal()">Click</p>', '<p>Click</p>'],
    ['<a href="javascript:alert(1)">x</a>', '<a rel="noopener noreferrer nofollow" target="_blank">x</a>'],
    ['<a href="//evil.test/x">x</a>', '<a rel="noopener noreferrer nofollow" target="_blank">x</a>'],
    ['<iframe src="https://evil.test"></iframe><p>ok</p>', '<p>ok</p>'],
    ['<svg><script>alert(1)</script></svg>', ''],
    ['<p style="background:url(javascript:alert(1))">x</p>', '<p>x</p>'],
    ['<a href="data:text/html;base64,PHNjcmlwdD4=">x</a>', '<a rel="noopener noreferrer nofollow" target="_blank">x</a>'],
  ])('%s', (dirty, clean) => {
    expect(cleanHtml(dirty)).toBe(clean);
  });

  it('keeps simple formatting and makes links safe', () => {
    expect(cleanHtml('<p><strong>Restart</strong> the <em>VPN</em></p><ul><li>one</li></ul><a href="https://help.test/a" target="_self">guide</a>')).toBe(
      '<p><strong>Restart</strong> the <em>VPN</em></p><ul><li>one</li></ul><a href="https://help.test/a" target="_blank" rel="noopener noreferrer nofollow">guide</a>',
    );
  });

  it('turns HTML into plain text and typed text into safe HTML', () => {
    expect(htmlToText('<p>Line 1</p><p>Fish &amp; chips &lt;b&gt;</p>')).toBe('Line 1\nFish & chips <b>');
    expect(textToHtml('Hello <b>\nthere\n\nNew para')).toBe('<p>Hello &lt;b&gt;<br />there</p><p>New para</p>');
    expect(htmlToText(cleanHtml('<script>x</script>'))).toBe('');
  });
});

// Answers 3328-3331: the editor's tables, alignment, fonts, @mentions, images and file chips, and nothing more.
describe('rich text editor forms', () => {
  const P = '0b6f5c1e-2d3a-4b5c-8d9e-0f1a2b3c4d5e';
  const F = '1c7a6d2f-3e4b-4c6d-9e0f-1a2b3c4d5e6f';
  const url = (id: string) => `/api/v1/cases/9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b/files/${id}`;

  it('keeps a table with colspan and rowspan, and drops its styles and widths', () => {
    const dirty = `<table style="min-width:50px"><colgroup><col style="min-width:25px"></colgroup><tbody><tr><th colspan="2" rowspan="1" colwidth="100" style="x"><p>Head</p></th></tr><tr><td colspan="1" rowspan="2"><p>A</p></td><td><p>B</p></td></tr></tbody></table>`;
    expect(cleanHtml(dirty)).toBe('<table><colgroup><col /></colgroup><tbody><tr><th colspan="2" rowspan="1"><p>Head</p></th></tr><tr><td colspan="1" rowspan="2"><p>A</p></td><td><p>B</p></td></tr></tbody></table>');
  });

  it.each([['0'], ['51'], ['2 onmouseover=x'], ['-1'], ['1e3']])('drops a colspan of %s', (n) => {
    expect(cleanHtml(`<table><tbody><tr><td colspan="${n}">x</td></tr></tbody></table>`)).toBe('<table><tbody><tr><td>x</td></tr></tbody></table>');
  });

  it('keeps the fixed alignment and font classes only', () => {
    expect(cleanHtml('<p class="yx-align-center">c</p><h3 class="yx-align-right">r</h3><p><span class="yx-font-noto">नमस्ते</span> <span class="yx-font-serif">s</span></p>')).toBe(
      '<p class="yx-align-center">c</p><h3 class="yx-align-right">r</h3><p><span class="yx-font-noto">नमस्ते</span> <span class="yx-font-serif">s</span></p>',
    );
    expect(cleanHtml('<p class="yx-align-justify evil" style="text-align:center">x</p><p><span class="Comic Sans" style="font-family:\'Comic Sans\'">y</span></p>')).toBe('<p>x</p><p>y</p>');
    expect(cleanHtml('<p><span style="background:url(https://track.test/p.gif)">z</span></p>')).toBe('<p>z</p>');
  });

  it('keeps a mention with a person id and turns a broken one into text', () => {
    expect(cleanHtml(`<p>Hi <span data-type="mention" data-id="${P}" data-label="Divya Rao" data-mention-suggestion-char="@" class="x">@Divya Rao</span></p>`)).toBe(
      `<p>Hi <span data-type="mention" data-id="${P}" data-label="Divya Rao" class="yx-mention">@Divya Rao</span></p>`,
    );
    expect(cleanHtml('<p><span data-type="mention" data-id="1 OR 1=1" data-label="x">@Admin</span></p>')).toBe('<p>@Admin</p>');
    expect(cleanHtml(`<p><span data-type="mention" data-id="${P}" onclick="x()" data-label="&quot;><script>alert(1)</script>">@A</span></p>`)).toBe(
      `<p><span data-type="mention" data-id="${P}" data-label="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;" class="yx-mention">@A</span></p>`,
    );
  });

  it('keeps an image only when it is a YukthiX file, dropping any origin in front', () => {
    expect(cleanHtml(`<p><img src="${url(F)}" data-file-id="${F}" alt="Floor plan" width="900"></p>`)).toBe(`<p><img src="${url(F)}" data-file-id="${F}" alt="Floor plan" /></p>`);
    expect(cleanHtml(`<img src="https://api.yukthix.test${url(F)}" data-file-id="${F}" alt="">`)).toBe(`<img src="${url(F)}" data-file-id="${F}" alt="" />`);
  });

  it.each([
    ['a remote image (tracking pixel)', `<p>x<img src="https://track.test/p.gif"></p>`, '<p>x</p>'],
    ['a remote image dressed as a file', `<img src="https://track.test/p.gif" data-file-id="${F}">`, ''],
    ['a data: image', `<img src="data:image/png;base64,iVBORw0KGgo=" data-file-id="${F}">`, ''],
    ['a javascript: image', `<img src="javascript:alert(1)" data-file-id="${F}">`, ''],
    ['an image whose id is not its link', `<img src="${url(F)}" data-file-id="${P}">`, ''],
    ['an onerror image', `<img src="${url(F)}" data-file-id="${F}" onerror="alert(1)">`, `<img src="${url(F)}" data-file-id="${F}" alt="" />`],
    ['a protocol-relative image', `<img src="//track.test${url(F)}" data-file-id="${F}">`, ''],
  ])('drops %s', (_n, dirty, clean) => {
    expect(cleanHtml(dirty)).toBe(clean);
  });

  it('keeps a file chip linking to a YukthiX file and nothing else on it', () => {
    expect(cleanHtml(`<p><a data-type="file" data-file-id="${F}" data-name="Offer.pdf" data-mime="application/pdf" data-size="20480" href="${url(F)}" onclick="x" style="y">Offer.pdf</a></p>`)).toBe(
      `<p><a data-type="file" data-file-id="${F}" data-name="Offer.pdf" data-mime="application/pdf" data-size="20480" href="${url(F)}" class="yx-file-chip" rel="noopener noreferrer nofollow" target="_blank">Offer.pdf</a></p>`,
    );
    expect(cleanHtml(`<a data-type="file" data-file-id="${F}" href="javascript:alert(1)">x</a>`)).toBe('x');
    expect(cleanHtml(`<a class="yx-file-chip" data-file-id="${F}" href="https://evil.test/files/${F}">x</a>`)).toBe('x');
    expect(cleanHtml(`<a data-type="file" data-file-id="${F}" data-size="big" href="${url(F)}">x</a>`)).toBe(`<a data-type="file" data-file-id="${F}" href="${url(F)}" class="yx-file-chip" rel="noopener noreferrer nofollow" target="_blank">x</a>`);
    expect(cleanHtml(`<a href="https://a.test" data-file-id="${F}" class="yx-mention">x</a>`)).toBe('<a href="https://a.test" rel="noopener noreferrer nofollow" target="_blank">x</a>');
  });

  it('has no video: a video or embed goes, a video link stays a plain link', () => {
    expect(cleanHtml('<video src="https://v.test/a.mp4" controls></video><p><iframe src="https://www.youtube.com/embed/x"></iframe>ok</p><object data="x"></object><embed src="x">')).toBe('<p>ok</p>');
    expect(cleanHtml('<p><a href="https://www.youtube.com/watch?v=x">Watch</a></p>')).toBe('<p><a href="https://www.youtube.com/watch?v=x" rel="noopener noreferrer nofollow" target="_blank">Watch</a></p>');
  });

  it('drops style injection and other tags', () => {
    expect(cleanHtml('<style>p{background:url(https://t.test)}</style><p>a</p><link rel="stylesheet" href="https://t.test/x.css"><meta http-equiv="refresh" content="0;url=https://t.test">')).toBe('<p>a</p>');
    expect(cleanHtml('<h1>big</h1><form action="https://t.test"><input name="p"></form>')).toBe('big');
  });

  it('writes tables, mentions, images and chips as plain text for exports, search, SMS and email', () => {
    const html = cleanHtml(
      `<p>See <span data-type="mention" data-id="${P}" data-label="Divya Rao">@Divya Rao</span></p>` +
        `<table><tbody><tr><th><p>Item</p></th><th><p>Owner</p></th></tr><tr><td><p>Fish &amp; chips</p><p>two</p></td><td><p>Ravi</p></td></tr></tbody></table>` +
        `<p><img src="${url(F)}" data-file-id="${F}" alt="Plan"> <a data-type="file" data-file-id="${F}" data-name="Offer &amp; terms.pdf" href="${url(F)}">Offer</a></p>`,
    );
    expect(htmlToText(html)).toBe('See @Divya Rao\nItem | Owner\nFish & chips two | Ravi\n[Image: Plan] [File: Offer & terms.pdf]');
    expect(htmlToText('<table><tbody><tr><td><table><tbody><tr><td>a</td><td>b</td></tr></tbody></table></td><td>c</td></tr></tbody></table>')).toBe('a | b | c');
  });

  it("keeps the editor's Heading 2, aligned or not, and writes it as its own line", () => {
    expect(cleanHtml('<h2 class="yx-align-center" style="color:red" onclick="x">Terms</h2><h2>Pay</h2>')).toBe('<h2 class="yx-align-center">Terms</h2><h2>Pay</h2>');
    expect(cleanHtml('<h2 class="yx-font-serif">x</h2>')).toBe('<h2>x</h2>');
    expect(htmlToText('<h2>Terms</h2><p>One</p><table><tbody><tr><td><h2>A</h2><p>b</p></td></tr></tbody></table>')).toBe('Terms\nOne\nA b');
  });

  it('lists mentioned people and files, and drops the ones out of scope', () => {
    const html = cleanHtml(
      `<p><span data-type="mention" data-id="${P}" data-label="In">@In</span> <span data-type="mention" data-id="${F}" data-label="Out">@Out</span></p><p><img src="${url(F)}" data-file-id="${F}" alt=""><a data-type="file" data-file-id="${P}" data-name="x.pdf" href="${url(P)}">x.pdf</a></p>`,
    );
    expect(mentionIds(html)).toEqual([P, F]);
    expect(fileIds(html)).toEqual([F, P]);
    expect(dropOutOfScope(html, new Set([P]), new Set([F]))).toBe(
      `<p><span data-type="mention" data-id="${P}" data-label="In" class="yx-mention">@In</span> @Out</p><p><img src="${url(F)}" data-file-id="${F}" alt="" /></p>`,
    );
  });
});
