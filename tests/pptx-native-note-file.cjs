'use strict';
const assert=require('node:assert/strict'),{readNoteFile}=require('../pptx-meeting-local.js');
(async()=>{
 const make=(value,name='notes.txt')=>new File([value],name,{type:'text/plain'});
 assert.equal(await readNoteFile(make('\ufeffSlide 1: Set title to "Café".\r\n\r\nSlide 3: Change "2026" from 8 to 7.','report.MD'),12000),'Slide 1: Set title to "Café".\n\nSlide 3: Change "2026" from 8 to 7.');
 assert.equal((await readNoteFile(make('  line\n  '),6000)),'  line\n  ');
 for(const value of ['\r','\u2028','\u2029','\u0000','\t','\ufeff','\u200b','\u3164','\u034f','\ufe0f','\ufffd','\ufdd0','\u{10ffff}'])await assert.rejects(readNoteFile(make('a'+value+'b'),6000),/control|invisible/);
 for(const value of ['', ' \n','x'.repeat(6001),'𝄞'.repeat(3001)])await assert.rejects(readNoteFile(make(value),6000),/excerpt/);
 await assert.rejects(readNoteFile(make(Uint8Array.from([0xef,0xbb,0xbf,0xc3,0x28])),6000),/UTF-8/);
 await assert.rejects(readNoteFile(make('hello','notes.pdf'),12000),/TXT or MD/);
 await assert.rejects(readNoteFile({name:'notes.txt',size:48004,arrayBuffer:()=>{throw Error('must not read')}},12000),/excerpt/);
 await assert.rejects(readNoteFile({name:'notes.txt',size:2,arrayBuffer:async()=>new Uint8Array([65]).buffer},12000),/changed/);
 await assert.rejects(readNoteFile({name:'notes.txt',size:1,arrayBuffer:async()=>{throw Error('/private/filename')}} ,12000),/Could not read this local note file/);
 assert.equal((await readNoteFile(make('x'.repeat(12000)),12000)).length,12000);
 assert.equal((await readNoteFile(make('x'.repeat(24000)),24000)).length,24000);
 for(const value of ['\u2800','\u2800 \n\u2800','\u0301','\u093c \u2800','\u2800\u0301'])await assert.rejects(readNoteFile(make(value),24000),/visible text/);
 for(const value of ['\u2800⠁','नमस्ते','A\u0301','⠁\n\u2800','…'])assert.equal(await readNoteFile(make(value),24000),value);
 // Preserve the established native 6k/12k lexical contract; parser handles unsupported lines.
 assert.equal(await readNoteFile(make('\u2800'),6000),'\u2800');assert.equal(await readNoteFile(make('\u0301'),12000),'\u0301');
 await assert.rejects(readNoteFile(make('x'.repeat(24001)),24000),/24,000/);
 await assert.rejects(readNoteFile({name:'notes.txt',size:96004,arrayBuffer:()=>{throw Error('must not read')}},24000),/24,000/);
 console.log('PASS bounded native note intake strict UTF-8, exact line preservation, BOM, controls, size and extension.');
})().catch(error=>{console.error(error);process.exitCode=1});
