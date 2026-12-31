'use strict';
// Test-only dependency discovery. Never installs or downloads anything.
const fs=require('node:fs'),path=require('node:path');
const MAC_PLAYWRIGHT='/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright';
const MAC_CHROME=['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Chromium.app/Contents/MacOS/Chromium'];
const LINUX_CHROME=['/usr/bin/google-chrome-stable','/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser','/opt/google/chrome/chrome'];
const fail=m=>{throw Error('Chartform browser test dependency: '+m)};
function loadPlaywright({env=process.env,platform=process.platform,load=require}={}){
 const explicit=env.PLAYWRIGHT_MODULE;
 const candidates=explicit?[explicit.startsWith('.')?path.resolve(explicit):explicit]:['playwright','playwright-core',...(platform==='darwin'?[MAC_PLAYWRIGHT]:[])];
 for(const candidate of candidates){
  try{const module=load(candidate);if(!module?.chromium||typeof module.chromium.launch!=='function')throw Error('chromium.launch absent');return {chromium:module.chromium,moduleSource:explicit?'explicit PLAYWRIGHT_MODULE':candidate===MAC_PLAYWRIGHT?'existing macOS ChatGPT bundle':candidate}}
  catch(e){if(explicit)fail('PLAYWRIGHT_MODULE does not resolve to a working Playwright module (chromium.launch required). Correct this explicit configuration.')}
 }
 fail('No installed Playwright module found. Supply PLAYWRIGHT_MODULE pointing to an existing installation, or make an installed playwright/playwright-core package resolvable. No download attempted.')
}
function executable(file,access=fs.accessSync,stat=fs.statSync){try{const s=stat(file);if(!s.isFile())return false;access(file,fs.constants.X_OK);return true}catch{return false}}
function findExecutable(value,{env=process.env,platform=process.platform,access=fs.accessSync,stat=fs.statSync}={}){
 if(typeof value!=='string'||!value)return null;
 if(path.isAbsolute(value)||value.includes('/')||value.includes('\\')){const p=path.resolve(value);return executable(p,access,stat)?p:null}
 const delim=platform==='win32'?';':':';
 for(const part of (env.PATH||'').split(delim)){if(!part)continue;const p=path.resolve(part,value);if(executable(p,access,stat))return p}
 return null
}
function chooseChrome(chromium,opts={}){
 const {env=process.env,platform=process.platform}=opts;
 if(env.CHROME_BIN){const explicit=findExecutable(env.CHROME_BIN,opts);if(!explicit)fail('CHROME_BIN must identify an existing executable Chrome/Chromium path or PATH command. Correct this explicit configuration.');return {chromeBin:explicit,browserSource:'explicit CHROME_BIN'}}
 const candidates=platform==='darwin'?MAC_CHROME:platform==='linux'?LINUX_CHROME:[];
 for(const p of [...candidates,'google-chrome-stable','google-chrome','chromium','chromium-browser','chrome']){const found=findExecutable(p,opts);if(found)return {chromeBin:found,browserSource:'installed system Chrome/Chromium'}}
 try{const installed=chromium.executablePath?.();if(installed&&executable(installed,opts.access||fs.accessSync,opts.stat||fs.statSync))return {chromeBin:installed,browserSource:'existing Playwright Chromium executable'}}catch{}
 fail('No executable Chrome/Chromium found. Set CHROME_BIN to an existing executable, or provide an already-installed Playwright Chromium. No download attempted.')
}
function resolveBrowser(opts={}){const p=loadPlaywright(opts),c=chooseChrome(p.chromium,opts);return {...p,...c}}
module.exports={resolveBrowser,loadPlaywright,chooseChrome,findExecutable,executable};
