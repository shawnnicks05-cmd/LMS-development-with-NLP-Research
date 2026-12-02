import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const staging = join(root, '.site-export');
const output = join(root, 'out');
try {
  mkdirSync(join(staging, 'app'), { recursive: true });
  for (const file of ['page.js', 'layout.js', 'globals.css']) {
    cpSync(join(root, 'app', file), join(staging, 'app', file));
  }
  mkdirSync(join(staging, 'data'));
  cpSync(join(root, 'data', 'categories.json'), join(staging, 'data', 'categories.json'));
  cpSync(join(root, 'lib'), join(staging, 'lib'), { recursive: true });
  cpSync(join(root, 'package.json'), join(staging, 'package.json'));
  writeFileSync(join(staging, 'next.config.mjs'), 'export default { output: "export" };\n');
  const build = spawnSync(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'build', '--webpack'], { cwd: staging, stdio: 'inherit', env: { ...process.env, NEXT_PUBLIC_STATIC_DEMO: '1' } });
  if (build.status !== 0) throw build.error || new Error('Static build failed.');
  rmSync(output, { recursive: true, force: true });
  cpSync(join(staging, 'out'), output, { recursive: true });
} finally {
  rmSync(staging, { recursive: true, force: true });
}

