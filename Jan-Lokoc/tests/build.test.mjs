import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {render} from '../build.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const c=JSON.parse(read('site.json'));
const preview={...c,email:'',formCode:'',phone:'',portrait:'',mode:'preview'};
const fixture={...preview,mode:'live',baseUrl:'https://example.org/cnc/',email:'test@example.org',
  formCode:'TEST_only',phone:'+420 000 000 000',
  business:{name:'Test',address:'TEST',registration:'TEST',registryNote:'TEST'},
  privacy:{updated:'TEST',retention:'TEST',providers:'TEST',basis:'TEST'}};

test('Výstupy odpovídají šablonám',()=>{
  for(const [name,value] of Object.entries(render())) {
    assert.equal(read('docs/'+name).replaceAll('\r\n','\n').trim(), value.replaceAll('\r\n','\n').trim());
  }
});
test('Každý lokální odkaz, fragment a obrázek má cíl',()=>{
  const files=render();
  for(const file of ['index.html','soukromi.html']){
    const html=files[file];
    assert.equal((html.match(/<h1\b/g)||[]).length,1);
    const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(ids.length,new Set(ids).size);
    assert.ok(!html.includes('{{'));
    for(const [,value] of html.matchAll(/\b(?:src|href|srcset)="([^"]+)"/g)){
      if(/^(https:|mailto:|tel:)/.test(value)) continue;
      assert.ok(!value.startsWith('/'),value);
      const [path,id]=value.split('#');
      if(path)assert.ok(existsSync(new URL('../docs/'+path,import.meta.url)),path);
      if(id)assert.ok(files[path||file].includes('id="'+id+'"'),value);
    }
    const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1]);
    assert.equal(graph.inLanguage,'cs');
  }
});
test('Náhled nemůže odesílat, i pokud je kód již vyplněn',()=>{
  const index=render({...preview,formCode:'TEST_only'})['index.html'];
  assert.match(index,/connect-src 'none'/);
  assert.match(index,/data-code=""/);
  assert.match(index,/noindex,nofollow/);
  assert.ok(!index.includes('TEST_only'));
  assert.throws(()=>render({...preview,mode:'live'}));
  assert.throws(()=>render({...fixture,privacy:{}}));
  assert.throws(()=>render({...fixture,baseUrl:'http://example.org/'}));
  assert.throws(()=>render({...fixture,formCode:'https://example.org/'}));
});
test('Produkční varianta pod prefixem, bez přenosu dat',()=>{
  const live=render(fixture), index=live['index.html'];
  assert.ok(!Object.values(live).join('').includes('preview.invalid'));
  assert.ok(index.includes('mailto:test@example.org'));
  assert.ok(index.includes('tel:+420000000000'));
  assert.ok(index.includes('https://example.org/cnc/assets/sdileni.jpg'));
  assert.match(index,/connect-src https:\/\/form.taxi/);
  assert.ok(live['robots.txt'].includes('https://example.org/cnc/sitemap.xml'));
  assert.ok(live['sitemap.xml'].includes('https://example.org/cnc/soukromi.html'));
});
