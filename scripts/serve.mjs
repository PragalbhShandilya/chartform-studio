import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Keep the Node entry point compatible with scripts that start the Python preview.
const preview = fileURLToPath(new URL('./serve.py', import.meta.url));
const result = spawnSync('python3', [preview], { stdio: 'inherit' });
if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
