import { buildSystemPrompt } from "./persona";
import { DEFAULT_SETTINGS } from "./settings";

describe("buildSystemPrompt", () => {
  const date = new Date("2026-12-10T19:00:00Z");

  it("describes HAL and the voice-only constraints", () => {
    const p = buildSystemPrompt(DEFAULT_SETTINGS, date);
    expect(p).toMatch(/HAL 9000/);
    expect(p).toMatch(/gesprochen|spoken/i);
    expect(p).toMatch(/Markdown/);
  });

  it("uses the configured user name", () => {
    expect(buildSystemPrompt({ ...DEFAULT_SETTINGS, userName: "Frank" }, date)).toMatch(/Frank/);
  });

  it("contains only the date (not the time) so the prompt stays cacheable within a day", () => {
    const a = buildSystemPrompt(DEFAULT_SETTINGS, new Date("2026-12-10T08:00:00Z"));
    const b = buildSystemPrompt(DEFAULT_SETTINGS, new Date("2026-12-10T18:00:00Z"));
    expect(a).toBe(b);
    expect(a).toMatch(/2026-12-10/);
  });

  it("mentions tools only when MCP servers are enabled", () => {
    expect(buildSystemPrompt(DEFAULT_SETTINGS, date)).not.toMatch(/Werkzeug/);
    const withMcp = {
      ...DEFAULT_SETTINGS,
      mcpServers: [{ name: "x", url: "https://x.example", token: "", enabled: true }],
    };
    expect(buildSystemPrompt(withMcp, date)).toMatch(/Werkzeug/);
  });

  it("appends custom instructions", () => {
    const p = buildSystemPrompt({ ...DEFAULT_SETTINGS, customInstructions: "Sprich Plattdeutsch." }, date);
    expect(p).toMatch(/Sprich Plattdeutsch\./);
  });
});
