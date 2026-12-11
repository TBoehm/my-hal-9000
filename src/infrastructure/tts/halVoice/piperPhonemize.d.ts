declare module "@diffusionstudio/piper-wasm/build/piper_phonemize.js" {
  interface PiperPhonemizeModule {
    callMain(args: string[]): void;
  }
  interface PiperPhonemizeOptions {
    print?: (line: string) => void;
    printErr?: (line: string) => void;
    wasmBinary?: ArrayBuffer;
    getPreloadedPackage?: (name: string, size: number) => ArrayBuffer;
    locateFile?: (path: string) => string;
  }
  const createPiperPhonemize: (options?: PiperPhonemizeOptions) => Promise<PiperPhonemizeModule>;
  export default createPiperPhonemize;
}
