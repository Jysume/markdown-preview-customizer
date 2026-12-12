import { copyFile, mkdir, rm } from 'node:fs/promises';
import { watch } from 'node:fs';
import { join } from 'node:path';

const rootDir = process.cwd();
const distDir = join(rootDir, 'dist');
const isWatch = process.argv.includes('--watch');

async function buildAll(): Promise<boolean> {
  const start = performance.now();
  await mkdir(distDir, { recursive: true });

  const [extResult, webResult] = await Promise.all([
    Bun.build({
      entrypoints: [join(rootDir, 'src/extension/extension.ts')],
      outdir: distDir,
      naming: 'extension.js',
      target: 'node',
      format: 'cjs',
      external: ['vscode'],
      sourcemap: isWatch ? 'linked' : 'none',
      minify: !isWatch,
    }),
    Bun.build({
      entrypoints: [join(rootDir, 'src/webview/index.ts')],
      outdir: distDir,
      naming: 'webview.js',
      target: 'browser',
      format: 'iife',
      sourcemap: isWatch ? 'linked' : 'none',
      minify: !isWatch,
    }),
  ]);

  let ok = true;
  for (const res of [extResult, webResult]) {
    if (!res.success) {
      ok = false;
      for (const log of res.logs) {
        console.error('[build error]', log);
      }
    }
  }

  await copyFile(
    join(rootDir, 'src/webview/styles.css'),
    join(distDir, 'webview.css')
  );

  const elapsed = (performance.now() - start).toFixed(0);
  if (ok) {
    console.log(`[build] Succeeded in ${elapsed}ms -> dist/extension.js, dist/webview.js, dist/webview.css`);
  }
  return ok;
}

await rm(distDir, { recursive: true, force: true });
const initialOk = await buildAll();
if (!initialOk && !isWatch) {
  process.exit(1);
}

if (isWatch) {
  console.log('[build] Watching src/ for changes...');
  let timer: ReturnType<typeof setTimeout> | undefined;
  watch(join(rootDir, 'src'), { recursive: true }, () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void buildAll();
    }, 100);
  });
}
