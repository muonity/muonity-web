// Node 20+. This script only writes local static files. No API calls or deployment.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('.', import.meta.url));
const read = file => readFileSync(resolve(root, file), 'utf8').trim();
const config = JSON.parse(read('site.json'));
const services = JSON.parse(read('src/cs/sluzby.json'));
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const icon = (name, dir = '') => `<svg class="icon ${dir}" aria-hidden="true"><use href="#${name}"/></svg>`;
const ne = icon('ne');
const draft = 'Před zveřejněním doplnit';
const valid = t => typeof t === 'string' && t.trim().length && !/[\r\n]/.test(t);
const template = (file, values) => read('src/cs/' + file + '.html').replace(/{{(\w+)}}/g, (_, key) => {
  if (!Object.hasOwn(values, key)) throw new Error('Neznámá značka ' + key);
  return values[key];
});

function validate(c) {
  if (!['preview','live'].includes(c.mode)) throw Error('Neznámý režim');
  if (c.email && !/^[\w.%+\-]+@[a-z\d.\-]+\.[a-z]{2,}$/i.test(c.email)) throw Error('Neplatný veřejný e-mail');
  if (c.phone && !/^\+?[\d ()-]+$/.test(c.phone)) throw Error('Neplatné číslo');
  if (c.portrait && (!/^[\w-]+\.(webp|jpe?g|png)$/i.test(c.portrait) ||
      !existsSync(resolve(root, 'docs/assets', c.portrait)))) throw Error('Chybí schválený portrét v docs/assets.');
  if (c.mode === 'preview') return;
  for (const key of ['email', 'baseUrl', 'formCode']) if (!valid(c[key])) throw Error('Doplňte ' + key);
  for (const key of ['name','address','registration','registryNote']) if (!valid(c.business[key])) throw Error('Doplňte business.'+key);
  for (const key of ['basis','providers','retention','updated']) if (!valid(c.privacy[key])) throw Error('Doplňte privacy.'+key);
  const u = new URL(c.baseUrl);
  if (u.protocol !== 'https:' || !u.hostname.includes('.') || u.username || u.password ||
      u.search || u.hash || !u.pathname.endsWith('/') || /\.(invalid|test|localhost)$/.test(u.hostname))
    throw Error('Zadejte úplnou veřejnou HTTPS adresu se závěrečným lomítkem.');
  if (!/^[a-z0-9_-]+$/i.test(c.formCode) || /^(FORM_CODE|YOUR_FORM_ID)$/i.test(c.formCode)) throw Error('Ověřte kód Form.taxi');
}

export function render(c = config) {
  validate(c);
  const live = c.mode === 'live';
  const base = live ? new URL(c.baseUrl).href : 'https://preview.invalid/';
  const phone = c.phone.replace(/[^\d+]/g,'');
  const emailLine = c.email ? `<a href="mailto:${escape(c.email)}">${icon('mail')}${escape(c.email)}</a>` :
    '<span class="unlisted">E-mail bude doplněn po schválení.</span>';
  const labels = [...services, {key:'skoleni',title:'Školení a přednášky'}];
  const cards = services.map(s => `          <details class="card">
            <summary><svg class="service-icon" viewBox="0 0 48 48" aria-hidden="true">${s.icon}</svg>
              <span class="plus" aria-hidden="true"></span>
              <span class="card-title">${escape(s.title)}</span>
              <span class="card-intro">${escape(s.intro)}</span>
            </summary>
            <div class="detail">
              <p>${escape(s.detail)}</p>
              <h3>Co si odnesete</h3>
              <p>${escape(s.result)}</p>
              <a href="#kontakt" class="inquiry" data-topic="${s.key}">Probrat toto téma ${ne}</a>
            </div>
          </details>`).join('\n');
  const portrait = c.portrait ? `<img class="portrait" loading="lazy" src="assets/${escape(c.portrait)}" alt="Ing. Jan Lokoč">` :
    '<img src="assets/obezne-kolo-sm.webp" alt="Ilustrace frézovaného oběžného kola" width="860" height="697" loading="lazy"><span class="figure-label">Oběžné kolo &nbsp; / &nbsp; Ilustrace</span>';
  const shared = {emailLine, ne, up:icon('arrow','up'), down:icon('arrow','down'), left:icon('arrow','left'),right:icon('arrow')};
  const main = template('index', {
    ...shared, cards, portrait,
    phoneLine: phone ? `<a href="tel:${phone}">${icon('tel')}${escape(c.phone)}</a>` : '',
    formCode: live ? escape(c.formCode) : '',
    preview: live ? '' : '<p class="notice"><b>Náhled formuláře</b>Můžete zkontrolovat vyplněné údaje. Zpráva se nikam neodešle.</p>',
    options: labels.map(s => `                <option data-key="${s.key}">${escape(s.title)}</option>`).join('\n'),
    dataNote: live ? 'Údaje pro vyřízení dotazu předá služba Form.taxi.' : '',
    submit: live ? 'Odeslat dotaz' : 'Zkontrolovat údaje',
    noScript: c.email ? 'Napište mi přímo na uvedený e-mail.' : 'V tomto náhledu je odesílání vypnuté.'
  });
  const legal = template('soukromi',{
    ...shared, ...Object.fromEntries(Object.entries(c.business).map(([k,v])=>[k,escape(v || draft)])),
    notice: live ? '<p>Aktualizováno '+escape(c.privacy.updated)+'</p>' :
      '<p class="notice"><b>Pracovní návrh k odsouhlasení</b>Odesílání je vypnuté. Při místním otevření souboru zůstanou vyplněné údaje v prohlížeči. Níže je popsán zamýšlený provoz.</p>',
    basis: escape(c.privacy.basis || 'U zájemce jednajícího vlastním jménem připadá v úvahu vyřízení žádosti před uzavřením smlouvy podle čl. 6 odst. 1 písm. b) GDPR. U obecných dotazů nebo kontaktu za firmu je třeba posoudit oprávněný zájem odpovědět na dotaz podle písm. f). Konečné znění čeká na potvrzení správce.'),
    providers: escape(c.privacy.providers || 'Pro hosting se zvažuje GitHub Pages. GitHub při návštěvě zaznamenává IP adresu pro bezpečnostní účely. Před spuštěním je třeba ověřit poskytovatele hostingu a e-mailu, rozsah jejich zpracování i případné předávání údajů mimo Evropský hospodářský prostor a příslušné záruky.'),
    formPrivacy: 'Při odeslání přes <a href="https://form.taxi/en/privacy">Form.taxi</a> zpracovává rakouský poskytovatel wrkt*biz Reinhard Söllradl obsah zprávy, zdrojovou adresu webu, IP adresu, přibližnou polohu odvozenou z IP, údaje o prohlížeči a čas odeslání. Provozovatel uvádí uložení v Německu a předání e-mailu přes Mailjet v EU. Technické údaje pomáhají odhalit spam.',
    retention: escape(c.privacy.retention || 'Navržená doba uložení ve Form.taxi je 30 dní. Před spuštěním je nutné nastavení ověřit a stanovit dobu uchování e-mailů, záloh a provozních záznamů.')
  });
  const person = {'@type':'Person',name:'Ing. Jan Lokoč',jobTitle:'CNC specialista',
    knowsAbout:['Programování CNC','HEIDENHAIN TNC 640','HEIDENHAIN TNC7','Pětiosé obrábění','Měřicí cykly']};
  if (c.email) person.email=c.email;
  if (phone) person.telephone=phone;
  const pages = [
    {file:'index.html',path:'',content:main,title:'CNC programování a poradenství | Ing. Jan Lokoč',
      description:'Nezávislé CNC poradenství pro systémy HEIDENHAIN TNC 640 a TNC7. Ing. Jan Lokoč pomůže s NC programy, pětiosým obráběním, měřením i školením obsluhy.'},
    {file:'soukromi.html',path:'soukromi.html',content:legal,title:'Ochrana osobních údajů a právní informace | Ing. Jan Lokoč',
      description:'Informace o provozovateli webu Ing. Jana Lokoče, zpracování údajů z poptávek a možnostech uplatnění vašich práv.'}
  ];
  const result={};
  for(const p of pages){
    const url = escape(base + p.path);
    const graph = {'@context':'https://schema.org','@type':p.path ? 'WebPage':'ProfilePage',
      inLanguage:'cs',name:p.title,...(live ? {url:base+p.path} : {}),...(p.path ? {about:person} : {mainEntity:person})};
    result[p.file]=template('layout',{...shared,main:p.content,home:p.path ? 'index.html' : '',
      preload:live ? '<link rel="preload" href="assets/roboto-flex-latin.woff2" as="font" type="font/woff2" crossorigin>' : '',
      title:escape(p.title),description:escape(p.description),robots:live ? 'index,follow':'noindex,nofollow',
      canonical:live ? `<link rel="canonical" href="${url}">\n  <meta property="og:url" content="${url}">` : '',
      base:live ? escape(base) : '',connect:live ? 'https://form.taxi' : "'none'",
      graph:JSON.stringify(graph).replaceAll('<','\\u003c')});
  }
  result['robots.txt']=live ? `User-agent: *\nAllow: /\nSitemap: ${base}sitemap.xml` : 'User-agent: *\nDisallow: /';
  result['sitemap.xml']=`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(p=>'  <url><loc>'+escape(base+p.path)+'</loc></url>').join('\n')}
</urlset>`;
  return result;
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  for (const [file, contents] of Object.entries(render())) writeFileSync(resolve(root,'docs',file),contents+'\n');
  writeFileSync(resolve(root,'docs/.nojekyll'),'');
  console.log('docs/ — '+config.mode);
}
