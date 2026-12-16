import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const distDir = resolve(rootDir, 'dist');
const swTemplatePath = resolve(rootDir, 'public/sw.js');
const SW_VERSION_MARKER = "'__SKYSHOT_VERSION__'";
const SW_MANIFEST_MARKER = 'const PRECACHE_MANIFEST = [];';

interface PrecacheEntry {
  readonly url: string;
  readonly hash: string;
}

async function listFiles(dir: string, base: string = dir): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFiles(fullPath, base)));
    } else if (entry.isFile()) {
      files.push(relative(base, fullPath).split(sep).join('/'));
    }
  }
  return files;
}

function offlineServiceWorkerPlugin(): Plugin {
  return {
    name: 'skyshot-offline-sw',
    apply: 'build',
    async closeBundle() {
      const template = await readFile(swTemplatePath, 'utf8');
      const files = (await listFiles(distDir)).filter((file) => file !== 'sw.js').sort();
      const manifest: PrecacheEntry[] = [];
      const versionHash = createHash('sha256');
      for (const file of files) {
        const content = await readFile(join(distDir, file));
        const hash = createHash('sha256').update(content).digest('hex').slice(0, 16);
        manifest.push({ url: `./${file}`, hash });
        versionHash.update(file);
        versionHash.update(hash);
      }
      const version = versionHash.digest('hex').slice(0, 12);
      const source = template
        .replace(SW_VERSION_MARKER, JSON.stringify(version))
        .replace(SW_MANIFEST_MARKER, `const PRECACHE_MANIFEST = ${JSON.stringify(manifest)};`);
      await writeFile(join(distDir, 'sw.js'), source, 'utf8');
    },
  };
}

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(rootDir, 'index.html'),
        // Canonical second screen: dist/board/index.html is served at /board/ on any static host.
        board: resolve(rootDir, 'board/index.html'),
      },
    },
  },
  plugins: [offlineServiceWorkerPlugin()],
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
