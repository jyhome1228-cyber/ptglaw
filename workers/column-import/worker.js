// Cloudflare Worker: metadata-only import from approved TFMedia article URLs.
const origins=new Set(['https://ptglaw.co.kr','https://www.ptglaw.co.kr','https://jyhome1228-cyber.github.io']);
const clean=s=>String(s||'').replace(/\s+/g,' ').trim().slice(0,1000);
export default {async fetch(request){
 const origin=request.headers.get('Origin')||'';
 const headers={'Content-Type':'application/json; charset=utf-8','Vary':'Origin','Cache-Control':'no-store'};
 if(origins.has(origin))headers['Access-Control-Allow-Origin']=origin;
 const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(!origins.has(origin))return json({error:'Origin not allowed'},403);
 if(request.method!=='GET')return json({error:'Method not allowed'},405);
 let url;try{url=new URL(new URL(request.url).searchParams.get('url'));}catch{return json({error:'기사 주소를 확인해주세요.'},400);}
 if(url.protocol!=='https:'||!['www.tfmedia.co.kr','tfmedia.co.kr'].includes(url.hostname)||url.port||url.username||url.password||url.pathname!=='/news/article.html'||!/^\d{1,12}$/.test(url.searchParams.get('no')||''))return json({error:'조세금융신문 기사 주소만 지원합니다.'},400);
 const canonical='https://www.tfmedia.co.kr/news/article.html?no='+url.searchParams.get('no');
 try{
 const res=await fetch(canonical,{redirect:'manual',signal:AbortSignal.timeout(12000),headers:{'Accept':'text/html'}});
 if(!res.ok||!res.headers.get('Content-Type')?.includes('text/html'))return json({error:'언론사 응답을 확인할 수 없습니다.'},502);
 const meta={},ld=[];let title='',script='';
 const rewritten=new HTMLRewriter().on('meta',{element(e){const key=e.getAttribute('property')||e.getAttribute('name')||e.getAttribute('itemprop');const value=e.getAttribute('content');if(key&&value)meta[key.toLowerCase()]=clean(value);}}).on('title',{text(t){title+=t.text;}}).on('script[type="application/ld+json"]',{element(){script='';},text(t){script+=t.text;if(t.lastInTextNode){try{ld.push(JSON.parse(script));}catch{}}}}).transform(res);
 const reader=rewritten.body.getReader();let bytes=0;while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>2500000){await reader.cancel();return json({error:'기사 응답이 너무 큽니다.'},502);}}
 const nodes=ld.flatMap(x=>Array.isArray(x)?x:x['@graph']||[x]);const article=nodes.find(x=>[x['@type']].flat().some(t=>['NewsArticle','Article','BlogPosting'].includes(t)))||{};
 const author=[article.author].flat().filter(Boolean).map(x=>typeof x==='string'?x:x.name).join(', ');
 const date=clean(article.datePublished||meta['article:published_time']||meta.date||'').match(/^\d{4}-\d{2}-\d{2}/)?.[0]||'';
 let image='';try{const u=new URL(meta['og:image']||'',canonical);if(meta['og:image']&&u.protocol==='https:')image=u.href;}catch{}
 const headline=clean(article.headline||meta['og:title']||title);if(!headline)return json({error:'제목을 추출하지 못했습니다.'},502);
 return json({title:headline,date,author:clean(author||meta.author),image,source:'조세금융신문',url:canonical});
 }catch{return json({error:'기사 불러오기에 실패했습니다. 원문 주소를 확인하거나 직접 입력해주세요.'},502);}
}};
