(() => {
 'use strict';

 const sources = document.currentScript.dataset;
 const pendingLibraries = new Map();
 const powerPointSize = {width: 40 / 3, height: 7.5};

 // Load a format library on demand so opening Studio does not download both exporters.
 function loadLibrary(source, getLibrary) {
  if (getLibrary()) return Promise.resolve(getLibrary());
  if (!pendingLibraries.has(source)) {
   const load = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = source;
    script.onload = () => {
     script.remove();
     const library = getLibrary();
     if (library) resolve(library);
     else reject(new Error('The export library did not initialize.'));
    };
    script.onerror = () => {
     script.remove();
     reject(new Error('Could not load the export library.'));
    };
    document.head.append(script);
   }).catch(error => {
    pendingLibraries.delete(source);
    throw error;
   });
   pendingLibraries.set(source, load);
  }
  return pendingLibraries.get(source);
 }

 // Fit the artwork inside the target page without stretching its proportions.
 // Preserve the aspect ratio by fitting the limiting dimension. The remaining space can be split between opposite margins.
 function fitSlide(slide, page) {
  const scale = Math.min(page.width / slide.width, page.height / slide.height);
  const w = slide.width * scale;
  const h = slide.height * scale;
  return {x: (page.width - w) / 2, y: (page.height - h) / 2, w, h};
 }

 // Assemble a PowerPoint presentation in the current slide order.
 // A slide carries a rendered visual. The source project retains the editable chart data, so keep it alongside the presentation.
 async function powerPoint(slides, title) {
  const PptxGenJS = await loadLibrary(sources.pptxSrc, () => window.PptxGenJS);
  const deck = new PptxGenJS();
  deck.defineLayout({name: 'Chartform widescreen', ...powerPointSize});
  deck.layout = 'Chartform widescreen';
  deck.author = 'Chartform';
  deck.title = title;
  for (const [index, slide] of slides.entries()) {
   // SVG remains sharp in current PowerPoint. PptxGenJS writes a PNG fallback from its intrinsic size.
   const svg = slide.svg.replace(/^<svg\b[^>]*>/, opening => opening
    .replace(/\bwidth="[^"]+"/, `width="${slide.width * 3}"`)
    .replace(/\bheight="[^"]+"/, `height="${slide.height * 3}"`));
   const bytes = new TextEncoder().encode(svg);
   const binary = Array.from(bytes, byte => String.fromCharCode(byte)).join('');
   const page = deck.addSlide();
   // Preserve the appendix in the file while skipping it in slideshow mode.
   if (slide.hidden) page.hidden = true;
   if (/^#[0-9a-f]{6}$/i.test(slide.background)) page.background = {color: slide.background.slice(1)};
   page.addImage({
    data: 'data:image/svg+xml;base64,' + btoa(binary),
    altText: slide.name,
    objectName: 'Chart artwork ' + (index + 1),
    ...fitSlide(slide, powerPointSize),
   });
  }
  const file = await deck.write({outputType: 'blob', compression: true});
  return new Blob([file], {type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
 }

 // Paint each slide onto its corresponding PDF page.
 async function pdf(slides, title, renderPng) {
  const JsPDF = await loadLibrary(sources.pdfSrc, () => window.jspdf?.jsPDF);
  const pageSize = slide => [slide.width * 0.75, slide.height * 0.75];
  const orientation = slide => slide.width >= slide.height ? 'landscape' : 'portrait';
  const document = new JsPDF({unit: 'pt', format: pageSize(slides[0]), orientation: orientation(slides[0]), compress: true});
  document.setProperties({title, creator: 'Chartform'});
  for (const [index, slide] of slides.entries()) {
   const format = pageSize(slide);
   if (index) document.addPage(format, orientation(slide));
   const image = await renderPng(slide.svg, 3);
   document.addImage(new Uint8Array(await image.arrayBuffer()), 'PNG', 0, 0, ...format);
  }
  return document.output('blob');
 }

 window.ChartformDeckExport = {powerPoint, pdf};
})();
