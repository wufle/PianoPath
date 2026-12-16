/// <reference types="vitest/config" />
/// <reference types="node" />
import { defineConfig, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Keeps a copy of everything PianoPath stores (players, stars, settings, My songs)
 * in saves/pianopath.json, so progress survives cleared browser data, a different
 * browser or a restart. One backup per day is kept in saves/backups (last 14).
 */
function saveFile(): Plugin {
  const dir = path.resolve(import.meta.dirname, 'saves');
  const file = path.join(dir, 'pianopath.json');
  const backups = path.join(dir, 'backups');

  const handler: Connect.NextHandleFunction = (req, res, next) => {
    if (req.url !== '/api/save') return next();
    // Lets the app tell this save server apart from any other site's "not found" page.
    res.setHeader('X-PianoPath-Save', '1');
    if (req.method === 'GET') {
      if (!fs.existsSync(file)) {
        res.statusCode = 404;
        return res.end();
      }
      res.setHeader('Content-Type', 'application/json');
      return res.end(fs.readFileSync(file));
    }
    if (req.method === 'PUT' || req.method === 'POST') {
      const chunks: Buffer[] = [];
      let size = 0;
      req.on('data', (c: Buffer) => {
        size += c.length;
        if (size > 50_000_000) req.destroy();
        else chunks.push(c);
      });
      req.on('end', () => {
        try {
          const body = Buffer.concat(chunks).toString('utf8');
          const data = JSON.parse(body) as { savedAt?: unknown; items?: unknown };
          if (typeof data.savedAt !== 'number' || typeof data.items !== 'object' || data.items === null) {
            throw new Error('bad save');
          }
          fs.mkdirSync(backups, { recursive: true });
          const tmp = `${file}.tmp`;
          fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
          fs.renameSync(tmp, file);
          const day = new Date().toISOString().slice(0, 10);
          fs.copyFileSync(file, path.join(backups, `${day}.json`));
          const old = fs
            .readdirSync(backups)
            .filter((f) => f.endsWith('.json'))
            .sort()
            .slice(0, -14);
          for (const f of old) fs.rmSync(path.join(backups, f));
          res.statusCode = 204;
          res.end();
        } catch {
          res.statusCode = 400;
          res.end();
        }
      });
      return;
    }
    next();
  };

  return {
    name: 'pianopath-save-file',
    configureServer: (server) => void server.middlewares.use(handler),
    configurePreviewServer: (server) => void server.middlewares.use(handler),
  };
}

export default defineConfig({
  plugins: [react(), saveFile()],
  base: './',
  server: { watch: { ignored: ['**/saves/**'] } },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
