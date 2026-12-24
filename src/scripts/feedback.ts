import type { components } from '../content/schema';
import type { MessageKey } from '../i18n/catalog';
import type { Lang } from '../i18n/lang';
import { inWords, length, LIMITS, PATTERNS, plain, readReference, readReport, TURNSTILE, type View } from './feedback-values';

type Schemas = components['schemas'];
type Word<K = MessageKey> = K extends `feedback.${infer Rest}` ? Rest : never;
/** What this page uses of https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/ */
type Turnstile = { render(box: HTMLElement, options: Record<string, unknown>): string; reset(widget: string): void };

const html = document.documentElement;
const lang = html.lang as Lang;
const main = document.querySelector<HTMLElement>('main')!;
const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;

const words = JSON.parse(main.dataset.words!) as Record<string, string>;
/** A word that cms has and this page does not know yet shows by its key. */
const say = (key: Word, values: Record<string, string | number> = {}) =>
  (words[`feedback.${key}`] ?? key).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]));
const number = (n: number) => n.toLocaleString(lang);
const date = (iso: string) => new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(iso));

/** An answer of cms: `undefined` without a connection, `null` when it takes too long, and then what was sent may have arrived. */
async function ask(path = '', init?: RequestInit): Promise<Response | null | undefined> {
  try {
    return await fetch(new URL(`/api/v1/feedback${path}`, main.dataset.cms), { ...init, signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    return (e as Error).name === 'TimeoutError' ? null : undefined;
  }
}
const read = async <T>(answer: Response | null | undefined) => (await answer?.json().catch(() => undefined)) as T | undefined;

function tooMany(answer: Response): string {
  const seconds = Number(answer.headers.get('Retry-After'));
  return seconds > 0 ? say('say.wait', { time: inWords(seconds, lang) }) : say('say.later');
}

// The form

const form = $<HTMLFormElement>('feedback');
const message = $<HTMLTextAreaElement>('message');
const send = $('send');
const problem = $('problem');
const chosen = (name: string) => form.querySelector<HTMLInputElement>(`[name=${name}]:checked`);
const value = (name: string) => plain(form.querySelector<HTMLInputElement>(`[name=${name}]`)!.value);

let view: View | undefined;
let brought = '';
function takeReport(): void {
  brought = location.search;
  const report = readReport(brought);
  for (const name of ['kind', 'app'] as const) {
    if (report[name]) form.querySelector<HTMLInputElement>(`[name=${name}][value=${report[name]}]`)!.checked = true;
  }
  if (report.rest !== brought) history.replaceState(history.state, '', Object.assign(new URL(location.href), { search: report.rest }));
  view = report.view;
  if (!view) return;
  const { floor, sim_time, camera, version } = view;
  const [x, y, z, ...target] = camera?.split(',') ?? [];
  const wib = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang, { dateStyle: 'long', timeStyle: 'short', timeZone: 'Asia/Jakarta' });
  const shown = {
    floor: floor && (words[`feedback.floor.${floor}`] ?? floor),
    sim_time: sim_time === undefined ? undefined : `${wib.format(sim_time * 1000)} WIB`,
    camera: camera && `${[x, y, z].join('; ')} → ${target.join('; ')}`,
    version,
  };
  for (const [name, text] of Object.entries(shown)) {
    const row = form.querySelector<HTMLElement>(`[data-view=${name}]`)!;
    row.hidden = !text;
    row.querySelector('dd')!.textContent = text ?? '';
  }
  $('along').hidden = false;
}
// The menu opens the other language with the query of the address, where the report no longer is.
for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-menu=lang] a')) {
  link.addEventListener('click', () => brought && (link.search = brought));
}
$('leave-out').addEventListener('click', () => {
  view = undefined;
  brought = '';
  $('along').hidden = true;
  $('left-out').textContent = say('say.removed');
  message.focus();
});

const STEPS = [0, 10, 20, 50, 100];
function count(): void {
  const n = length(plain(message.value));
  const left = LIMITS.message - n;
  $('count').textContent = say('say.count', { n: number(n), max: number(LIMITS.message) });
  const step = STEPS.find((s) => left <= s);
  const heard = left < 0 ? say('say.over') : step === undefined ? '' : say('say.left', { n: step });
  // The same words, written again, may be read out at every letter.
  if ($('left').textContent !== heard) $('left').textContent = heard;
}
message.addEventListener('input', count);
// The other language is another page, so its text would be gone as after a reload. The form is hidden once it is sent.
addEventListener('beforeunload', (e) => {
  if (!form.hidden && plain(message.value)) e.preventDefault();
});

const clear = $('clear-rating');
const rated = () => (clear.hidden = !chosen('rating'));
form.addEventListener('change', rated);
clear.addEventListener('click', () => {
  chosen('rating')!.checked = false;
  rated();
  form.querySelector<HTMLInputElement>('[name=rating]')!.focus();
});

// Cloudflare's check against robots: loaded when somebody starts to fill in the form.

let siteKey = '';
let widget: string | undefined;
let loading = false;
/** `undefined`: on its way. Empty: failed or too old. */
let token: string | undefined;
let waiting: ((token: string) => void) | undefined;
function settle(next: string): true {
  token = next;
  waiting?.(next);
  waiting = undefined;
  // Tells the widget that a failure is dealt with, so it writes none into the console.
  return true;
}
const turnstile = () => (window as unknown as { turnstile: Turnstile }).turnstile;
function check(): void {
  if (loading) return;
  loading = true;
  const script = document.createElement('script');
  script.src = `${TURNSTILE}/turnstile/v0/api.js?render=explicit`;
  const failed = () => {
    loading = false;
    settle('');
  };
  script.addEventListener('error', failed);
  script.addEventListener('load', () => {
    try {
      widget = turnstile().render($('turnstile'), {
        sitekey: siteKey,
        language: lang,
        theme: html.dataset.theme ?? 'auto',
        // The other one is at least 300 px wide, more than a phone of 320 px has.
        size: form.clientWidth < 300 ? 'compact' : 'flexible',
        'response-field': false,
        callback: settle,
        'error-callback': () => settle(''),
        'expired-callback': () => settle(''),
        'timeout-callback': () => settle(''),
        'unsupported-callback': () => settle(''),
      });
    } catch {
      // A blocker may answer with an empty script.
      failed();
    }
  });
  document.head.append(script);
}
/** A token counts once, so every answer but a stored entry needs a new one. */
function again(): void {
  token = undefined;
  if (widget) turnstile().reset(widget);
  else check();
}
function passed(): Promise<string> {
  if (token) return Promise.resolve(token);
  if (token === '') again();
  else check();
  return new Promise((done) => (waiting = done));
}
form.addEventListener('input', check, { once: true });

// Sending

const FIELDS = ['kind', 'app', 'message', 'name', 'email'] as const;
type Field = (typeof FIELDS)[number];

function showProblem(text: string, fields: Partial<Record<Field, string>> = {}): void {
  $('problem-title').textContent = text;
  const items: HTMLElement[] = [];
  for (const field of FIELDS) {
    const wrong = fields[field];
    const error = $(`${field}-error`);
    error.textContent = wrong ?? '';
    error.hidden = !wrong;
    const control = $(field);
    if (!wrong) {
      control.removeAttribute('aria-invalid');
      continue;
    }
    control.setAttribute('aria-invalid', 'true');
    const link = document.createElement('a');
    link.href = `#${field}`;
    link.textContent = wrong;
    link.addEventListener('click', (e) => {
      e.preventDefault();
      // Without it a press with a mouse or a finger leaves a radio input without a ring. TypeScript does not know it yet.
      (chosen(field) ?? control.querySelector('input') ?? control).focus({ focusVisible: true } as FocusOptions);
    });
    const item = document.createElement('li');
    item.append(link);
    items.push(item);
  }
  $('problem-list').replaceChildren(...items);
  problem.hidden = !text;
  if (text) problem.focus();
}

/** What is sent, without the token; nothing when a field is not right, and then the page says which. */
function entry(): Omit<Schemas['Feedback'], 'turnstile'> | undefined {
  const [kind, app, text, name, email] = [chosen('kind')?.value, chosen('app')?.value, value('message'), value('name'), value('email')];
  const wrong: Partial<Record<Field, string>> = {};
  if (!kind) wrong.kind = say('say.noKind');
  if (!app) wrong.app = say('say.noApp');
  if (!text) wrong.message = say('say.noMessage');
  else if (length(text) > LIMITS.message) wrong.message = say('say.longMessage', { n: number(length(text)), max: number(LIMITS.message) });
  if (length(name) > LIMITS.name) wrong.name = say('say.longName', { max: LIMITS.name });
  if (email && (length(email) > LIMITS.email || !PATTERNS.email.test(email))) wrong.email = say('say.badEmail');
  const count = Object.keys(wrong).length;
  showProblem(count ? say('say.problems') : '', wrong);
  if (count) return undefined;
  const rating = chosen('rating');
  return {
    kind: kind as Schemas['FeedbackKind'],
    app: app as Schemas['FeedbackApp'],
    message: text,
    ...(rating && { rating: Number(rating.value) }),
    ...(name && { name }),
    ...(email && { email }),
    public: chosen('public') !== null,
    lang,
    ...(view && { view }),
    website: form.querySelector<HTMLInputElement>('[name=website]')!.value,
  };
}

async function refusal(answer: Response | null | undefined): Promise<void> {
  if (answer === null) return showProblem(say('say.late'));
  const kept = (text: string) => showProblem(`${text} ${say('say.kept')}`);
  if (!answer) return kept(say('say.offline'));
  if (answer.status === 400) return showProblem(say('say.invalid'));
  if (answer.status === 403) return showProblem(say('say.challenge'));
  if (answer.status === 413) return showProblem(say('say.large'));
  if (answer.status === 429) return kept(tooMany(answer));
  if ((await read<Schemas['ErrorBody']>(answer))?.reason !== 'feedback_closed') return kept(say('say.unavailable'));
  showProblem(say('say.formClosed'));
  const link = document.createElement('a');
  link.href = $<HTMLAnchorElement>('forum').href;
  link.textContent = $('forum').textContent;
  $('problem-title').append(' ', link);
}

let busy = false;
form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!busy) void submit();
});
async function submit(): Promise<void> {
  const sent = entry();
  if (!sent) return;
  const status = $('sending');
  const work = (now: boolean) => {
    busy = now;
    // Not `disabled`, which would take the focus away.
    send.setAttribute('aria-disabled', String(now));
    if (!now) status.textContent = '';
  };
  work(true);
  if (!token) status.textContent = say('say.checking');
  const turnstile = await passed();
  if (!turnstile) {
    work(false);
    return showProblem(say('say.challenge'));
  }
  status.textContent = say('say.sending');
  const answer = await ask('', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...sent, turnstile }) });
  const receipt = answer?.status === 201 ? await read<Schemas['FeedbackReceipt']>(answer) : undefined;
  work(false);
  if (receipt) return thank(receipt.reference);
  again();
  await refusal(answer);
}

function thank(reference: string): void {
  brought = '';
  form.hidden = true;
  $('thanks').hidden = false;
  $('reference').textContent = reference;
  $<HTMLInputElement>('follow-code').value = reference;
  $('thanks-title').focus();
}
$('copy').addEventListener('click', () => {
  navigator.clipboard.writeText($('reference').textContent!).then(
    () => ($('copied').textContent = say('say.copied')),
    () => ($('copied').textContent = say('say.copyFailed')),
  );
});

// What became of an entry

$('follow').addEventListener('submit', (e) => {
  e.preventDefault();
  void follow();
});
async function follow(): Promise<void> {
  const input = $<HTMLInputElement>('follow-code');
  const result = $('follow-answer');
  const reference = readReference(input.value);
  input.setAttribute('aria-invalid', String(!reference));
  if (!reference) {
    result.textContent = say('say.badCode');
    return input.focus();
  }
  // The answer for another code must not stand there meanwhile.
  result.textContent = '';
  const answer = await ask(`/${reference}`);
  const found = answer?.ok ? await read<Schemas['FeedbackStatus']>(answer) : undefined;
  if (found) {
    const status = say('say.status', { state: say(`state.${found.status}`), date: date(found.sent_on) });
    result.textContent = found.published ? `${status} ${say('say.shown')}` : status;
  } else if (!answer) result.textContent = say('say.offline');
  else if (answer.status === 404) result.textContent = say('say.unknownCode');
  else if (answer.status === 429) result.textContent = tooMany(answer);
  else result.textContent = say('say.unavailable');
}

// What the service says when the page opens

function publish({ entries, rating }: Schemas['FeedbackPage']): void {
  const template = $<HTMLTemplateElement>('entry').content;
  for (const e of entries) {
    const item = template.cloneNode(true) as DocumentFragment;
    const text = item.querySelector<HTMLElement>('.entry-text')!;
    text.textContent = e.message;
    if (e.lang !== lang) text.lang = e.lang;
    item.querySelector('.entry-about')!.textContent = [
      e.name ?? say('say.anonymous'),
      date(e.sent_on),
      say(`kind.${e.kind}`),
      say(`app.${e.app}`),
      ...(e.rating === null ? [] : [say('say.rated', { n: e.rating, word: say(`rating.${e.rating}` as Word) })]),
      // Published, so read; the other states say what comes of it.
      ...(e.status === 'new' || e.status === 'read' ? [] : [say(`state.${e.status}`)]),
    ].join(' · ');
    $('entries').append(item);
  }
  $('none').hidden = entries.length > 0;
  if (rating) $('average').textContent = say('say.average', { average: number(rating.average), count: number(rating.count) });
  $('average').hidden = !rating;
  $('published').hidden = false;
}

async function start(): Promise<void> {
  $('loading').hidden = false;
  const answer = await ask();
  const page = answer?.ok ? await read<Schemas['FeedbackPage']>(answer) : undefined;
  $('loading').hidden = true;
  if (page) {
    publish(page);
    $('code').hidden = false;
  }
  if (!page?.open || !page.site_key) {
    $('closed').hidden = false;
    return;
  }
  siteKey = page.site_key;
  takeReport();
  // A browser may have kept what was filled in before a reload.
  count();
  rated();
  form.hidden = false;
}
// An answer of another shape, or a date that nobody can read, closes the form and not the page.
start().catch(() => ($('closed').hidden = false));
