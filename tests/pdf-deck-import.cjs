const assert=require('node:assert/strict');
const {deflateSync}=require('node:zlib');
const {inspect}=require('../pdf-deck-import.js');
const {jsPDF}=require('../vendor/jspdf.umd.min.js');
function pdf(streams,{compressed=false,extraCatalog='',extraPage='',resource='/Font << /F1 3 0 R >>'}={}){
 const objects=[`<< /Type /Catalog /Pages 2 0 R ${extraCatalog} >>`,`<< /Type /Pages /Count ${streams.length} /Kids [${streams.map((_,i)=>(4+i*2)+' 0 R').join(' ')}] /MediaBox [0 0 720 405] /Resources << ${resource} >> >>`,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
 for(const [i,s] of streams.entries()){const raw=compressed?deflateSync(Buffer.from(s)):Buffer.from(s);objects.push(`<< /Type /Page /Parent 2 0 R /Contents ${5+i*2} 0 R ${extraPage} >>`,Buffer.concat([Buffer.from(`<< /Length ${raw.length}${compressed?' /Filter /FlateDecode':''} >>\nstream\n`),raw,Buffer.from('\nendstream')]));}
 let buffers=[Buffer.from('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n','latin1')],size=buffers[0].length,offsets=[];
 objects.forEach((o,i)=>{offsets.push(size);const b=Buffer.concat([Buffer.from(`${i+1} 0 obj\n`),Buffer.from(o),Buffer.from('\nendobj\n')]);buffers.push(b);size+=b.length});
 buffers.push(Buffer.from(`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${size}\n%%EOF\n`));return Buffer.concat(buffers);
}
const a='q 0.2 0.4 0.6 rg 30 100 150 50 re f Q BT /F1 24 Tf 40 350 Td (Year 1 - Revenue) Tj ET 0 G 2 w 30 80 m 200 80 l S';
const b='BT /F1 18 Tf 50 300 Td (Profit = 42) Tj ET 1 0 0 rg 300 80 40 60 re f';
(async()=>{for(const compressed of [false,true]){const result=await inspect(pdf([a,b],{compressed}),{canvasHeight:461.25,format:'widescreen'});assert.equal(result.pages.length,2);assert.equal(result.letterboxed,false);assert.deepEqual(result.pages.map(p=>p.objects),[3,2]);const [shape,title,line]=result.pages[0].project.infographic.blocks;assert.equal(shape.fill,'#336699');assert.equal(title.body,'Year 1 - Revenue');assert.equal(title.kind,'text');assert.equal(line.lineDirection,'horizontal');assert.equal(result.pages[1].project.infographic.blocks[0].body,'Profit = 42');assert.deepEqual(result.pages[1].project.rows,[]);assert.equal(result.pages[0].project.infographic.format,'widescreen');}
 const fitted=await inspect(pdf([a,b]));assert.equal(fitted.letterboxed,true);assert.equal(fitted.pages[0].project.infographic.format,'landscape');
 const js=new jsPDF({orientation:'landscape',unit:'pt',format:[720,405]});js.setFont('helvetica');js.setFontSize(20);js.text('Editable PDF test',45,60);js.setFillColor(25,90,120);js.rect(50,90,100,70,'F');js.addPage([720,405],'landscape');js.text('Second page',50,60);const native=await inspect(js.output('arraybuffer'));assert.equal(native.pages.length,2);assert.equal(native.pages[0].project.infographic.blocks[0].body,'Editable PDF test');
 for(const [source,pattern] of [['q 0 0 20 20 re W n Q',/Unsupported PDF drawing operator: W/],['BT /F1 18 Tf 40 300 Td ({{title}}) Tj ET',/templated/],['1 0 0 1 -10 0 cm 0 0 50 50 re f',/extends beyond/],['q',/Incomplete/],['BT /F1 18 Tf 40 300 Td <FEFF0000> Tj ET',/non-ASCII/]])await assert.rejects(inspect(pdf([source])),pattern);
 await assert.rejects(inspect(pdf([a,b],{extraCatalog:'/OpenAction 3 0 R'})),/active content/);await assert.rejects(inspect(pdf([a],{extraPage:'/Rotate 90'})),/Rotated/);await assert.rejects(inspect(pdf([a],{resource:'/XObject << /Im1 3 0 R >>'})),/Unsupported PDF resource/);
 const malformed=pdf([a]).toString('latin1').replace(/startxref\s+\d+/, 'startxref\n9');await assert.rejects(inspect(Buffer.from(malformed,'latin1')),/xref/);
 console.log('PDF deck import: compressed/uncompressed multipage editable charts-as-artwork, standard-font PDF, explicit limitations and malformed input checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
