/**
 * Splits a stream of text deltas into speakable chunks (usually sentences)
 * so speech synthesis can start before the full answer is generated.
 */
export interface SentenceChunkerOptions {
  /** Clauses longer than this are split at the next comma/semicolon/colon. */
  softLimit?: number;
}

const ABBREVIATIONS = /(?:\b(?:z|d|u|o|v|bzw|ca|etc|evtl|ggf|inkl|usw|vgl|Dr|Mr|Mrs|Ms|Nr|St|Prof|e\.g|i\.e)|\b[A-Za-zÄÖÜäöü])\.$/;

export function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[*_`#>]+/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

export class SentenceChunker {
  private buffer = "";
  private readonly softLimit: number;

  constructor(options: SentenceChunkerOptions = {}) {
    this.softLimit = options.softLimit ?? 160;
  }

  push(delta: string): string[] {
    this.buffer += delta;
    const out: string[] = [];
    let chunk: string | null;
    while ((chunk = this.takeNext()) !== null) {
      const clean = stripMarkdown(chunk);
      if (clean) out.push(clean);
    }
    return out;
  }

  flush(): string[] {
    const rest = stripMarkdown(this.buffer);
    this.buffer = "";
    return rest ? [rest] : [];
  }

  private takeNext(): string | null {
    const buf = this.buffer;
    for (let i = 0; i < buf.length; i++) {
      const ch = buf[i];
      if (ch === "\n") {
        return this.cut(i, i + 1);
      }
      if (ch === "." || ch === "!" || ch === "?" || ch === "…") {
        const next = buf[i + 1];
        if (next === undefined) return null; // wait: could be "3." of "3.5"
        if (!/\s/.test(next)) continue;
        if (ch === "." && ABBREVIATIONS.test(buf.slice(0, i + 1))) continue;
        return this.cut(i + 1, i + 1);
      }
    }
    if (buf.length > this.softLimit) {
      const m = /[,;:](?=\s)/g;
      let match: RegExpExecArray | null;
      let pos = -1;
      while ((match = m.exec(buf)) !== null) {
        if (match.index >= 20) {
          pos = match.index;
          break;
        }
      }
      if (pos >= 0) return this.cut(pos + 1, pos + 1);
    }
    return null;
  }

  private cut(end: number, restStart: number): string {
    const chunk = this.buffer.slice(0, end);
    this.buffer = this.buffer.slice(restStart).replace(/^\s+/, "");
    return chunk;
  }
}
