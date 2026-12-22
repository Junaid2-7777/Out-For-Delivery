/**
 * Server-side only. A plain HTTP/1.1 POST over a kept-alive connection.
 *
 * Node's built-in fetch speaks HTTP/2 to this provider, and an idle session
 * that times out raises an error nobody can catch, which kills the process.
 * Keeping one warm socket is also a little faster than reconnecting.
 */
import { Agent, request } from 'node:https';

const agent = new Agent({ keepAlive: true, maxSockets: 12, keepAliveMsecs: 20_000 });

export type Post = (url: string, init: { headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<Response>;

const overHttps: Post = (url, { headers, body, signal }) => new Promise((resolve, reject) => {
  const req = request(url, { method: 'POST', agent, signal, headers: { ...headers, 'Content-Length': Buffer.byteLength(body) } }, (res) => {
    const parts: Buffer[] = [];
    res.on('data', (b: Buffer) => parts.push(b));
    res.on('error', reject);
    res.on('end', () => {
      const retry = res.headers['retry-after'];
      resolve(new Response(Buffer.concat(parts), { status: res.statusCode ?? 502, headers: retry ? { 'retry-after': retry } : {} }));
    });
  });
  req.on('error', reject);
  req.end(body);
});

let post: Post = overHttps;
export const send: Post = (url, init) => post(url, init);
/** Tests swap the network out. */
export function setTransport(p: Post | null): void { post = p ?? overHttps; }
