/** Lets the browser paint and answer input. A message rather than a frame or a timer, so loading goes on at full speed in a hidden tab. */
export const breathe = (): Promise<void> => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });

/** Call between small jobs: it gives the page a breath once `slice` milliseconds of work have piled up. */
export function pacer(slice = 9): () => Promise<void> | undefined {
  let t = performance.now();
  return () => (performance.now() - t < slice ? undefined : breathe().then(() => { t = performance.now(); }));
}
