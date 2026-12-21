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
