let activePage=0,bookPosition=null;
function uid(){return Date.now()+Math.random()}
function prepareBook(){
 if(!state.pages)state.pages=1;
 if(!state.layouts){
  state.layouts={};let page=0,y=70,group=null;
  for(const b of state.blocks){
   const writing=['math','text'].includes(b.type);
   if(!writing||!group||y>780){if(y>780){page++;y=70}group=uid();state.layouts[group]={page,x:40,y,width:writing?650:340};}
   b.group=group;y+=writing?Math.max(38,(b.content||'').split('\n').length*32):340;
   if(!writing)group=null;
  }
  state.pages=Math.max(state.pages,page+1);save();
 }
 for(const b of state.blocks){if(!b.group||!state.layouts[b.group]){b.group=newGroup(0,40,90);save()}}
}
function newGroup(page=activePage,x=40,y=90,width=440){const group=uid();state.layouts[group]={page,x:Math.min(x,580),y:Math.min(y,870),width:Math.min(width,740-Math.min(x,580))};return group}
function insertBookLine(type,after){prepareBook();const previous=state.blocks.find(b=>b.id===after);let group=previous?.group;if(!group){group=newGroup(activePage,bookPosition?.x??40,bookPosition?.y??90);bookPosition=null}const block={id:uid(),type,content:'',group};let i=previous?state.blocks.indexOf(previous)+1:state.blocks.length;state.blocks.splice(i,0,block);save();render();focusLine(block.id);requestAnimationFrame(checkBookOverflow)}
function addBookObject(b){prepareBook();b.id=uid();b.group=newGroup(activePage,bookPosition?.x??40,bookPosition?.y??90,['image','graph','shape'].includes(b.type)?340:440);bookPosition=null;state.blocks.push(b);save();render();document.getElementById('object-'+b.group)?.scrollIntoView({block:'nearest'})}
function continueBook(group){const layout=state.layouts[group];activePage=layout.page+1;state.pages=Math.max(state.pages,activePage+1);const last=state.blocks.filter(b=>String(b.group)===String(group)).at(-1);const next=newGroup(activePage,40,80,layout.width);let b;if(last&&['math','text'].includes(last.type)&&!last.content){last.group=next;b=last}else{b={id:uid(),type:last?.type==='text'?'text':'math',content:'',group:next};state.blocks.push(b)}save();render();focusLine(b.id)}
function checkBookOverflow(){document.querySelectorAll('.book-object').forEach(el=>{const l=state.layouts[el.dataset.group],warning=el.querySelector('.page-warning');if(warning)warning.hidden=l.y+el.offsetHeight<965&&el.querySelector('.object-body').scrollHeight<=el.querySelector('.object-body').clientHeight+1})}
function renderBook(){
 prepareBook();$('title').value=state.title;$('writingGuide').hidden=false;$('viewport').classList.remove('free');$('book').classList.add('selected');$('board').classList.remove('selected');const surface=$('surface');surface.className='paged';surface.style.width='';surface.style.height='';surface.replaceChildren();if(!userZoom){zoom=Math.min(1,Math.max(.5,($('viewport').clientWidth-48)/780));surface.style.zoom=zoom;$('zoomLabel').textContent=Math.round(zoom*100)+'%';}
 for(let page=0;page<state.pages;page++){
  const sheet=document.createElement('section');sheet.className='book-page';sheet.id='page-'+page;sheet.setAttribute('aria-label','Halaman '+(page+1));const head=document.createElement('div');head.className='sheet-heading';head.textContent='CATATAN PEMBAHASAN · HALAMAN '+(page+1);sheet.append(head);
  sheet.onpointerdown=()=>{activePage=page};sheet.onclick=e=>{if(e.target===sheet){selectedObject=null;document.querySelectorAll('.object-selected').forEach(el=>el.classList.remove('object-selected'))}};sheet.ondblclick=e=>{if(e.target!==sheet)return;const r=sheet.getBoundingClientRect();bookPosition={x:Math.max(20,(e.clientX-r.left)/zoom),y:Math.max(60,(e.clientY-r.top)/zoom)};activePage=page;insertBookLine('math',null)};
  for(const [group,l] of Object.entries(state.layouts)){if(l.page!==page)continue;const items=state.blocks.filter(b=>String(b.group)===group);if(!items.length)continue;
   const el=document.createElement('article');el.className='book-object';el.id='object-'+group;el.dataset.group=group;el.dataset.object=group;el.tabIndex=0;el.classList.toggle('object-selected',selectedObject===group);el.onclick=e=>{selectObject(group);if(!e.target.closest('textarea,input,button,select'))el.focus()};el.addEventListener('focusout',()=>{setTimeout(()=>{if(el.isConnected&&!el.contains(document.activeElement))cleanEmptyGroup(group)},0)});el.style.left=l.x+'px';el.style.top=l.y+'px';el.style.width=l.width+'px';
   const bar=document.createElement('div');bar.className='object-bar';const grip=document.createElement('button');grip.className='object-grip';grip.textContent='⠿';grip.title='Geser';grip.setAttribute('aria-label','Geser kotak pembahasan');bar.append(grip);
   const pageSelect=document.createElement('select');pageSelect.setAttribute('aria-label','Pindahkan kotak ke halaman');for(let n=0;n<state.pages;n++){let o=new Option('Hal. '+(n+1),n);o.selected=n===page;pageSelect.add(o)}pageSelect.onchange=()=>{l.page=Number(pageSelect.value);activePage=l.page;save();render();document.getElementById('object-'+group)?.scrollIntoView({block:'nearest'})};bar.append(pageSelect);el.append(bar);
   const body=document.createElement('div');body.className='object-body';body.style.maxHeight=Math.max(60,960-l.y)+'px';for(const b of items){const content=document.createElement('div');if(['math','text'].includes(b.type)){content.className='book-line '+b.type;content.append(makeLine(b))}else if(b.type==='image'){const img=new Image();img.src=b.content;img.alt='Gambar soal';img.onload=checkBookOverflow;content.append(img)}else content.innerHTML=b.type==='graph'?graph(b):shape(b);body.append(content)}el.append(body);
   const warning=document.createElement('button');warning.className='page-warning';warning.textContent='Batas halaman tercapai · Lanjut ke halaman berikutnya →';warning.hidden=true;warning.onclick=()=>continueBook(group);el.append(warning);
   const resize=document.createElement('button');resize.className='object-resize';resize.textContent='↘';resize.setAttribute('aria-label','Ubah lebar kotak');el.append(resize);
   function drag(handle,resizing){handle.onpointerdown=e=>{e.preventDefault();e.stopPropagation();selectObject(group,true);const x=e.clientX,y=e.clientY,start={...l};handle.setPointerCapture(e.pointerId);handle.onpointermove=v=>{if(resizing){l.width=Math.max(150,Math.min(760-l.x,start.width+(v.clientX-x)/zoom));el.style.width=l.width+'px'}else{l.x=Math.max(15,Math.min(765-l.width,start.x+(v.clientX-x)/zoom));l.y=Math.max(55,Math.min(900,start.y+(v.clientY-y)/zoom));el.style.left=l.x+'px';el.style.top=l.y+'px'}body.style.maxHeight=Math.max(60,960-l.y)+'px';checkBookOverflow()};handle.onpointerup=handle.onpointercancel=()=>{handle.onpointermove=null;if(resizing){l.width=Math.max(150,Math.min(760-l.x,Math.round(l.width/24)*24));el.style.width=l.width+'px'}else{l.x=Math.max(15,Math.min(765-l.width,Math.round(l.x/24)*24));l.y=Math.max(55,Math.min(900,Math.round(l.y/24)*24));el.style.left=l.x+'px';el.style.top=l.y+'px'}save();el.querySelectorAll('textarea').forEach(t=>{t.style.height='auto';t.style.height=t.scrollHeight+'px'});checkBookOverflow()}}}
   drag(grip,false);drag(resize,true);grip.onkeydown=e=>{const shifts={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,-10],ArrowDown:[0,10]};if(shifts[e.key]){e.preventDefault();l.x=Math.max(15,Math.min(765-l.width,l.x+shifts[e.key][0]));l.y=Math.max(55,Math.min(900,l.y+shifts[e.key][1]));el.style.left=l.x+'px';el.style.top=l.y+'px';save();checkBookOverflow()}};sheet.append(el);
  }
  surface.append(sheet);
 }
 const addPage=document.createElement('button');addPage.id='addPage';addPage.textContent='＋ Tambah halaman';addPage.onclick=()=>{activePage=state.pages++;save();render();document.getElementById('page-'+activePage).scrollIntoView({block:'start'})};surface.append(addPage);requestAnimationFrame(checkBookOverflow);
}
