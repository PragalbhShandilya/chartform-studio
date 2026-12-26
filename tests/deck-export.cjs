// Inspect the files written by the exporter, including slide artwork, compatibility images and page dimensions.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {createContext, runInContext} = require('node:vm');

const root = join(__dirname, '..');
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4r8TwHwAFZgIhV6ypwQAAAABJRU5ErkJggg==';
const fallbackImages = [];
const loaded = [];
const context = createContext({ArrayBuffer, Blob, Uint8Array, TextEncoder, TextDecoder, atob, btoa, console, setTimeout, clearTimeout});
context.window = context;
context.navigator = {userAgent: ''};
context.Image = class {
 set src(value) {
  fallbackImages.push(Buffer.from(value.split(',')[1], 'base64').toString());
  this.width = 1;
  this.height = 1;
  queueMicrotask(() => this.onload());
 }
};
context.document = {
 currentScript: {dataset: {pptxSrc: 'vendor/pptxgen.bundle.js', pdfSrc: 'vendor/jspdf.umd.min.js'}},
 createElement(tag) {
  if (tag.toLowerCase() === 'canvas') return {getContext: () => ({drawImage() {}}), toDataURL: () => 'data:image/png;base64,' + png};
  return {remove() {}};
 },
 head: {
  append(script) {
   loaded.push(script.src);
   queueMicrotask(() => {
    runInContext(readFileSync(join(root, script.src), 'utf8'), context, {filename: script.src});
    script.onload();
   });
  },
 },
};
runInContext(readFileSync(join(root, 'deck-export.js'), 'utf8'), context, {filename: 'deck-export.js'});

// Use several slides so sequence and media references can be checked separately.
const slides = [
 {name: 'Revenue & costs', width: 820, height: 480, background: '#000000', svg: '<svg width="820" height="480" viewBox="0 0 820 480"><text>Revenue €</text></svg>'},
 {name: 'Notes', hidden: true, width: 820, height: 1120, background: '#012345', svg: '<svg width="820" height="1120" viewBox="0 0 820 1120"><text>Notes</text></svg>'},
];

async function check() {
 const exporter = context.ChartformDeckExport;
 assert.deepEqual(loaded, []);

 const pptx = await exporter.powerPoint(slides, 'Quarterly review');
 assert.deepEqual(loaded, ['vendor/pptxgen.bundle.js']);
 assert.equal(pptx.type, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
 const archive = await context.JSZip.loadAsync(await pptx.arrayBuffer());
 const xml = path => archive.file(path).async('string');
 const presentation = await xml('ppt/presentation.xml');
 assert.equal(presentation.match(/<p:sldId\s/g).length, 2);
 const [, deckWidth, deckHeight] = presentation.match(/<p:sldSz cx="(\d+)" cy="(\d+)"/).map(Number);
 assert.equal(deckWidth / deckHeight, 16 / 9);
 assert.match(await xml('docProps/core.xml'), /Quarterly review/);
 assert.equal(fallbackImages.length, 2);
 for (const [index, slide] of slides.entries()) {
  const number = index + 1;
  const slideXml = await xml(`ppt/slides/slide${number}.xml`);
  assert.equal(/<p:sld [^>]*show="0"/.test(slideXml), !!slide.hidden);
  const imageXml = slideXml.match(/<p:pic>.*?<\/p:pic>/s)[0];
  const [, x, y, width, height] = imageXml.match(/<a:off x="(\d+)" y="(\d+)"\/>\s*<a:ext cx="(\d+)" cy="(\d+)"\/>/).map(Number);
  assert.ok(Math.abs(width / height - slide.width / slide.height) < 1e-6);
  assert.ok(x + width <= deckWidth && y + height <= deckHeight);
  assert.match(slideXml, /<asvg:svgBlip/);
  assert.match(slideXml, new RegExp(`<p:bg>.*?<a:srgbClr val="${slide.background.slice(1)}"`, 's'));
  assert.match(slideXml, new RegExp(slide.name.replace('&', '&amp;')));
  assert.equal(await archive.file(`ppt/media/image-${number}-1.png`).async('base64'), png);
  const svg = await xml(`ppt/media/image-${number}-2.svg`);
  assert.ok(svg.includes(`width="${slide.width * 3}" height="${slide.height * 3}"`));
  assert.equal(svg, fallbackImages[index]);
 }

 const nativeProject = {
   type: 'bar',
   motion: 'fade',
   motionDuration: 0.6,
   headers: ['Quarter', 'Sales'],
   rows: [['Q1', 18], ['Q2', 32]],
   background: '#111111',
   infographic: {
     blocks: [
       {
         groupId: 'outer',
         subgroups: ['inner'],
         id: 'a',
         kind: 'chart',
         chartType: 'bar',
         series: 1,
         x: 30,
         y: 80,
         width: 300,
         height: 230
       },
       {
         groupId: 'outer',
         subgroups: ['inner'],
         id: 'b',
         kind: 'text',
         body: 'Quarterly results',
         x: 30,
         y: 20,
         width: 300,
         height: 40,
         fontSize: 20
       }
     ]
   },
   overlays: [
     {
       type: 'roundRect',
       id: 'overlay-1',
       color: '#00FF00',
       width: 10,
       height: 5,
       x: 50,
       y: 78
     }
   ]
 };

 const nativeBlob = await exporter.powerPoint([{ ...slides[0], project: nativeProject }], 'Review');
 const nativeZip = await context.JSZip.loadAsync(await nativeBlob.arrayBuffer());

 const nativeSlideXml = await nativeZip.file('ppt/slides/slide1.xml').async('string');
 assert(nativeSlideXml.includes('<c:chart'));
 assert(nativeSlideXml.includes('Quarterly results'));
 assert(nativeSlideXml.includes('roundRect'));
 assert(nativeSlideXml.includes('<p:timing>'));

 const nativeGroupMatches = nativeSlideXml.match(/<p:grpSp>/g);
 assert(nativeGroupMatches && nativeGroupMatches.length === 2);
 assert(!nativeSlideXml.includes('<p:pic>'));

 const nativeExcelFileEntry = Object.keys(nativeZip.files).find(key => key.endsWith('.xlsx'));
 const nativeExcelBuffer = await nativeZip.file(nativeExcelFileEntry).async('uint8array');
 const nativeExcelZip = await context.JSZip.loadAsync(nativeExcelBuffer);

 const nativeSheetXml = await nativeExcelZip.file('xl/worksheets/sheet1.xml').async('string');
 assert(nativeSheetXml.includes('<v>32</v>'));

 for (const type of ['scatter', 'bubble']) {
   const project = { ...nativeProject, type, infographic: null, overlays: [], headers: ['X', 'Y', 'Size'], rows: [['10', 12, 4], ['90', 40, 11]] };
   if (type === 'scatter') {
     project.headers = project.headers.slice(0, 2);
     project.rows = project.rows.map(r => r.slice(0, 2));
   }

   const blob = await exporter.powerPoint([{ ...slides[0], project }], type);
   const zip = await context.JSZip.loadAsync(await blob.arrayBuffer());
   const name = Object.keys(zip.files).find(n => n.endsWith('.xlsx'));
   const content = await context.JSZip.loadAsync(await zip.file(name).async('uint8array'));
   const sheetXml = await content.file('xl/worksheets/sheet1.xml').async('string');

   if (type === 'scatter') {
     assert(sheetXml.includes('<v>90</v>'));
   } else {
     assert(sheetXml.includes('<v>11</v>'));
   }
 }

 const rendered = [];
 const pdf = await exporter.pdf(slides, 'Quarterly review', (markup, scale) => {
  rendered.push({markup, scale});
  return new Blob([Buffer.from(png, 'base64')], {type: 'image/png'});
 });
 assert.deepEqual(loaded, ['vendor/pptxgen.bundle.js', 'vendor/jspdf.umd.min.js']);
 assert.equal(pdf.type, 'application/pdf');
 assert.deepEqual(rendered, slides.map(slide => ({markup: slide.svg, scale: 3})));
 const pdfText = await pdf.text();
 assert.match(pdfText, /^%PDF-/);
 assert.match(pdfText, /\/Count 2\b/);
 assert.match(pdfText, /\/Title \(Quarterly review\)/);
 assert.match(pdfText, /\/MediaBox \[0 0 615\. 360\.\]/);
 assert.match(pdfText, /\/MediaBox \[0 0 615\. 840\.\]/);
 console.log('Deck export checks passed for PowerPoint SVG and PNG fallback, PDF, ordering, and aspect ratios.');
}

check().catch(error => {
 console.error(error);
 process.exitCode = 1;
});
