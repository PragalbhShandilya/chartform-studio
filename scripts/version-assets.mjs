import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../',import.meta.url),htmlUrl=new URL('index.html',root);
const original=await readFile(htmlUrl,'utf8');let html=original;
for(const name of ['styles.css','app.js','category-layout.js','statistics.js','motion-build.js']){
 const digest=createHash('sha256').update(await readFile(new URL(name,root))).digest('hex').slice(0,12);
 const escaped=name.replaceAll('.','\\.');
 const pattern=new RegExp('\\./'+escaped+'(?:\\?v=[^"\\s]+)?','g');
 html=html.replace(pattern,'./'+name+'?v='+digest);
}
if(process.argv.includes('--check')){
 if(html!==original){console.error('Asset versions are stale. Run node scripts/version-assets.mjs before publishing.');process.exitCode=1;}
 else console.log('Asset versions match their content');
}else if(html!==original){await writeFile(htmlUrl,html);console.log('Updated asset versions');}
