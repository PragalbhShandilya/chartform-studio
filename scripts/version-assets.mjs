// Use the Python implementation for changes so the Node and Python commands produce identical browser assets.
// Backwards-compatible entry point; Python owns asset versioning.
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
// Forward flags such as --check and let the caller see Python diagnostics.
const result=spawnSync('python3',[fileURLToPath(new URL('./version_assets.py',import.meta.url)),...process.argv.slice(2)],{stdio:'inherit'});
if(result.error)console.error(result.error.message);
process.exitCode=result.status??1;
