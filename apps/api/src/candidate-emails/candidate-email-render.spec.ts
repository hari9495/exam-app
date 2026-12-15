import { validate } from 'class-validator';
import { renderTemplate, templateReferencesStatusLink, buildCandidateEmailHtml, cleanEmailBody, EmailBody } from './candidate-email-render';

const ctx = { candidateName: 'Asha Rao', jobTitle: 'Backend Engineer', orgName: 'Acme', recruiterName: 'Priya', statusLink: 'https://x/application/tok' };

describe('renderTemplate', () => {
  it('replaces every known token in subject and body', () => {
    const r = renderTemplate('Hi {{candidateName}} re {{jobTitle}}', 'From {{recruiterName}} at {{orgName}}: {{statusLink}}', ctx);
    expect(r.subject).toBe('Hi Asha Rao re Backend Engineer');
    expect(r.body).toBe('From Priya at Acme: https://x/application/tok');
  });
  it('leaves unknown tokens untouched (visible, not blanked)', () => {
    expect(renderTemplate('{{nope}}', 'x', ctx).subject).toBe('{{nope}}');
  });
  it('is idempotent — a rendered string has no tokens left to replace', () => {
    const once = renderTemplate('{{candidateName}}', '{{orgName}}', ctx);
    const twice = renderTemplate(once.subject, once.body, ctx);
    expect(twice).toEqual(once);
  });
});

describe('templateReferencesStatusLink', () => {
  it('detects the token in subject or body', () => {
    expect(templateReferencesStatusLink('x', 'see {{statusLink}}')).toBe(true);
    expect(templateReferencesStatusLink('{{statusLink}}', 'x')).toBe(true);
    expect(templateReferencesStatusLink('x', 'y')).toBe(false);
  });
});

describe('buildCandidateEmailHtml', () => {
  it('embeds a logo when given and converts newlines to <br>', () => {
    const html = buildCandidateEmailHtml({ logoUrl: 'https://l/logo.png', orgName: 'Acme', bodyText: 'Line 1\nLine 2' });
    expect(html).toContain('<img src="https://l/logo.png"');
    expect(html).toContain('Line 1<br />Line 2');
    expect(html).toContain('Acme');
  });
  it('omits the logo block when logoUrl is null', () => {
    expect(buildCandidateEmailHtml({ logoUrl: null, orgName: null, bodyText: 'Hi' })).not.toContain('<img');
  });
  it('escapes HTML in the recruiter-authored body so it cannot inject markup', () => {
    const html = buildCandidateEmailHtml({ logoUrl: null, orgName: 'Acme', bodyText: 'Hi <script>alert(1)</script> & <b>x</b>' });
    // the raw tags/ampersand must be neutralized to entities, never rendered as markup
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>x</b>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&amp;');
  });
  it('omits the unsubscribe footer when unsubscribeUrl is absent (existing callers unchanged)', () => {
    const html = buildCandidateEmailHtml({ logoUrl: null, orgName: 'Acme', bodyText: 'Hi' });
    expect(html).not.toContain('unsubscribe');
  });
  it('appends an unsubscribe footer with an escaped link when unsubscribeUrl is given', () => {
    const html = buildCandidateEmailHtml({
      logoUrl: null,
      orgName: 'Acme',
      bodyText: 'Hi',
      unsubscribeUrl: 'https://x/unsubscribe/tok-1?a=1&b=2',
    });
    expect(html).toContain('To stop receiving these emails, <a href="https://x/unsubscribe/tok-1?a=1&amp;b=2">unsubscribe</a>.');
  });
});

// Answer 3328: an email body from the editor is HTML. The merge fields survive cleaning and still fill in, with the
// candidate's values escaped; a mention, picture or script goes; the limit counts the words.
describe('email bodies from the editor', () => {
  const ctx = { candidateName: 'Priya <b>R</b> & co', jobTitle: 'QA Lead', orgName: 'Acme', recruiterName: 'Divya', statusLink: 'https://x/yx/application/t?a=1&b=2' };
  it('keeps {{candidateName}} through the cleaner, then fills it in escaped', () => {
    const raw = '<p>Hi <strong>{{candidateName}}</strong>, about {{jobTitle}}: <a href="https://acme.example/jobs">jobs</a> {{statusLink}}</p><span data-type="mention" data-id="u1" data-label="Divya">@Divya</span><img src="/api/v1/x" data-file-id="f1"><script>alert(1)</script>';
    const clean = cleanEmailBody(raw);
    expect(clean).toContain('<strong>{{candidateName}}</strong>');
    expect(clean).toContain('{{jobTitle}}');
    expect(clean).not.toMatch(/data-type="mention"|<img|<script/);
    const r = renderTemplate('About {{jobTitle}} for {{candidateName}}', clean, ctx);
    expect(r.subject).toBe('About QA Lead for Priya <b>R</b> & co'); // the subject is plain text
    expect(r.body).toContain('Hi <strong>Priya &lt;b&gt;R&lt;/b&gt; &amp; co</strong>, about QA Lead');
    expect(r.body).toContain('https://x/yx/application/t?a=1&amp;b=2');
    const html = buildCandidateEmailHtml({ logoUrl: null, orgName: 'Acme', bodyText: r.body, html: true });
    expect(html).toContain('<div><p>Hi <strong>Priya &lt;b&gt;R&lt;/b&gt; &amp; co</strong>');
    expect(html).toContain('<a href="https://acme.example/jobs"');
    expect(html).not.toContain('<b>R</b>');
  });
  it('plain text bodies are unchanged: values as they are, the shell escapes', () => {
    expect(cleanEmailBody('Hi {{candidateName}},\n\nSee you')).toBe('Hi {{candidateName}},\n\nSee you');
    expect(renderTemplate('', 'Hi {{candidateName}}', ctx).body).toBe('Hi Priya <b>R</b> & co');
    expect(buildCandidateEmailHtml({ logoUrl: null, orgName: 'Acme', bodyText: 'a<b>\nb' })).toContain('<div>a&lt;b&gt;<br />b</div>');
  });
  it('EmailBody counts the words: tags alone are empty, formatting does not count, over the limit is refused', async () => {
    class Dto {
      @EmailBody(10) body!: string;
    }
    const check = async (body: string) => (await validate(Object.assign(new Dto(), { body }))).map((e) => Object.values(e.constraints ?? {})[0]);
    expect(await check('<p><strong>0123456789</strong></p>')).toEqual([]);
    expect(await check('<p><strong> </strong></p>')).toEqual(['Enter the message.']);
    expect(await check('<p>01234567890</p>')).toEqual(['Keep the message to 10 characters.']);
    expect(await check('01234567890')).toEqual(['Keep the message to 10 characters.']);
    expect(await check('plain ok')).toEqual([]);
  });
});
