// Run with a local Playwright installation. Block all external requests, including in live-mode tests.
const {chromium,firefox,webkit}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const docs=path.resolve(__dirname,'../docs');
const config=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../site.json'),'utf8'));
const prefix='/projekty/cnc/';
let memory;
const errors=[],requests=[];
const mime={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css',svg:'image/svg+xml',woff2:'font/woff2',png:'image/png',jpg:'image/jpeg',webp:'image/webp'};
const server=http.createServer((req,res)=>{
  const key=req.url.slice(prefix.length)||'index.html';
  const file=path.resolve(docs,key);
  if(!req.url.startsWith(prefix)||!file.startsWith(docs+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
    res.writeHead(404);res.end();return;
  }
  res.setHeader('content-type',mime[key.split('.').at(-1)]||'text/plain');
  res.end(memory[key]||fs.readFileSync(file));
});

(async()=>{
  const {render}=await import('../build.mjs');
  memory=render({...config,mode:'preview',email:'',phone:''});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const url=origin+prefix;
  const engine=process.argv[2]||'chrome';
  const b=await (engine==='firefox'?firefox:engine==='webkit'?webkit:chromium).launch({
    ...(['chrome','msedge'].includes(engine)?{channel:engine}:{}),headless:true,timeout:14000});
  console.log('Browser',engine,b.version());
  try {
    const p=await b.newPage({reducedMotion:'reduce'});
    p.setDefaultTimeout(4500);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.url().startsWith(origin) && r.status()>399)errors.push(r.url())});
    p.on('console',m=>{if(m.type()==='error' && !m.text().includes('Failed to load resource'))errors.push(m.text())});
    let mock='off';
    await p.route('**/*',async r=>{
      const req=r.request();
      if(req.url().startsWith(origin+'/'))return r.continue();
      if(mock==='off'||req.url()!=='https://form.taxi/s/TEST_only'){
        errors.push('Unexpected request: '+req.url());return r.abort();
      }
      const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'accept, content-type'};
      if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
      requests.push(req);
      if(mock==='disconnect')return r.abort();
      return r.fulfill({status:mock==='limit'?429:200,headers,contentType:'application/json',
        body:mock==='bad'?'invalid':JSON.stringify({success:mock==='success'})});
    });
    const check=async()=>{
      await p.evaluate(async()=>{
        await document.fonts.ready;
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
        await Promise.all([...document.images].map(im=>{im.loading='eager';return im.decode().catch(()=>{throw Error('Image at '+innerWidth+' '+im.currentSrc)})}));
      });
      const issues=await p.evaluate(()=>[
        document.documentElement.scrollWidth>innerWidth?'overflow':'',
        !document.fonts.check('17px "Roboto Flex"')?'font':'',
        ...[...document.querySelectorAll('a,summary,h1,h2,input,select,button:not([hidden]),textarea')]
          .filter(e=>e.clientWidth>0 && !e.closest('.trap,.skip:not(:focus)') && e.clientWidth+2<e.scrollWidth).map(e=>e.outerHTML.slice(0,55))
      ].filter(Boolean));
      assert.deepEqual(issues,[],'Layout '+p.viewportSize().width+' '+issues.join(','));
    };
    await p.goto(url);
    const widths=[320,360,375,390,412,480,600,700,701,768,820,900,901,1024,1100,1101,1280,1366,1440,1536,1920,2560];
    for(const width of widths){
      await p.setViewportSize({width,height:width<701?844:900});
      await check();
      assert.equal(await p.locator('.menu').isVisible(),width<=900);
      const sections=await p.evaluate(()=>[...document.querySelectorAll('.bar a[href^="#"]')].every(a=>document.querySelector(a.hash)));
      assert.ok(sections);
    }
    console.log('Checked',widths.length,'widths');
    await p.setViewportSize({width:390,height:844});
    await p.click('.menu');
    await p.keyboard.press('Escape');
    assert.ok(await p.locator('.menu:focus').count());
    await p.click('.menu');
    await p.click('nav a[href="#sluzby"]');
    assert.ok(!await p.locator('nav').isVisible());
    assert.ok(p.url().endsWith('#sluzby'));
    await p.click('.brand');
    await p.click('.previous');
    assert.equal(await p.textContent('.meter b'),'03');
    await p.keyboard.press('ArrowRight');
    assert.equal(await p.textContent('.meter b'),'01');
    await p.click('.next');
    assert.equal(await p.textContent('.meter b'),'02');
    for(let i=0;i<6;i++){
      const card=p.locator('.card').nth(i);
      await card.locator('summary').click();
      assert.ok(await card.locator('.detail').isVisible());
      await check();
      await card.locator('.inquiry').click();
      assert.equal(await p.inputValue('select'),await card.locator('.card-title').textContent());
      await card.locator('summary').click();
    }
    await p.click('.training .button');
    assert.equal(await p.inputValue('select'),'Školení a přednášky');
    await p.selectOption('select','');
    await p.click('form button');
    assert.equal(await p.locator('[aria-invalid=true]').count(),4);
    await p.fill('[name=jmeno]','  ');
    await p.fill('[name=telefon]','abc');
    await p.fill('[name=email]','bad@');
    await p.fill('textarea','  ');
    await p.click('form button');
    assert.equal(await p.locator('[aria-invalid=true]').count(),5);
    async function fill() {
      await p.fill('[name=jmeno]','Testovací dotaz');
      await p.fill('[name=email]','test@example.org');
      await p.fill('[name=telefon]','');
      await p.selectOption('select',{index:1});
      await p.fill('textarea','Příliš žluťoučký kůň');
    }
    await fill();
    await p.click('form button');
    await p.waitForSelector('[data-state=preview]');
    assert.equal(requests.length,0);
    await p.click('footer a[href="soukromi.html"]');
    await p.waitForURL('**/soukromi.html');
    await check();
    await p.click('.back');
    await p.waitForURL('**/index.html#kontakt');
    // These artificial values and endpoint responses exist only inside this process.
    mock='rejected';
    memory=render({...config,mode:'live',baseUrl:'https://example.org/projekty/cnc/',email:'test@example.org',phone:'',
      formCode:'TEST_only',business:{name:'Test',address:'TEST',registration:'TEST',registryNote:'TEST'},
      privacy:{basis:'TEST',providers:'TEST',retention:'TEST',updated:'TEST'}});
    await p.goto(url);
    await check();
    assert.equal(await p.getAttribute('.contact-lines a','href'),'mailto:test@example.org');
    await fill();
    await p.evaluate(()=>document.querySelector('[name="_gotcha"]').value='bot');
    await p.click('form button');
    await p.waitForSelector('[data-state=error]');
    assert.equal(requests.length,0);
    await p.evaluate(()=>document.querySelector('[name="_gotcha"]').value='');
    for(const state of ['rejected','bad','limit','disconnect','success']){
      mock=state;
      const count=requests.length;
      await p.click('form button');
      await p.waitForFunction(()=>document.querySelector('form button').disabled===false);
      assert.equal(requests.length,count+1);
      const req=requests.at(-1);
      assert.equal(req.method(),'POST');
      assert.equal(req.headers().accept,'application/json');
      assert.ok(req.postDataBuffer().toString().includes('Příliš žluťoučký kůň'));
      assert.equal(await p.getAttribute('.status','data-state'),state==='success'?'success':'error');
      assert.equal(await p.inputValue('textarea'),state==='success'?'':'Příliš žluťoučký kůň');
    }
    assert.deepEqual(errors,[]);
    console.log('OK: navigation, 6 inquiries, privacy, form validation, honeypot, 5 local response scenarios, zero real external requests.');
  }finally{await b.close()}
})().catch(err=>{console.error(err,errors);process.exitCode=1}).finally(()=>server.close());
