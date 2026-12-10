export class TranscriptView {
  constructor(private readonly list: HTMLOListElement) {}

  add(role: "user" | "hal", text: string, userName: string): void {
    const li = document.createElement("li");
    li.dataset.role = role;
    li.dataset.who = role === "hal" ? "HAL 9000" : userName.toUpperCase();
    li.textContent = text;
    this.list.append(li);
    li.scrollIntoView({ block: "end" });
  }

  clear(): void {
    this.list.replaceChildren();
  }
}
