import { generate } from './guides.mjs';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { collect, markup, rss } from './digest.mjs';

const read = path => readFileSync(path,'utf8');
async function source(host) {
  const response = await fetch('https://' + host + '.concitech.org/webmcp-content.json',
    {redirect:'error',signal:AbortSignal.timeout(30000)});
  if (!response.ok) throw Error(host + ' HTTP ' + response.status);
  return response.json();
}
const notes = readdirSync('notes').filter(name=>name.endsWith('.html')).map(name=>{
  const html = read('notes/' + name);
  const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  return {kind:'note', title:data.headline, description:data.description, date:data.dateModified, url:data.mainEntityOfPage};
});
const [ai,blog] = await Promise.all(['ai','blog'].map(source));
const previous = existsSync('library.json') ? read('library.json') : '[]';
const items = collect(ai,blog,notes,JSON.parse(previous));
const json = '[\n' + items.map(x=>'  ' + JSON.stringify(x)).join(',\n') + '\n]\n';
const home = read('index.html');
const slot = /<!-- digest:start -->[\s\S]*?<!-- digest:end -->/;
if (!slot.test(home)) throw Error('Missing digest slot');
const next = home.replace(slot, ()=>'<!-- digest:start -->\n' + markup(items) + '\n<!-- digest:end -->');
if (next !== home || previous !== json) {
  const date = new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
  const map = read('sitemap.xml').replace(/(<loc>https:\/\/concitech.org\/<\/loc><lastmod>)[\d-]+/, (_,prefix)=>prefix+date);
  writeFileSync('sitemap.xml',map);
}
writeFileSync('library.json',json);
writeFileSync('index.html',next);
writeFileSync('feed.xml',rss(items));
console.log('Indexed', items.length, 'entries');
generate(items);
