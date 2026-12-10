/**
 * Whisper-style models tend to "hear" these phrases in silence or noise.
 * Returns the cleaned transcript, or null if nothing meaningful was said.
 */
const HALLUCINATIONS: RegExp[] = [
  /^untertitel(ung)?\b.*$/i,
  /amara\.org/i,
  /^(vielen )?dank(e)?( schön| fürs zuschauen| für ihre aufmerksamkeit)?[.!]?$/i,
  /^thanks? (you )?(for watching|for listening)[.!]?$/i,
  /^thank you[.!]?$/i,
  /^(\[|\()?(musik|music|applaus|applause|stille|silence)(\]|\))?[.!]?$/i,
  /^bis zum nächsten mal[.!]?$/i,
  /^tschüss[.!]?$/i,
  /^(you|bye)[.!]?$/i,
];

export function cleanTranscript(raw: string | null | undefined): string | null {
  const text = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!/[\p{L}\p{N}]/u.test(text)) return null;
  if (HALLUCINATIONS.some((re) => re.test(text))) return null;
  return text;
}
