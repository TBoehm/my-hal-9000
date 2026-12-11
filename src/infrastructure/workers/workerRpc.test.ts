import { WorkerRpc, type RpcReply, type WorkerLike } from "./workerRpc";

interface Req {
  text: string;
}

class FakeWorker implements WorkerLike<Req, string> {
  sent: (Req & { id: number })[] = [];
  onmessage: ((e: MessageEvent<RpcReply<string>>) => void) | null = null;
  postMessage(message: Req & { id: number }): void {
    this.sent.push(message);
  }
  reply(message: RpcReply<string>): void {
    this.onmessage?.({ data: message } as MessageEvent<RpcReply<string>>);
  }
}

describe("WorkerRpc", () => {
  it("resolves each call with the matching reply and creates the worker once", async () => {
    const worker = new FakeWorker();
    const create = vi.fn(() => worker);
    const rpc = new WorkerRpc<Req, string>(create);
    const first = rpc.call({ text: "a" }, new AbortController().signal);
    const second = rpc.call({ text: "b" }, new AbortController().signal);
    const [a, b] = worker.sent;
    expect(a).toMatchObject({ text: "a" });
    worker.reply({ id: b!.id, type: "done", result: "B" });
    worker.reply({ id: a!.id, type: "done", result: "A" });
    await expect(first).resolves.toBe("A");
    await expect(second).resolves.toBe("B");
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("forwards status updates to the caller", async () => {
    const worker = new FakeWorker();
    const rpc = new WorkerRpc<Req, string>(() => worker);
    const statuses: string[] = [];
    const call = rpc.call({ text: "a" }, new AbortController().signal, (s) => statuses.push(s));
    const id = worker.sent[0]!.id;
    worker.reply({ id, type: "status", text: "Downloading voice … 10 %" });
    worker.reply({ id, type: "done", result: "ok" });
    await call;
    expect(statuses).toEqual(["Downloading voice … 10 %"]);
  });

  it("rejects with the worker's error message", async () => {
    const worker = new FakeWorker();
    const rpc = new WorkerRpc<Req, string>(() => worker);
    const call = rpc.call({ text: "a" }, new AbortController().signal);
    worker.reply({ id: worker.sent[0]!.id, type: "error", message: "no network" });
    await expect(call).rejects.toThrow("no network");
  });

  it("stops waiting when the caller aborts", async () => {
    const worker = new FakeWorker();
    const rpc = new WorkerRpc<Req, string>(() => worker);
    const abort = new AbortController();
    const call = rpc.call({ text: "a" }, abort.signal);
    abort.abort();
    await expect(call).rejects.toMatchObject({ name: "AbortError" });
  });
});
