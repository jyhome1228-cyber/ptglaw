(async()=>{
  const root=document.querySelector('.ptg-cases-page');
  if(!root)return;

  const base=location.hostname.endsWith('github.io')?'/ptglaw':'';
  const grid=root.querySelector('[data-cases-grid]');
  const buttons=[...root.querySelectorAll('[data-case-filter]')];
  const esc=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[x]));

  const search=root.querySelector('#ptgCaseSearch');
  const clear=root.querySelector('[data-case-clear]');
  const more=root.querySelector('[data-case-more]');
  const status=root.querySelector('[data-case-status]');
  buttons.forEach(button=>{button.disabled=true;});
  // Fetch both sources concurrently: one failure must not discard the other.
  const withTimeout=(promise,ms)=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('업무사례 로딩 시간 초과')),ms);
    promise.then(value=>{clearTimeout(timer);resolve(value)},err=>{clearTimeout(timer);reject(err)});
  });
  const staticEntries=async()=>{
    const res=await fetch(`${base}/content/cases.json?v=${Date.now()}`,{cache:'no-store'});
    if(!res.ok)throw new Error('업무사례 데이터를 불러오지 못했습니다.');
    const json=await res.json();
    if(!Array.isArray(json))throw new Error('업무사례 데이터 형식 오류');
    return json.filter(item=>item&&item.status!=='draft');
  };
  const cmsEntries=async()=>{
    const module=await import('../assets/js/firebase-content.js');
    const items=await module.publicEntries('cases');
    return Array.isArray(items)?items:[];
  };
  const [localResult,remoteResult]=await Promise.allSettled([withTimeout(staticEntries(),8000),withTimeout(cmsEntries(),8000)]);
  const local=localResult.status==='fulfilled'?localResult.value:[];
  const remote=remoteResult.status==='fulfilled'?remoteResult.value:[];
  const publishedIds=new Set(remote.map(x=>x.id));
  let data=[...remote,...local.filter(x=>!publishedIds.has(x.id))];
  const failed=localResult.status==='rejected'&&remoteResult.status==='rejected';
  if(failed)console.warn('Cases source unavailable',localResult.reason,remoteResult.reason);
  const getHref=item=>{
    if(item.href)return item.href;
    return `${base}/cases/view/?id=${encodeURIComponent(item.id||'')}`;
  };

  // Keep one listing per case. Prefer published CMS entries over legacy snapshots.
  const normalizeTitle=value=>String(value||'').normalize('NFKC').replace(/\s+/g,'').replace(/[“”"'‘’.,·…()]/g,'').toLowerCase();
  const getTime=item=>{
    const stamp=item.publishedAt||item.date||item.createdAt||item.updatedAt;
    if(stamp?.toDate)return stamp.toDate().getTime();
    if(typeof stamp?.seconds==='number')return stamp.seconds*1000;
    if(typeof stamp==='number')return stamp;
    const parsed=Date.parse(String(stamp||'').replace(/\./g,'-'));
    return Number.isFinite(parsed)?parsed:0;
  };
  const legacyNumber=item=>{
    const match=String(item.id||item.href||'').match(/(?:legacy-|case\/?)(\d+)/);
    return match?Number(match[1]):0;
  };
  // Dated publications rank first; undated historical cases follow newest case number.
  data.sort((a,b)=>getTime(b)-getTime(a)||legacyNumber(b)-legacyNumber(a));
  const seen=new Set();
  data=data.filter(item=>{
    const key=normalizeTitle(item.title)||String(item.id||'');
    if(seen.has(key))return false;
    seen.add(key);
    return true;
  });

  const cards=data.map((item,index)=>{
    const categories=Array.isArray(item.categories)&&item.categories.length?item.categories:(item.category?[item.category]:['corporate']);
    const tags=Array.isArray(item.tags)?item.tags:[];
    const article=document.createElement('article');
    article.className='ptg-case-card';
    article.dataset.categories=categories.join(' ');
    article.dataset.search=[item.title,item.summary,item.meta1,item.meta2,item.result,...tags].filter(Boolean).join(' ').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
    const href=getHref(item);
    article.innerHTML=`<div class="ptg-case-card__top"><div class="ptg-case-card__meta-wrap"><div class="ptg-case-card__meta"><span>${esc(item.meta1||({criminal:'형사',tax:'조세·세무',civil:'민사',family:'가사·상속',corporate:'기업',realestate:'부동산·건설',ip:'지식재산'}[categories[0]]||'업무사례'))}</span>${item.meta2?`<i></i><span>${esc(item.meta2)}</span>`:''}</div></div><span class="ptg-case-card__result">${esc(item.result||'')}</span></div><a class="ptg-case-card__title" href="${esc(href)}">${esc(item.title||'')}</a><p class="ptg-case-card__summary">${esc(item.summary||'')}</p><div class="ptg-case-card__tags">${tags.map(v=>`<span>${esc(v)}</span>`).join('')}</div><a class="ptg-case-card__more" href="${esc(href)}">사례 자세히 보기</a>`;
    return article;
  });

  const PAGE_SIZE=8;
  let limit=PAGE_SIZE;
  let selected='all';
  const applyFilter=()=>{
    const words=search.value.normalize('NFKC').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches=cards.filter(card=>(selected==='all'||card.dataset.categories.split(' ').includes(selected))&&words.every(word=>card.dataset.search.includes(word)));
    grid.replaceChildren(...matches.slice(0,limit));
    grid.setAttribute('aria-busy','false');
    clear.hidden=!search.value;
    more.hidden=matches.length<=limit;
    if(failed){status.textContent='업무사례를 불러오지 못했습니다. 잠시 후 새로고침해 주세요.';return;}
    status.textContent=matches.length?`총 ${matches.length}건 · ${Math.min(limit,matches.length)}건 표시`:cards.length?'검색 조건에 맞는 업무사례가 없습니다.':'등록된 업무사례가 없습니다.';
    if(matches.length>limit)more.textContent=`업무사례 더 보기 (${matches.length-Math.min(limit,matches.length)}건)`;
  };
  buttons.forEach(button=>{
    button.disabled=false;
    button.setAttribute('aria-pressed',String(button.classList.contains('is-active')));
    button.addEventListener('click',()=>{
      buttons.forEach(x=>{
        const active=x===button;
        x.classList.toggle('is-active',active);
        x.setAttribute('aria-pressed',String(active));
      });
      selected=button.dataset.caseFilter||'all';limit=PAGE_SIZE;applyFilter();
    });
  });
  search.disabled=false;
  search.addEventListener('input',()=>{limit=PAGE_SIZE;applyFilter()});
  clear.addEventListener('click',()=>{search.value='';limit=PAGE_SIZE;applyFilter();search.focus()});
  more.addEventListener('click',()=>{limit+=PAGE_SIZE;applyFilter()});
  applyFilter();
})();
