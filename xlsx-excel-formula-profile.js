(function(root){
'use strict';
// One observed desktop Excel envelope. A matching structure does not identify
// its producer or prove that the workbook was recently recalculated.
const node = typeof module !== 'undefined' && !!module.exports && typeof require === 'function';
const sha = async bytes => {
  if (node) return require('node:crypto').createHash('sha256').update(bytes).digest('hex');
  const data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  if (!root.crypto?.subtle) throw Error('local-digest-unavailable');
  return Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('');
};
const check = ok => { if (!ok) throw Error('excel-profile-mismatch'); };
const sheet = 'xl/worksheets/sheet1.xml';
const strings = 'xl/sharedStrings.xml', chain = 'xl/calcChain.xml';
const book = 'xl/workbook.xml', core = 'docProps/core.xml', app = 'docProps/app.xml';
// These four documents are byte-exact after decompression. In particular,
// the sole effective XF and its parent are General. No differential formats,
// external targets, additional sheet relationships or content types.
const fixed = new Map([
  ['[Content_Types].xml','6504cbf95a0f19df96c98f46e032720f9ea839ba91e22ce2a0a6dc94e088f03f'],
  ['_rels/.rels','73e5a29f48d5ab979eeda062493bc7e679265c1344ef936978b8becec5549497'],
  ['xl/_rels/workbook.xml.rels','371ca5b9d79477a00c2a6f29d90f2c1ee9f14f96a2f931ca6a5943cffa08d7a9'],
  ['xl/styles.xml','63fe200c81047ec7cdcce9f37279b1f8b6852a7de730bda0d283747cdc3d6b23']
]);
async function xml(zip,path,limit=16384) {
  const text = new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await zip.part(path,limit));
  const start = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';
  check(text.startsWith(start) && !/<[!?]|[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.test(text.slice(start.length)));
  return text;
}

// Check exactly one occurrence before masking each allowed slot. The value
// may not contain markup. Never resolve, log or export opaque metadata.
function mask(text, pattern, replacement) {
  const matches = text.match(pattern);
  check(matches?.length === 1);
  return text.replace(pattern,replacement);
}
// The observed themeFamily extension has two opaque document IDs. Pin its
// precise namespace and tag shape, then hash every other theme byte.
async function theme(zip) {
  let text = await xml(zip, 'xl/theme/theme1.xml');
  const guid = '\\{[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}\\}';
  const prefix = '<thm15:themeFamily xmlns:thm15="http://schemas.microsoft.com/office/thememl/2012/main" name="Office Theme"';
  text = mask(text, new RegExp(prefix.replaceAll('.', '\\.')+' id="'+guid+'" vid="'+guid+'"/>','g'),prefix+' id="#" vid="#"/>');
  check(await sha(text) === '7af08af7a0e14dbf2730d5e98629b1570144d41d8082ae0ee2b8917eb883df6b');
}
async function identity(text) {
  const name = /<sheet name="([A-Za-z][A-Za-z0-9 _-]{0,30})"/.exec(text)?.[1];
  check(name && name === name.trim() && !/_x[\da-f]{4}_/i.test(name));
  text = mask(text, /<sheet name="[A-Za-z][A-Za-z0-9 _-]{0,30}"/g,'<sheet name="#"');
  // This inert last-save slot is not a relationship. Its enclosing choice,
  // namespace and structure are pinned, even when the slot is empty.
  text = mask(text, /<x15ac:absPath url="(?:[^<"&]|&(?:amp|quot|lt|gt|apos);){0,2048}"/g,'<x15ac:absPath url=""');
  const guid = '\\{[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}\\}';
  for (const key of ['documentId','xr10:uidLastSave','xr2:uid']) {
    const value = (key === 'documentId' ? '8_' : '') + guid;
    text = mask(text, new RegExp(key+'="'+value+'"','g'),key+'="#"');
  }
  for (const key of ['xWindow','yWindow','windowWidth','windowHeight']) {
    const range = key.endsWith('Window') ? '-?[0-9]{1,7}' : '[1-9][0-9]{0,6}';
    text = mask(text,new RegExp(key+'="'+range+'"','g'),key+'="#"');
  }
  check(await sha(text) === 'ae726575a14064a5340cec2edbf90c41c121be23d22a7cedd5ebfb018774ef20');
  return name;
}
function inertText(text,tag) {
  check(!text.includes(']]>'));
  return mask(text,new RegExp('<'+tag+'>(?:[^<&]|&(?:amp|quot|lt|gt|apos);){0,512}</'+tag+'>','g'),'<'+tag+'></'+tag+'>');
}
async function properties(coreXml,appXml,name) {
  let c = inertText(inertText(coreXml,'dc:creator'),'cp:lastModifiedBy');
  for (const tag of ['created','modified']) {
    const open = '<dcterms:'+tag+' xsi:type="dcterms:W3CDTF">';
    c = mask(c,new RegExp(open+'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z<','g'),open+'#<');
  }
  check(await sha(c) === 'fa4c893678bf08bd49c02f5b72c8a76ebec0fde3137ef28e39d89e89f09d0c8a');
  const a = inertText(appXml,'Company');
  // Match only the title slot, even for a sheet named "Worksheets".
  const prefix = '<vt:vector size="1" baseType="lpstr"><vt:lpstr>';
  check(await sha(a.replace(prefix+name+'<',prefix+'#<')) === '5bd13356ddb202a94beb5198940bee16df9193d040db8e78ee55914f3931ce50'
    && a.includes(prefix+name+'<'));
}

async function excelSelection(zip,bytes) {
  const names = [...fixed.keys(),'xl/theme/theme1.xml',book,core,app,sheet,strings,chain];
  const dirs = ['_rels/','xl/','xl/_rels/','xl/worksheets/','xl/theme/','docProps/'];
  check(names.every(p=>zip.entries.has(p)));
  for (const [path,e] of zip.entries) check(names.includes(path) || (dirs.includes(path) && !e.size && !e.comp));
  for (const [path,pin] of fixed) check(await sha(await zip.part(path,16384)) === pin);
  await theme(zip);
  const name = await identity(await xml(zip,book));
  await properties(await xml(zip,core),await xml(zip,app),name);
  return {sheetId:'1',name,relationshipId:'rId1',part:sheet,selectable:true,sourceSHA256:await sha(bytes)};
}

// Bind dimension, sheet view, whole-table selection, positive defaults and
// page margins. The actual sheetData remains untouched for physical validation.
async function excelParts(zip,count) {
  const raw = await xml(zip,sheet,2*1024*1024);
  const start = raw.indexOf('<sheetData>'), end = raw.indexOf('</sheetData>');
  check(start >= 0 && end > start && start === raw.lastIndexOf('<sheetData>') && end === raw.lastIndexOf('</sheetData>'));
  let template = raw.slice(0,start)+'<sheetData/>'+raw.slice(end+'</sheetData>'.length);
  template = mask(template,/xr:uid="\{[\da-fA-F]{8}(?:-[\da-fA-F]{4}){3}-[\da-fA-F]{12}\}"/g,'xr:uid="#"');
  const range = 'A1:D'+(count+1);
  check(template.split('"'+range+'"').length === 3);
  template = template.replaceAll('"'+range+'"','"A1:D#"');
  check(await sha(template) === '3597606906eb01d78c452aa23c393204b66350e3e1778c62a4fb7dfecc08753d');
  await xml(zip,strings,512*1024);
  await xml(zip,chain,65536);
  return {root:await zip.xml(sheet),sst:await zip.xml(strings),chain:await zip.xml(chain)};
}
const api = Object.freeze({excelSelection,excelParts});
if (node) module.exports = api; else root.ChartformExcelFormulaProfile = api;
})(globalThis);
