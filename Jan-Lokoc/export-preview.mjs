// Standalone private review copy. Never exports the submit endpoint, regardless of site.json mode.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { render } from './build.mjs';

const read = p => readFileSync(new URL(p,import.meta.url));
const c = JSON.parse(read('site.json'));
const pages = render({...c,mode:'preview',formCode:''});
const asset = path => read('docs/'+path).toString().replaceAll('\r\n','\n');
const types = {webp:'image/webp',jpg:'image/jpeg',jpeg:'image/jpeg',svg:'image/svg+xml',png:'image/png',woff2:'font/woff2'};
const uri = path => 'data:'+types[path.split('.').at(-1)]+';base64,'+read('docs/'+path).toString('base64');
const css = asset('assets/site.css').replace('url(roboto-flex-latin.woff2)','url('+uri('assets/roboto-flex-latin.woff2')+')')+
  '\n#zasady{scroll-margin:10px}.legal pre{white-space:pre-wrap;font-size:13px}.legal details{margin-top:16px}';
const js = asset('assets/site.js')+`
function openPolicy() {
  const panel = document.querySelector('#pravo');
  if (['#zasady','#provozovatel','#licence'].includes(location.hash)) {
    panel.hidden = false;
    if (location.hash === '#licence') document.querySelector('#licence').open = true;
    document.querySelector(location.hash).scrollIntoView();
    document.querySelector(location.hash).focus({preventScroll:true});
  }
}
window.addEventListener('hashchange',openPolicy);
openPolicy();`;
const hash = s => "'sha256-"+createHash('sha256').update(s).digest('base64')+"'";
const policy = pages['soukromi.html'].match(/<article[\s\S]*?<\/article>/)[0]
  .replace('<article class="legal section wrap">','<article class="legal section wrap" id="pravo" hidden>')
  .replace('index.html#kontakt','#kontakt')
  .replace('<h1>','<h2 tabindex="-1" id="zasady">').replace('</h1>','</h2>')
  .replace('id="provozovatel"','id="provozovatel" tabindex="-1"')
  .replace('href="assets/OFL.txt"','href="#licence"')
  .replace('</article>',()=>'<details id="licence" tabindex="-1"><summary>Licence písma</summary><pre>'+asset('assets/OFL.txt').replaceAll('&','&amp;').replaceAll('<','&lt;')+'</pre></details></article>');
const html = pages['index.html']
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]+>/,
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${hash(js)}; style-src ${hash(css)}; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'">`)
  .replace(/<link rel="stylesheet".+?>/,()=>'<style>'+css+'</style>')
  .replace('<script defer src="assets/site.js"></script>','')
  .replace('</main>',()=>policy+'\n  </main>')
  .replace('</body>',()=>'<script>'+js+'</script></body>')
  .replaceAll('soukromi.html#provozovatel','#provozovatel')
  .replaceAll('soukromi.html','#zasady')
  .replace(' target="_blank" rel="noopener"','')
  .replace('<span class="sr"> (v novém okně)</span>','')
  .replace(/(src|srcset|href|content)="(assets\/[\w.-]+)"/g,(_,attr,path)=>attr+'="'+uri(path)+'"');
writeFileSync(new URL('Jan-Lokoc-nahled.html', import.meta.url),html);
