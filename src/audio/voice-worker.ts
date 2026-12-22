import { jobs } from './throat';

/** Works out every voice away from the game's own thread and hands each one over as it is done. */
const post = (globalThis as unknown as { postMessage(m: unknown, move: Transferable[]): void }).postMessage.bind(globalThis);
for (const j of jobs((key, d) => post({ key, d }, [d.buffer]))) j();
