// Verifies every compiled module and command loads cleanly without connecting to Discord.
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(__dirname, '..', 'dist');
let ok = true;
const files: string[] = [];

function walk(dir: string): void {
  for (const f of fs.readdirSync(dir)) {
    const full = path.join(dir, f);
    if (fs.statSync(full).isDirectory()) walk(full);
    else if (f.endsWith('.js') && f !== 'index.js') files.push(full);
  }
}

walk(root);

for (const file of files) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require(file);
  } catch (error: any) {
    ok = false;
    console.error(`ERROR ${path.relative(root, file)}: ${error?.message ?? error}`);
  }
}

const commandFiles = fs
  .readdirSync(path.join(root, 'commands'))
  .filter((f) => f.endsWith('.js'));

for (const file of commandFiles) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require(path.join(root, 'commands', file));
  const c = mod.default ?? mod;
  if (!c?.name || typeof c.execute !== 'function') {
    ok = false;
    console.error(`ERROR invalid command export: ${file}`);
  }
}

console.log(ok ? `OK: ${files.length} compiled modules, ${commandFiles.length} commands verified.` : 'Check failed.');
process.exit(ok ? 0 : 1);
