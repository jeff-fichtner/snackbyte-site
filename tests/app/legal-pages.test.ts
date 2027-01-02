// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { copy } from '@snackbyte/brand';
// @ts-expect-error — plain JS build script, no types
import { renderLegal } from '../../scripts/build-legal.mjs';

// The privacy policy and the terms are given to Google by their URLs, so the pages must be
// there, readable and on the brand; the words are the owner's, approved as written.

const SAMPLE = [
  '# Privacy policy',
  '',
  'Last changed October 21, 2026.',
  '',
  'An opening paragraph.',
  '',
  '## A section',
  '',
  'What it says.',
  '',
  '## Another',
  '',
  '- one',
  '- two',
  '',
].join('\n');

describe('the legal page generator', () => {
  const page: string = renderLegal('privacy', SAMPLE);

  it('links the page kit and the favicon, and nothing else of its own', () => {
    expect(page).toContain('<link rel="stylesheet" href="/kit/page.css">');
    expect(page).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml">');
    expect(page).not.toMatch(/<script/i);
    expect(page).not.toMatch(/<style/i);
    expect(page).not.toMatch(/\sstyle=/i);
  });

  it('names the page with the name lowercase, and points at its one address', () => {
    expect(page).toContain(`<title>${copy.name} privacy policy</title>`);
    expect(page).toContain('<link rel="canonical" href="https://snackbyte.io/privacy">');
    expect(page).toContain('<meta property="og:url" content="https://snackbyte.io/privacy">');
    expect(renderLegal('terms', SAMPLE.replace('Privacy policy', 'Terms of service'))).toContain(
      `<title>${copy.name} terms of service</title>`,
    );
  });

  it('sets its text in the legal face, below a title in the title cut', () => {
    expect(page).toMatch(/<html lang="en" data-face="legal">/);
  });

  it('is published, so nothing asks search engines to stay away', () => {
    expect(page).not.toMatch(/name="robots"/i);
  });

  it('makes the source title the one heading, with the date under it', () => {
    expect([...page.matchAll(/<h1>/g)]).toHaveLength(1);
    expect(page).toContain('<h1>Privacy policy</h1>');
    expect(page).toContain('<p class="lede">Last changed October 21, 2026.</p>');
  });

  it('puts the opening and each section in a block of its own', () => {
    expect([...page.matchAll(/<section class="card">/g)]).toHaveLength(3);
    expect(page).toContain('<h2>A section</h2>');
    expect(page).toContain('<li>two</li>');
  });

  it('signs the page with the wordmark, linked home', () => {
    expect(page).toContain(`<a class="wordmark" href="/">${copy.name}</a>`);
  });

  it('fills every placeholder', () => {
    expect(page).not.toContain('%legal:');
  });

  it('refuses a source with no date line under its title, naming the file', () => {
    const undated = SAMPLE.replace('Last changed October 21, 2026.\n\n', '');
    expect(() => renderLegal('privacy', undated)).toThrow(/privacy\.md.*Last changed/);
    const vague = SAMPLE.replace('October 21, 2026', 'recently');
    expect(() => renderLegal('privacy', vague)).toThrow(/privacy\.md.*Last changed/);
  });

  it('refuses a page it does not know', () => {
    expect(() => renderLegal('cookies', SAMPLE)).toThrow(/cookies/);
  });

  it('reads a source saved with Windows line endings the same way', () => {
    expect(renderLegal('privacy', SAMPLE.replace(/\n/g, '\r\n'))).toBe(page);
  });

  it('takes the page title from the source heading, so the two cannot drift', () => {
    const renamed = renderLegal('privacy', SAMPLE.replace('# Privacy policy', '# Privacy notice'));
    expect(renamed).toContain(`<title>${copy.name} privacy notice</title>`);
    expect(renamed).toContain('<h1>Privacy notice</h1>');
  });
});

// The words themselves. Whether each statement is true is checked against the fact register
// (specs/002-privacy-terms/facts.md) by a person; these guards hold what a rushed edit breaks
// quietly: the name, the voice, the addresses, and the promises the spec forbids.

const source = (name: string) =>
  readFileSync(join(process.cwd(), `src/web/legal/${name}.md`), 'utf8');

/** The words a reader sees: link targets and code spans left out. */
const prose = (md: string) => md.replace(/\]\([^)]*\)/g, ']').replace(/`[^`]*`/g, '');

/** Acronyms the policy and the terms need; any other word in capitals breaks the voice. */
const ACRONYMS = ['IP', 'ID', 'KMS', 'PKCE', 'SQL', 'LLC', 'QR'];

function holdsTheVoice(name: string) {
  const text = prose(source(name));
  it('names the company once by its legal name, and is lowercase everywhere else', () => {
    expect([...text.matchAll(/Snackbyte LLC/g)]).toHaveLength(1);
    expect([...text.matchAll(/Snackbyte/g)]).toHaveLength(1);
  });
  it('writes no word in capitals but the acronyms it needs', () => {
    const shouting = [...text.matchAll(/\b[A-Z]{2,}\b/g)].map((m) => m[0]);
    expect(shouting.filter((w) => !ACRONYMS.includes(w))).toEqual([]);
  });
  it('raises its voice nowhere', () => {
    expect(text).not.toContain('!');
  });
}

/** The words of one section of the policy, from its heading to the next. */
function section(heading: string): string {
  const words = source('privacy')
    .split(/^## /m)
    .find((part) => part.startsWith(`${heading}\n`));
  if (!words) throw new Error(`the privacy policy has no section "${heading}"`);
  return words;
}

describe('the privacy policy', () => {
  const text = prose(source('privacy'));
  holdsTheVoice('privacy');

  it('gives the privacy address and the security address', () => {
    expect(source('privacy')).toContain('privacy@snackbyte.io');
    expect(source('privacy')).toContain('security@snackbyte.io');
  });

  it('makes the three promises the owner approved', () => {
    expect(text).toMatch(/don['’]t sell/i);
    expect(text).toMatch(/advertising/i);
    expect(text).toMatch(/ask us to delete it, and we will/i);
    expect(text).toMatch(/this page changes first/i);
  });

  it('promises nothing that is not true yet, and says nothing it has no fact for', () => {
    expect(text).not.toMatch(/deleted? after (a|one) year/i);
    expect(text).not.toMatch(/\bchild(ren)?\b|\bminors?\b|\bunder 1[0-9]\b/i);
    expect(text).not.toMatch(/\bby hand\b|\bmanually\b/i);
  });

  it('says what is asked of Google, and that no password is kept', () => {
    expect(text).toMatch(/nothing else in your Google account/);
    expect(text).toMatch(/stores no passwords, ever/);
    expect(text).toMatch(/never your Google id/);
  });

  it('says how long sign-in records and unfinished sign-ins are kept', () => {
    expect(text).toMatch(/older ones are deleted twice a day/);
    expect(text).toMatch(
      /do not finish leaves what Google sent about the account for fourteen days/,
    );
  });

  it('names the cookie a sign-out leaves, and how long it lasts', () => {
    expect(source('privacy')).toContain('`__Host-signed-out`');
    expect(text).toMatch(/up to 400 days/);
  });

  it('names the landing page among what logs requests', () => {
    expect(text).toMatch(/nod's landing page/);
  });

  it('says what an app keeps as a limit, and that an app keeping more is named', () => {
    const keeps = section('What an app keeps');
    expect(keeps).toMatch(/ends within 30 days/);
    expect(keeps).toMatch(
      /the name your latest sign-in gave, so the people who manage the app's access list can see who is on it/,
    );
    expect(keeps).toMatch(/owner and admins see its access list, with the names on it/);
    expect(keeps).toMatch(/choices you make in the app/);
    expect(keeps).toMatch(/no tracking and no analytics/);
    expect(keeps).toMatch(/no one else receives it/);
    expect(keeps).toMatch(/keeps more than this has a section of its own/);
  });

  it('says what an access list holds about a person, the email only until they sign in', () => {
    const keeps = section('What an app keeps');
    expect(keeps).toMatch(/Your entry on its access list,/);
    expect(keeps).toMatch(
      /your snackbyte id, your role, what you may see in the app, when you were added and when you first signed in/,
    );
    expect(keeps).toMatch(/Until you sign in, it holds the email address you were added with/);
  });

  it('says when an access list entry and the record of a person end', () => {
    expect(section('What an app keeps')).toMatch(/until you are taken off the list, then deleted/);
  });

  it('says what an app logs beyond each request, and for how long', () => {
    expect(section('What an app keeps')).toMatch(
      /each sign-in, each choice you make and each change to the access list, by snackbyte id\. Google Cloud deletes those logs after 30 days/,
    );
  });

  it('places in Cloud SQL only what signing in keeps, not what an app keeps', () => {
    expect(section('Where it is kept, and who sees it')).toMatch(
      /What we keep to sign you in is held in Google Cloud, in Cloud SQL/,
    );
    expect(section('What an app keeps')).not.toMatch(/Cloud SQL/);
  });

  it('opens what an app keeps with every reason the list below it needs', () => {
    expect(section('What an app keeps')).toMatch(
      /let you in, keep you signed in, show who is on its list, and remember the choices you make in it:/,
    );
  });

  it('gives one answer on who sees what is kept, wherever it says so', () => {
    for (const heading of ['What an app keeps', 'Where it is kept, and who sees it']) {
      expect(section(heading), heading).toMatch(/owner and admins see/);
      expect(section(heading), heading).toMatch(/no one else receives it/i);
    }
  });
});

describe('the terms of service', () => {
  const text = prose(source('terms'));
  holdsTheVoice('terms');

  it('states the owner’s legal choices: California law, Inyo County, and the cap', () => {
    expect(text).toMatch(/California law/);
    expect(text).toMatch(/Inyo County/);
    expect(text).toMatch(/twelve months/);
    expect(text).toContain('$100');
  });

  it('gives the warranty and the liability limit each a heading of its own', () => {
    expect(source('terms')).toMatch(/^## No warranty$/m);
    expect(source('terms')).toMatch(/^## Limit of liability$/m);
  });

  it('promises no uptime, no refunds and no notice in advance', () => {
    expect(text).not.toMatch(/uptime|refund|advance notice|in advance|guarantee/i);
  });

  it('says where to report a security problem', () => {
    expect(source('terms')).toContain('security@snackbyte.io');
  });
});

describe('the privacy policy, about this site', () => {
  const site = /^## This site$([\s\S]*?)(?=^## )/m.exec(source('privacy'))?.[1] ?? '';

  it('comes before signing in, and says what the site keeps and for how long', () => {
    expect(source('privacy').indexOf('## This site')).toBeLessThan(
      source('privacy').indexOf('## Signing in with Google'),
    );
    expect(site).toMatch(/no cookies/);
    expect(site).toMatch(/no analytics/);
    expect(site).toMatch(/serves its own typefaces/);
    expect(site).toMatch(/client's own design may load that design's fonts from Google Fonts/);
    expect(site).toMatch(/30 days/);
  });
});

describe('the privacy policy, about the short links', () => {
  const links = /^## Short links$([\s\S]*?)(?=^## )/m.exec(source('privacy'))?.[1] ?? '';

  it('sits between this site and signing in, and is in the scope', () => {
    const p = source('privacy');
    expect(p.indexOf('## This site')).toBeLessThan(p.indexOf('## Short links'));
    expect(p.indexOf('## Short links')).toBeLessThan(p.indexOf('## Signing in with Google'));
    expect(p).toMatch(/covers this site, its short links at go\.snackbyte\.io/);
  });

  it('says what a followed link leaves behind, and that no click is counted', () => {
    // When click tracking ships in snackbyte-links, this section changes first, and so does this.
    expect(links).toMatch(/30 days/);
    expect(links).toMatch(/No click is counted/);
    expect(links).toMatch(/for an hour/);
  });
});
