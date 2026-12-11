// @vitest-environment jsdom
import { PermissionDialog } from "./permissionDialog";

function setup() {
  document.body.innerHTML = `
    <dialog id="perm">
      <form method="dialog">
        <section data-variant="ask"></section>
        <section data-variant="blocked"></section>
        <button value="mic+camera" data-variant="ask">Allow</button>
        <button value="mic" data-variant="ask">Mic only</button>
        <button value="retry" data-variant="blocked">Try again</button>
        <button value="cancel">Not now</button>
      </form>
    </dialog>`;
  const dialog = document.querySelector<HTMLDialogElement>("#perm")!;
  // jsdom lacks the modal API; emulate what the browser does.
  dialog.showModal = () => dialog.setAttribute("open", "");
  dialog.close = (value?: string) => {
    dialog.returnValue = value ?? "";
    dialog.removeAttribute("open");
    dialog.dispatchEvent(new Event("close"));
  };
  return { view: new PermissionDialog(dialog), dialog };
}

describe("PermissionDialog", () => {
  it("shows only the parts of the chosen variant and resolves with the clicked choice", async () => {
    const { view, dialog } = setup();
    const answer = view.ask("ask");
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector<HTMLElement>('section[data-variant="ask"]')!.hidden).toBe(false);
    expect(dialog.querySelector<HTMLElement>('section[data-variant="blocked"]')!.hidden).toBe(true);
    expect(dialog.querySelector<HTMLElement>('button[value="retry"]')!.hidden).toBe(true);
    dialog.close("mic");
    await expect(answer).resolves.toBe("mic");
  });

  it("treats Escape or an unknown value as cancel", async () => {
    const { view, dialog } = setup();
    const answer = view.ask("blocked");
    expect(dialog.querySelector<HTMLElement>('button[value="mic"]')!.hidden).toBe(true);
    dialog.close();
    await expect(answer).resolves.toBe("cancel");
  });
});
