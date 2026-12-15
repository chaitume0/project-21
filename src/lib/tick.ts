/** Lets the server send what it has queued so far (the progress lines) before the next chunk of heavy work. */
export const tick = () => new Promise<void>((r) => setImmediate(r));
