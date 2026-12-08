import { generateChart } from './chart-ai.mjs';
import { existsSync } from 'node:fs';
if(existsSync(new URL('../.env.local',import.meta.url)))process.loadEnvFile(new URL('../.env.local',import.meta.url));
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const assets = new Map([
  ['/deck-export.js', ['deck-export.js', 'text/javascript']],
  ['/vendor/pptxgen.bundle.js', ['vendor/pptxgen.bundle.js', 'text/javascript']],
  ['/vendor/jspdf.umd.min.js', ['vendor/jspdf.umd.min.js', 'text/javascript']],
  ['/vendor/LICENSE.pptxgenjs.txt', ['vendor/LICENSE.pptxgenjs.txt', 'text/plain']],
  ['/vendor/LICENSE.jspdf.txt', ['vendor/LICENSE.jspdf.txt', 'text/plain']],

  ['/vendor/xlsx.full.min.js', ['vendor/xlsx.full.min.js', 'text/javascript']],
  ['/vendor/NOTICE.txt', ['vendor/NOTICE.txt', 'text/plain']],
  ['/vendor/LICENSE.sheetjs.txt', ['vendor/LICENSE.sheetjs.txt', 'text/plain']],
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/studio-recovery.js', ['studio-recovery.js', 'text/javascript']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/statistics.js', ['statistics.js', 'text/javascript']],
  ['/motion-build.js', ['motion-build.js', 'text/javascript']],
  ['/category-layout.js', ['category-layout.js', 'text/javascript']],
  ['/datasets-worker.js', ['datasets-worker.js', 'text/javascript']],
  ['/styles.css', ['styles.css', 'text/css']],
]);

const port = Number(process.env.PORT ?? 4173);
const aiRequests=new Map();
const server = createServer(async (request, response) => {
  if(request.url==='/api/status'&&request.method==='GET'){response.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({ready:Boolean(process.env.OPENAI_API_KEY)}));return;}
  if(request.url==='/api/chart'&&request.method==='POST'){
    response.setHeader('Content-Type','application/json');response.setHeader('Cache-Control','no-store');
    const origin=request.headers.origin;
    if(origin&&origin!=='http://'+request.headers.host){response.writeHead(403).end(JSON.stringify({error:'Request origin is not allowed.'}));return;}
    const id=request.socket.remoteAddress,now=Date.now(),recent=(aiRequests.get(id)||[]).filter(time=>now-time<3600000);
    if(recent.length>=20){response.writeHead(429).end(JSON.stringify({error:'Please wait before making more AI requests.'}));return;}
    recent.push(now);aiRequests.set(id,recent);
    const controller=new AbortController();
    response.once('close',()=>{if(!response.writableEnded)controller.abort();});
    const send=(event,data)=>{
      if(!response.destroyed)response.write('event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n');
    };
    let streaming=false;
    try{
      let body='';for await(const chunk of request){body+=chunk;if(body.length>200000){response.writeHead(413).end(JSON.stringify({error:'Request is too large.'}));return;}}
      const payload=JSON.parse(body);
      streaming=payload?.stream===true;
      if(streaming){
        response.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','X-Accel-Buffering':'no'});
        response.flushHeaders();
      }
      const result=await generateChart(payload,{
        key:process.env.OPENAI_API_KEY,
        model:process.env.OPENAI_MODEL||'gpt-5.4-mini',
        signal:controller.signal,
        ...(streaming?{onProgress:progress=>send('progress',progress)}:{})
      });
      if(response.destroyed)return;
      if(streaming){send('done',result);response.end();}
      else response.writeHead(200).end(JSON.stringify(result));
    }catch(error){
      if(response.destroyed)return;
      const detail={error:error.name==='TimeoutError'?'AI timed out. Try again.':error.message};
      if(streaming){send('error',detail);response.end();}
      else response.writeHead(error.status||400).end(JSON.stringify(detail));
    }
    return;
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }

  const path = request.url?.split('?')[0];
  const asset = assets.get(path);
  if (!asset) {
    response.writeHead(404).end('Not found');
    return;
  }

  const [filename, type] = asset;
  try {
    const content = await readFile(new URL('../' + filename, import.meta.url));
    response.writeHead(200, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-store',
    }).end(request.method === 'HEAD' ? undefined : content);
  } catch (error) {
    console.error(error);
    response.writeHead(500).end('Could not read the Chartform asset.');
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log('Chartform Studio is running at http://127.0.0.1:' + server.address().port);
});
