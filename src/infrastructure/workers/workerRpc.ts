/** Replies a worker sends for a call: progress text, then a result or an error. */
export type RpcReply<Res> =
  | { id: number; type: "status"; text: string }
  | { id: number; type: "done"; result: Res }
  | { id: number; type: "error"; message: string };

/** The part of a Web Worker the client needs (lets tests use a fake). */
export interface WorkerLike<Req, Res> {
  postMessage(message: Req & { id: number }): void;
  onmessage: ((e: MessageEvent<RpcReply<Res>>) => void) | null;
}

interface Pending<Res> {
  resolve(result: Res): void;
  reject(error: Error): void;
  onStatus: ((text: string) => void) | undefined;
}

/** Request/response over a Web Worker: one promise per call, matched by id. */
export class WorkerRpc<Req extends object, Res> {
  private worker: WorkerLike<Req, Res> | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, Pending<Res>>();

  constructor(private readonly createWorker: () => WorkerLike<Req, Res>) {}

  call(request: Req, signal: AbortSignal, onStatus?: (text: string) => void): Promise<Res> {
    if (signal.aborted) return Promise.reject(abortError());
    const worker = this.ensureWorker();
    const id = this.nextId++;
    return new Promise<Res>((resolve, reject) => {
      const onAbort = () => {
        this.pending.delete(id);
        reject(abortError());
      };
      signal.addEventListener("abort", onAbort, { once: true });
      const settle = () => signal.removeEventListener("abort", onAbort);
      this.pending.set(id, {
        resolve: (result) => (settle(), resolve(result)),
        reject: (error) => (settle(), reject(error)),
        onStatus,
      });
      worker.postMessage({ ...request, id });
    });
  }

  private ensureWorker(): WorkerLike<Req, Res> {
    if (this.worker) return this.worker;
    const worker = this.createWorker();
    worker.onmessage = (e) => this.handle(e.data);
    this.worker = worker;
    return worker;
  }

  private handle(reply: RpcReply<Res>): void {
    const pending = this.pending.get(reply.id);
    if (!pending) return;
    if (reply.type === "status") {
      pending.onStatus?.(reply.text);
      return;
    }
    this.pending.delete(reply.id);
    if (reply.type === "error") pending.reject(new Error(reply.message));
    else pending.resolve(reply.result);
  }
}

function abortError(): Error {
  return new DOMException("Aborted", "AbortError");
}
