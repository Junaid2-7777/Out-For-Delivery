import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, loadEnv, runnerImport, type Plugin } from 'vite';

type Api = typeof import('./api/ai');

/** Runs api/ai.ts at /api/ai in dev and preview. The key stays in this process. */
function aiProxy(key: string): Plugin {
  const serve = (load: () => Promise<Api>) => async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const chunks: Buffer[] = []; let size = 0;
      for await (const c of req) { size += (c as Buffer).length; if (size > 20_000) { res.statusCode = 413; res.end('{"fallback":true}'); return; } chunks.push(c as Buffer); }
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
      const gone = new AbortController();
      res.on('close', () => gone.abort());
      const post = req.method !== 'GET' && req.method !== 'HEAD';
      const { handle } = await load();
      const out = await handle(new Request(`http://${req.headers.host ?? 'localhost'}/api/ai`, { method: req.method, headers, body: post ? Buffer.concat(chunks) : undefined, signal: gone.signal }), { key, ip: req.socket.remoteAddress ?? 'local' });
      if (res.destroyed) return;
      res.statusCode = out.status; out.headers.forEach((v, k) => res.setHeader(k, v)); res.end(await out.text());
    } catch {
      if (!res.headersSent && !res.destroyed) { res.statusCode = 200; res.setHeader('Content-Type', 'application/json'); res.end('{"fallback":true}'); }
    }
  };
  return {
    name: 'ai-proxy',
    configureServer(server) { server.middlewares.use('/api/ai', serve(() => server.ssrLoadModule('/api/ai.ts') as Promise<Api>)); },
    configurePreviewServer(server) {
      let api: Promise<Api> | null = null;
      server.middlewares.use('/api/ai', serve(() => (api ??= runnerImport<Api>('./api/ai.ts').then((r) => r.module))));
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [aiProxy(loadEnv(mode, process.cwd(), 'ADAPTION_').ADAPTION_API_KEY ?? '')],
  server: { port: 5173, strictPort: true, host: 'localhost' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
}));
