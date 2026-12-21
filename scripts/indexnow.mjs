import fs from 'node:fs';
import assert from 'node:assert/strict';
const origin='https://ptglaw.co.kr/';
const key='fae07fd7094f6f733159f0f75acf5a3e';
const getUrls=xml=>[...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map(m=>m[1].replace(/&amp;/g,'&'));
const urls=getUrls(fs.readFileSync('sitemap.xml','utf8'));
assert.ok(urls.length>0&&urls.length<=10000);assert.equal(new Set(urls).size,urls.length);assert.equal(fs.readFileSync(key+'.txt','utf8').trim(),key);
for(const u of urls){const x=new URL(u);assert.equal(x.origin,new URL(origin).origin);assert.ok(!/^\/(admin|information)(\/|$)/.test(x.pathname));const path=x.pathname.slice(1)+'index.html';const html=fs.readFileSync(path,'utf8');assert.ok(!/<meta[^>]+(?:name=["']robots["'][^>]+content=["'][^"']*noindex|http-equiv=["']refresh)/i.test(html),'Not indexable: '+u);assert.ok(html.includes('href="'+u+'"'),'Canonical missing: '+u);}
if(process.argv.includes('--test')){console.log('Validated '+urls.length+' unique indexable sitemap URLs and key');process.exit(0);}
const req=url=>fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error',cache:'no-store'});
async function ready(){const k=await req(origin+key+'.txt');assert.equal(k.status,200);assert.equal((await k.text()).trim(),key);const s=await req(origin+'sitemap.xml');assert.equal(s.status,200);assert.deepEqual(getUrls(await s.text()).sort(),[...urls].sort());for(const p of ['inheritance/','center/','services/legal/','services/tax/','services/registry/','services/ip/','services/recovery/']){const page=await req(origin+p);assert.equal(page.status,200);assert.ok((await page.text()).includes('"@type":"FAQPage"'),'FAQ not deployed: '+p);}for(const p of ['rss.xml','llms.txt']){const response=await req(origin+p);assert.equal(response.status,200);assert.ok((await response.text()).includes('펜타곤'));}console.log('Verified live sitemap, FAQs, RSS, and llms.txt');}
for(let i=1;;i++){try{await ready();break;}catch(error){if(i===12)throw error;console.log('Waiting for production deployment: '+i+'/12');await new Promise(resolve=>setTimeout(resolve,30000));}}
const r=await fetch('https://api.indexnow.org/indexnow',{method:'POST',headers:{'Content-Type':'application/json; charset=utf-8'},body:JSON.stringify({host:'ptglaw.co.kr',key,keyLocation:origin+key+'.txt',urlList:urls}),signal:AbortSignal.timeout(30000)});console.log('IndexNow HTTP '+r.status+' for '+urls.length+' public URLs');if(![200,202].includes(r.status))throw Error('IndexNow rejected: '+r.status);if(r.status===202)console.log('Key validation pending; not proof of indexing.');
