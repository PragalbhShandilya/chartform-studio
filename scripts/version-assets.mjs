import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url),htmlUrl=new URL('index.html',root);
const original=await readFile(htmlUrl,'utf8');let html=original;
const appUrl=new URL('app.js',root),oldApp=await readFile(appUrl,'utf8');
const workerHash=createHash('sha256').update(await readFile(new URL('datasets-worker.js',root))).digest('hex').slice(0,12);
let app=oldApp.replace(/\.\/datasets-worker\.js\?v=[^'"\s]+/g,'./datasets-worker.js?v='+workerHash);
const recovery=await readFile(new URL('studio-recovery.js',root),'utf8');
const fallback="// BEGIN RECOVERY FALLBACK\n{\n"+recovery.replace('const StudioRecovery=','const recoveryAPI=')+"\nif(typeof StudioRecovery==='undefined')globalThis.StudioRecovery=recoveryAPI;else Object.assign(StudioRecovery,recoveryAPI);\n}\n// END RECOVERY FALLBACK";
const infographic=await readFile(new URL('metric-formulas.js',root),'utf8')+'\n'+await readFile(new URL('infographics.js',root),'utf8');
app=app.replace(/\/\/ BEGIN INFOGRAPHIC ENGINE[\s\S]*?\/\/ END INFOGRAPHIC ENGINE/,()=> '// BEGIN INFOGRAPHIC ENGINE\n'+infographic+'\n// END INFOGRAPHIC ENGINE');
app=app.replace(/\/\/ BEGIN RECOVERY FALLBACK[\s\S]*?\/\/ END RECOVERY FALLBACK/,()=>fallback);
if(!process.argv.includes('--check')&&app!==oldApp)await writeFile(appUrl,app);
for(const name of ['studio-recovery.js','deck-export.js','styles.css','app.js','category-layout.js','statistics.js','motion-build.js']){
 const digest=createHash('sha256').update(name==='app.js'?app:await readFile(new URL(name,root))).digest('hex').slice(0,12);
 const escaped=name.replaceAll('.','\\.');
 const pattern=new RegExp('\\./'+escaped+'(?:\\?v=[^"\\s]+)?','g');
 html=html.replace(pattern,'./'+name+'?v='+digest);
}
if(process.argv.includes('--check')){
 if(html!==original||app!==oldApp){console.error('Asset versions are stale. Run node scripts/version-assets.mjs before publishing.');process.exitCode=1;}
 else console.log('Asset versions match their content');
}else if(html!==original){await writeFile(htmlUrl,html);console.log('Updated asset versions');}
