import {auth,db} from '../assets/js/firebase-client.js';
import {getStorage,ref as storageRef,uploadBytes,getDownloadURL} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-storage.js';
import {columnSeeds} from '../assets/js/column-seeds.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js';
import {collection,doc,getDoc,getDocs,setDoc,deleteDoc,serverTimestamp} from 'https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js';
const $=s=>document.querySelector(s), esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f=$('#columnsForm'),notice=$('#columnMessage');let editing=null,items=[],admin=false;
const say=x=>notice.textContent=x;
const authorImages=new Map(columnSeeds.filter(x=>x.author&&x.image).map(x=>[x.author,x.image]));
const authorInput=f.elements.author,imageInput=f.elements.image;
const fileInput=document.createElement('input');fileInput.type='file';fileInput.id='columnImageFile';fileInput.accept='image/jpeg,image/png,image/webp';fileInput.hidden=true;
const media=document.createElement('div');media.className='column-media';media.innerHTML='<div class="column-media-preview"><span>대표 이미지 미리보기</span></div><div class="column-media-controls"><strong>대표 이미지</strong><p>작성자 기본 사진을 사용하거나 파일을 선택하세요.</p><div class="column-media-buttons"><button type="button" data-pick>이미지 선택</button><button type="button" data-default>기본 사진 사용</button><button type="button" data-remove-image>이미지 제거</button></div><small>JPG · PNG · WebP / 최대 5MB · 파일을 여기에 끌어다 놓을 수 있습니다.</small><p class="column-media-status" role="status" aria-live="polite"></p></div>';
const imageLabel=imageInput.closest('label');imageLabel.before(media);media.append(fileInput);
const preview=media.querySelector('.column-media-preview'),mediaStatus=media.querySelector('.column-media-status');
let pendingFile=null,previewUrl='',busy=false,removed=false;
function defaultImage(){return authorImages.get(authorInput.value.trim())||'';}
function releasePreview(){if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl='';}}
function renderPreview(){releasePreview();preview.replaceChildren();const url=pendingFile?(previewUrl=URL.createObjectURL(pendingFile)):imageInput.value.trim();if(!url||(!pendingFile&&!/^https:\/\//i.test(url))){preview.textContent='대표 이미지 없음';return;}const img=document.createElement('img');img.alt='대표 이미지 미리보기';img.onerror=()=>{preview.textContent='이미지를 불러올 수 없습니다.'};img.src=url;preview.append(img);}
function syncImage(){if(busy||pendingFile)return;removed=false;if(!imageInput.value.trim()||Array.from(authorImages.values()).includes(imageInput.value.trim()))imageInput.value=defaultImage();renderPreview();}
authorInput.addEventListener('change',syncImage);
function selectFile(file){if(busy||!file)return;if(!admin){mediaStatus.textContent='관리자 로그인 후 이용해주세요.';return;}if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024||!file.size){mediaStatus.textContent='JPG·PNG·WebP 형식의 5MB 이하 파일만 등록 가능합니다.';return;}pendingFile=file;removed=false;mediaStatus.textContent=file.name+' · 칼럼 저장 시 업로드됩니다.';renderPreview();}
media.querySelector('[data-pick]').onclick=()=>fileInput.click();
fileInput.addEventListener('change',()=>{selectFile(fileInput.files?.[0]);fileInput.value='';});
media.querySelector('[data-default]').onclick=()=>{if(busy)return;pendingFile=null;removed=false;imageInput.value=defaultImage();mediaStatus.textContent=imageInput.value?'작성자 기본 사진을 적용했습니다.':'등록된 기본 사진이 없습니다.';renderPreview();};
media.querySelector('[data-remove-image]').onclick=()=>{if(busy)return;pendingFile=null;removed=true;imageInput.value='';mediaStatus.textContent='이미지 선택을 해제했습니다.';renderPreview();};
imageInput.addEventListener('input',()=>{if(busy)return;pendingFile=null;removed=!imageInput.value.trim();mediaStatus.textContent='';renderPreview();});
media.addEventListener('dragover',e=>{e.preventDefault();if(!busy)media.classList.add('is-dragging')});
media.addEventListener('dragleave',e=>{if(!media.contains(e.relatedTarget))media.classList.remove('is-dragging')});
media.addEventListener('drop',e=>{e.preventDefault();media.classList.remove('is-dragging');selectFile(e.dataTransfer?.files?.[0])});
function setBusy(value){busy=value;f.querySelectorAll('input,textarea,select,button').forEach(el=>el.disabled=value);$('#columnList').querySelectorAll('button').forEach(el=>el.disabled=value);}

const authors=document.createElement('datalist');authors.id='columnAuthorOptions';for(const name of authorImages.keys()){const option=document.createElement('option');option.value=name;authors.appendChild(option);}authorInput.setAttribute('list',authors.id);authorInput.insertAdjacentElement('afterend',authors);

function clear(){f.reset();pendingFile=null;removed=false;mediaStatus.textContent='';renderPreview();f.elements.date.value=new Date().toLocaleDateString('sv-SE');editing=null;$('#columnFormTitle').textContent='전문가 칼럼 등록하기';}
function selected(){return document.querySelector('[data-view="columns"]')?.classList.contains('active')}
function switchView(){const active=selected();$('#columnsSection').hidden=!active;if(active){$('#opsSection').hidden=true;$('#contentListPanel').hidden=true;$('#newsSection').hidden=true;$('#casesSection').hidden=true;if(admin)load();else say('관리자 로그인 후 칼럼을 관리할 수 있습니다.');}}
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>queueMicrotask(switchView)));
onAuthStateChanged(auth,async u=>{admin=false;if(u){try{const a=await getDoc(doc(db,'admins',u.uid));admin=a.exists()&&a.data().role==='admin'}catch(e){say(e.message)}}if(selected())switchView()});
function edit(x){if(busy)return;pendingFile=null;removed=false;mediaStatus.textContent='';editing=x.id;for(const k of ['title','author','date','category','status','source','url','image','summary','body'])if(f.elements[k])f.elements[k].value=x[k]||'';renderPreview();$('#columnFormTitle').textContent='전문가 칼럼 수정하기';window.scrollTo({top:0,behavior:'smooth'})}
async function load(){if(!admin)return;$('#columnList').textContent='불러오는 중...';try{const snap=await getDocs(collection(db,'columns'));items=snap.docs.map(x=>({id:x.id,...x.data()})).sort((a,b)=>(b.date||'').localeCompare(a.date||''));$('#columnList').innerHTML=items.length?'':'등록된 칼럼이 없습니다. 기본 칼럼 등록을 실행할 수 있습니다.';items.forEach(x=>{const row=document.createElement('div');row.className='cms-item';row.innerHTML='<div><strong>'+esc(x.title)+'</strong><small>'+esc(x.date)+' · '+esc(x.author)+' · '+(x.status==='published'?'공개':'임시저장')+'</small></div><div class="cms-item-actions"><button data-edit>수정</button><button data-toggle>'+(x.status==='published'?'비공개':'공개')+'</button><button data-remove>삭제</button></div>';row.querySelector('[data-edit]').onclick=()=>edit(x);row.querySelector('[data-toggle]').onclick=async()=>{await setDoc(doc(db,'columns',x.id),{status:x.status==='published'?'draft':'published',updatedAt:serverTimestamp()},{merge:true});load()};row.querySelector('[data-remove]').onclick=async()=>{if(!confirm('이 칼럼을 삭제하시겠습니까?'))return;await deleteDoc(doc(db,'columns',x.id));clear();load()};$('#columnList').appendChild(row)})}catch(e){say('칼럼 목록 조회 실패: '+e.message)}}
f.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;if(!admin)return say('관리자 권한이 필요합니다.');const v=Object.fromEntries(new FormData(f).entries());v.author=v.author.trim();v.image=v.image.trim()||(!removed?defaultImage():'');if(v.url&&!/^https:\/\//i.test(v.url))return say('원문 URL은 HTTPS 주소를 입력해주세요.');if(v.image&&!/^https:\/\//i.test(v.image))return say('이미지 URL은 HTTPS 주소를 입력해주세요.');const id=editing||'column-'+Date.now().toString(36);
const old=items.find(x=>x.id===id);
const normalize=t=>String(t||'').trim().replace(/\s+/g,'').toLowerCase();
const duplicate=items.find(x=>x.id!==id&&(normalize(x.title)===normalize(v.title)||(v.url&&x.url&&x.url.trim()===v.url.trim())));
if(duplicate)return say('이미 등록된 제목 또는 원문 주소입니다. 기존 칼럼을 수정해주세요.');
setBusy(true);try{if(pendingFile){say('대표 이미지를 업로드하는 중입니다...');const file=pendingFile;const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[file.type];const objectPath='news/column-'+crypto.randomUUID()+'.'+ext;const result=await uploadBytes(storageRef(getStorage(auth.app),objectPath),file,{contentType:file.type,cacheControl:'public,max-age=86400'});v.image=await getDownloadURL(result.ref);imageInput.value=v.image;pendingFile=null;renderPreview();}await setDoc(doc(db,'columns',id),{...v,editorUpdated:true,showOnColumnList:true,manuscriptEdition:'docx-original-20261110',createdAt:old?.createdAt||serverTimestamp(),updatedAt:serverTimestamp()},{merge:true});clear();say('칼럼이 저장되었습니다.');await load()}catch(e){say('저장 실패: '+(e.code||e.message)+' · 이미지 업로드 오류라면 Storage 설정을 확인해주세요.')}finally{setBusy(false)}});
$('#resetColumn').onclick=clear;$('#reloadColumns').onclick=load;
$('#importColumnSeeds').onclick=async()=>{if(!admin)return say('관리자 권한이 필요합니다.');if(!confirm('기본 칼럼을 등록할까요? 같은 ID의 기존 글은 덮어쓰지 않습니다.'))return;let n=0;try{for(const entry of columnSeeds){if((await getDoc(doc(db,'columns',entry.id))).exists())continue;await setDoc(doc(db,'columns',entry.id),{...entry,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});n++}say('기본 칼럼 '+n+'건 등록 완료. 이후 수정 및 신규 등록은 이 화면에서 가능합니다.');await load()}catch(e){say(n+'건 등록 후 오류: '+e.message+' / Firestore 규칙의 columns 권한을 확인하세요.')}};
clear();