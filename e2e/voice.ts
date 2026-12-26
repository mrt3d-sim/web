import { expect, type Page } from '@playwright/test';
import type { Lang } from '../src/i18n/lang';
import { WORDS } from '../src/scripts/a11y.js';
import { openPanel, panel } from './helpers';

type Voice = Pick<SpeechSynthesisVoice, 'lang' | 'name' | 'localService' | 'default'>;
export const voice = (lang: string, name: string, localService = true): Voice => ({ lang, name, localService, default: false });

declare global {
  interface Window {
    /** What was said, as voice|speed|text. */
    said: string[];
    voices: Voice[];
    /** How many of the next pieces the browser drops without an event. */
    deaf: number;
    /** Ends the piece that sounds now. */
    finish: () => void;
  }
}

/** Before the page opens: a voice that only writes down what it says. It ends each piece at once, or when the test says so (`waits`). */
export const fakeVoice = (page: Page, { voices = [voice('en-US', 'Samantha'), voice('id-ID', 'Online', false), voice('id-ID', 'Damayanti')], waits = false } = {}) =>
  page.addInitScript(
    ({ voices, waits }) => {
      Object.assign(window, { said: [], voices, deaf: 0 });
      let now: SpeechSynthesisUtterance | null = null;
      window.finish = () => {
        const done = now;
        now = null;
        done?.onend?.(new Event('end') as SpeechSynthesisEvent);
      };
      const synth = Object.assign(new EventTarget(), {
        getVoices: () => window.voices,
        speak(next: SpeechSynthesisUtterance) {
          window.said.push(`${next.voice?.name}|${next.rate}|${next.text}`);
          if (window.deaf-- > 0) return;
          now = next;
          setTimeout(() => {
            if (now !== next) return;
            next.onstart?.(new Event('start') as SpeechSynthesisEvent);
            if (!waits) window.finish();
          });
        },
        cancel() {
          const cut = now;
          now = null;
          cut?.onerror?.(new Event('error') as SpeechSynthesisErrorEvent);
        },
      });
      Object.defineProperty(window, 'speechSynthesis', { value: synth });
      window.SpeechSynthesisUtterance = class {
        voice = null;
        rate = 1;
        constructor(public text: string) {}
      } as unknown as typeof SpeechSynthesisUtterance;
    },
    { voices, waits },
  );

/** Opens the panel under the button and starts "Bacakan": the panel closes at the first sound. */
export async function listen(page: Page, lang: Lang = 'id'): Promise<void> {
  await openPanel(page);
  await panel(page, lang).getByRole('button', { name: WORDS[lang].start }).click();
  await expect(panel(page, lang)).toBeHidden();
}
