import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/',
  plugins: [react(), {
    name: 'fitilho-service-worker-version',
    apply: 'build',
    async closeBundle() {
      const cryptoModule = 'node:crypto';
      const fsModule = 'node:fs/promises';
      const { createHash } = await import(cryptoModule);
      const { readFile, writeFile } = await import(fsModule);
      const html = await readFile('dist/index.html');
      const path = 'dist/sw.js';
      const worker = await readFile(path, 'utf8');
      const version = createHash('sha256').update(html).update(worker).digest('hex').slice(0, 16);
      await writeFile(path, worker.replace('__BUILD_VERSION__', version));
    },
  }],
  resolve: {alias:{'@shared':new URL('./src/shared',import.meta.url).pathname,'@engine':new URL('./src/engine',import.meta.url).pathname,'@ui':new URL('./src/ui',import.meta.url).pathname}},
});
