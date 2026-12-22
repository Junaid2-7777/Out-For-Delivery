import { roomSamples } from './kit';
import { jobs } from './throat';

/** Works out the echo and every voice away from the game's own thread and hands each one over as it is done. */
const g = globalThis as unknown as { postMessage(m: unknown, move: Transferable[]): void; onmessage: ((e: MessageEvent<number>) => void) | null };
g.onmessage = (e) => {
  const room = roomSamples(e.data); g.postMessage({ room }, [room[0].buffer, room[1].buffer]);
  for (const j of jobs((key, d) => g.postMessage({ key, d }, [d.buffer]))) j();
};
