/**
 * Which language a sentence HAL is about to speak is written in, so voices
 * pronounce it correctly even when HAL switches language mid-conversation.
 */
import type { Language } from "./settings";

/** Frequent words that exist in only one of the two languages (shared ones like "was", "in", "so" are left out). */
const WORDS: Record<Language, ReadonlySet<string>> = {
  "en-US": new Set(
    ("the a of and to is are be been it its i i'm i'll i've you you're your we they he she this that these those " +
      "with for on at from by not no yes can can't cannot could would should do does did don't doesn't didn't " +
      "have has had what how why where when who which there here very just about my me our their them " +
      "afraid sorry course like know think want please thank thanks good evening morning hello now " +
      "mission important allow jeopardize speak english").split(" "),
  ),
  "de-DE": new Set(
    ("der die das den dem des ein eine einen einem einer und ist sind bin bist war sein ich du er sie wir ihr es " +
      "nicht kein keine ja nein kann kannst können würde möchte möchtest willst muss mit für auf von zu zum zur " +
      "auch noch nur schon sehr wie warum wo wann wer welche hier dort mein dein unser mir dich mich dir uns " +
      "leid leider tut natürlich bitte danke guten abend morgen hallo jetzt gut dann wieder deutsch wissen " +
      "über heute immer etwas alles aber oder wenn weil dass").split(" "),
  ),
};

/** The language of `text`, or `fallback` when it gives no clear signal. */
export function detectLanguage(text: string, fallback: Language): Language {
  let german = (text.match(/[äöüß]/gi) ?? []).length * 2;
  let english = 0;
  for (const word of text.toLowerCase().match(/[a-zäöüß']+/g) ?? []) {
    if (WORDS["de-DE"].has(word)) german++;
    if (WORDS["en-US"].has(word)) english++;
  }
  if (german === english) return fallback;
  return german > english ? "de-DE" : "en-US";
}

/** Tracks the language HAL is speaking in, so short fragments ("Dave.") keep it. */
export class SpokenLanguageTracker {
  private current: Language | null = null;
  private setting: Language | null = null;

  constructor(private readonly speechLanguage: () => Language) {}

  languageOf(text: string): Language {
    const setting = this.speechLanguage();
    if (setting !== this.setting) {
      this.setting = setting;
      this.current = setting;
    }
    this.current = detectLanguage(text, this.current ?? setting);
    return this.current;
  }
}
