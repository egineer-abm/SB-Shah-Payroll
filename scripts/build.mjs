import { cp, mkdir, rm } from 'node:fs/promises';

const directories = ['assets', 'css', 'js'];

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await cp('index.html', 'dist/index.html');

for (const directory of directories) {
  await cp(directory, `dist/${directory}`, { recursive: true });
}
