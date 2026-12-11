/**
 * Progressive disclosure for the settings dialog. A rule like
 * `sttProvider=openai,groq ttsProvider=openai` is visible when any of its
 * space-separated conditions holds; each condition lists allowed values.
 */
export function isVisible(rule: string, values: Readonly<Record<string, string>>): boolean {
  const conditions = rule.trim().split(/\s+/).filter(Boolean);
  if (conditions.length === 0) return true;
  return conditions.some((condition) => {
    const [key = "", allowed = ""] = condition.split("=");
    return allowed.split(",").includes(values[key] ?? "");
  });
}
