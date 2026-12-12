import {actorHeight,spriteBox,activeOccluders,coverage} from './route-depth.mjs';
import {convexHull} from '../scripts/e03_clearance_geometry.mjs';
import {displayToSource,imageFitTransform} from '../scripts/e03_boundary_authoring_geometry.mjs';
const data=await fetch('../content/season-01/s01e03/M1_ROUTE_REVIEW.json').then(r=>{if(!r.ok)throw Error('Missing M1 review data');return r.json();});
const $=s=>document.querySelector(s),canvas=$('#guide'),ctx=canvas.getContext('2d'),foreground=$('#foreground'),front=foreground.getContext('2d'),plate=$('#plate');
const sourceSize=[1672,941],world=$('.world'),sourceArtPath='public/art/s01e03-market-lane-m0.webp';
let art='m1',key='S',index=0,show=false,moving=false,token=0,currentFoot=data.start;
let boundaryMode=false,previousReview=null,boundaryPoints=[],displayObservations=[],displayEnvelope=null,plateReady=false;
let sourceArtHashPromise=null;
function limit(){const stop=data.routes[key].cartStopIndex;return $('#cart').checked&&stop!==null?stop:data.routes[key].points.length-1;}
function actor(p){
 currentFoot=p;const el=$('#actor'),contact=$('#contact'),height=actorHeight(p),width=height*spriteBox.width/spriteBox.height;
 el.style.left=contact.style.left=p[0]/16.72+'%';el.style.top=contact.style.top=p[1]/9.41+'%';
 el.style.width=width/16.72+'%';el.style.height=height/9.41+'%';
 el.dataset.footX=p[0];el.dataset.footY=p[1];el.dataset.sourceHeight=height;
 contact.style.width=width*.72/16.72+'%';contact.style.height=height*.04/9.41+'%';el.hidden=contact.hidden=art==='m0';
 const active=art==='m1'?activeOccluders(p):[],polygons=active.flatMap(o=>o.polygons);
 el.dataset.depth=active.map(o=>o.id).join(' ');el.classList.toggle('covered',coverage(p,polygons)>.68);
 front.clearRect(0,0,1672,941);if(art!=='m1'||!plate.complete||!plate.naturalWidth)return;
 for(const polygon of polygons){front.save();front.beginPath();polygon.forEach(([x,y],i)=>i?front.lineTo(x,y):front.moveTo(x,y));front.closePath();front.clip();front.drawImage(plate,0,0,1672,941);front.restore();}
}
function rounded(value){return Number(value.toFixed(2));}
function currentSourceArtHash(){
 if(!sourceArtHashPromise)sourceArtHashPromise=fetch('../'+sourceArtPath).then(response=>{
  if(!response.ok)throw new Error('Cannot read the current M0 art bytes');return response.arrayBuffer();
 }).then(bytes=>crypto.subtle.digest('SHA-256',bytes)).then(hash=>
  [...new Uint8Array(hash)].map(value=>value.toString(16).padStart(2,'0')).join(''));
 return sourceArtHashPromise;
}
function viewportProfile(){
 const {innerWidth:width,innerHeight:height}=window;
 if(width===390&&height===844)return 'portrait-390x844';
 if(width===568&&height===320)return 'short-landscape-568x320';
 if(width===1366&&height===900)return 'desktop-1366x900';
 if(width>=900)return `desktop-custom-${width}x${height}`;
 return `${width>height?'landscape':'portrait'}-custom-${width}x${height}`;
}
function imageTransform(){
 const width=plate.naturalWidth||sourceSize[0],height=plate.naturalHeight||sourceSize[1];
 return imageFitTransform(width,height,plate.getBoundingClientRect(),'contain');
}
function drawBoundaryTrace(){
 if(displayEnvelope&&$('#show-envelope').checked){
  ctx.save();ctx.lineWidth=5;ctx.strokeStyle='#087f91';ctx.fillStyle='rgba(8,127,145,.08)';ctx.setLineDash([12,9]);
  for(const polygon of displayEnvelope.hulls){if(polygon.length<3)continue;ctx.beginPath();polygon.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();ctx.stroke();}
  ctx.restore();
 }
 if(boundaryPoints.length){
  ctx.save();ctx.lineWidth=5;ctx.strokeStyle='#cf3e70';ctx.fillStyle='#fff4dc';ctx.setLineDash([14,8]);
  ctx.beginPath();boundaryPoints.forEach(({sourcePx},i)=>i?ctx.lineTo(...sourcePx):ctx.moveTo(...sourcePx));
  if($('#trace-form').value==='closed-outline'&&boundaryPoints.length>=3)ctx.closePath();
  if(boundaryPoints.length>1)ctx.stroke();ctx.setLineDash([]);
  boundaryPoints.forEach(({sourcePx,order},i)=>{
   ctx.beginPath();ctx.fillStyle=i===0?'#e29b27':'#cf3e70';ctx.arc(sourcePx[0],sourcePx[1],16,0,Math.PI*2);ctx.fill();
   ctx.lineWidth=3;ctx.strokeStyle='#fff';ctx.stroke();ctx.fillStyle='#142b29';ctx.font='bold 20px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(order),sourcePx[0],sourcePx[1]);
  });
  ctx.restore();
 }
}
function draw(){
 ctx.clearRect(0,0,sourceSize[0],sourceSize[1]);
 if(boundaryMode){drawBoundaryTrace();return;}
 if(!show||art==='m0')return;
 const route=data.routes[key];ctx.lineWidth=6;ctx.strokeStyle='#fff5cf';ctx.setLineDash([12,9]);ctx.beginPath();route.points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();ctx.setLineDash([]);route.points.forEach(([x,y],i)=>{ctx.beginPath();ctx.fillStyle=i===index?'#b25d25':'#355d4e';ctx.arc(x,y,9,0,Math.PI*2);ctx.fill();});
}
function renderBoundaryLists(){
 const pointList=$('#trace-points');pointList.replaceChildren();
 boundaryPoints.forEach(({order,sourcePx,capturedAt},i)=>{
  const item=document.createElement('li');item.textContent=`${order}: (${sourcePx[0].toFixed(2)}, ${sourcePx[1].toFixed(2)}) · ${capturedAt.profile}`;pointList.append(item);
 });
 $('#trace-count').textContent=`${boundaryPoints.length} 個 trace input points · 次點 ${boundaryPoints.length+1} · 原圖 1672×941`;
 const observationList=$('#display-observations');observationList.replaceChildren();
 displayObservations.forEach(item=>{
  const li=document.createElement('li');
  li.textContent=item.kind==='viewport-display'
   ?`${item.order}. ${item.profile} · viewport ${item.viewportPx.join('×')} · art rect ${item.artRectCssPx.width.toFixed(1)}×${item.artRectCssPx.height.toFixed(1)} CSS px · scale ${item.scale.toFixed(4)}${item.note?` · ${item.note}`:''}`
   :`${item.order}. 匯入 DOM display envelope · ${item.fileName} · ${item.directions.join('/')} · ${item.viewportPx.join('×')} · ${item.frameCount} frames · ${item.sourceArtIdentity}`;
  observationList.append(li);
 });
 $('#show-envelope').disabled=!displayEnvelope;
}
function render(){
 const r=data.routes[key],url=`../public/art/s01e03-market-lane-${art==='m1'?'m1-candidate':'m0'}.webp`;
 if(plate.getAttribute('src')!==url){plateReady=false;plate.src=url;}
 plate.alt=boundaryMode?'Market Lane original M0 artwork':'Market Lane review artwork';
 document.title=boundaryMode?'Wondervale · E03 M0 boundary trace draft':'Wondervale · M1 道路走查';
 const routeArtControls=$('#route-art-controls');
 routeArtControls.querySelectorAll('[data-art],[data-route],.divider').forEach(el=>{el.hidden=boundaryMode;});
 $('#route-step-controls').hidden=boundaryMode;$('#boundary-panel').hidden=!boundaryMode;$('#limits').hidden=boundaryMode;
 world.classList.toggle('trace-active',boundaryMode);
 $('#boundary-mode').setAttribute('aria-pressed',String(boundaryMode));
 $('#boundary-mode').textContent=boundaryMode?'返回道路走查':'M0 邊界描點工具';
 if(boundaryMode){
  $('#page-title').textContent='E03 M0 邊界描點工具（本機草稿）';
  $('#page-intro').textContent='依原圖座標描點；本頁不寫入遊戲進度，也不替任何邊界核准可走性或 clearance。';
  $('#route-name').textContent='M0 boundary trace · unreviewed input only';
  $('#note').textContent='依序點擊實際顯示的 M0 圖片描繪線或外框；點位會轉換回 1672×941 原始圖片座標。';
  $('#position').textContent=`viewport ${innerWidth}×${innerHeight} · image transform ${plate.naturalWidth||sourceSize[0]}×${plate.naturalHeight||sourceSize[1]} → CSS display`;
 }else{
  $('#page-title').textContent='M1 道路與人物檢查';
  $('#page-intro').textContent='圖像已獲視覺 PASS；此頁檢查人物落腳與前後遮擋，不寫入遊戲進度。';
  $('#route-name').textContent=art==='m0'?'M0 原始素材，未覆蓋修改':r.label+' · M1 腳點與遮擋檢視';
  $('#note').textContent=art==='m0'?'切回 M1 才會顯示針對修訂圖繪製的路線草案。':r.review;
  $('#position').textContent=`${index+1} / ${r.points.length} · 腳點 ${r.points[index].join(', ')}${$('#cart').checked&&index===limit()&&limit()<r.points.length-1?' · 推車停點草案':''}`;
 }
 actor(r.points[index]);
 document.querySelectorAll('[data-art]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.art===art)));
 document.querySelectorAll('[data-route]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.route===key)));
 $('#guides').setAttribute('aria-pressed',String(show));
 $('#previous').disabled=moving||index===0||art==='m0';$('#next').disabled=moving||index>=limit()||art==='m0';$('#walk').disabled=moving||index>=limit()||art==='m0';
 renderBoundaryLists();draw();
}
function stop(){token++;moving=false;}
async function walk(){if(moving||art==='m0')return;moving=true;const mine=++token;render();while(index<limit()&&mine===token){const a=data.routes[key].points[index],b=data.routes[key].points[index+1],duration=matchMedia('(prefers-reduced-motion: reduce)').matches?1:Math.max(180,Math.hypot(b[0]-a[0],b[1]-a[1])*5);await new Promise(resolve=>{const start=performance.now();function frame(t){if(mine!==token){resolve();return;}const u=Math.min(1,(t-start)/duration);actor(a.map((n,i)=>n+(b[i]-n)*u));if(u<1)requestAnimationFrame(frame);else resolve();}requestAnimationFrame(frame);});if(mine!==token)return;index++;render();}moving=false;render();}
function recordDisplayObservation(){
 if(!plateReady)throw new Error('M0 artwork has not finished loading');
 const transform=imageTransform(),rect=transform.imageRect,note=$('#display-note').value.trim();
 displayObservations.push({
  order:displayObservations.length+1,kind:'viewport-display',profile:viewportProfile(),
  viewportPx:[innerWidth,innerHeight],devicePixelRatio,
  sourceArt:'public/art/s01e03-market-lane-m0.webp',intrinsicSize:sourceSize,
  fit:'contain',scale:transform.scale,
  artRectCssPx:{left:rounded(rect.left),top:rounded(rect.top),width:rounded(rect.width),height:rounded(rect.height)},
  note,recordedAt:new Date().toISOString()
 });
 $('#display-note').value='';renderBoundaryLists();
}
async function exportBoundaryDraft(){
 const sourceArtHash=await currentSourceArtHash();
 const output={
  schema:'wondervale.e03-boundary-trace-draft.v1',
  sourceArt:{asset:sourceArtPath,intrinsicSize:sourceSize,sha256:sourceArtHash},
  traceInputs:{
   status:'unreviewed-owner-input',form:$('#trace-form').value,
   label:$('#trace-label').value.trim(),sourceReference:$('#trace-reference').value.trim(),
   orderedPoints:boundaryPoints.map(({order,sourcePx,capturedAt})=>({order,sourcePx,capturedAt})),
   semantics:'Coordinates are user-entered image-plane trace inputs. No pavement, obstacle, clearance, or approval meaning is assigned here.'
  },
  displayObservations:displayObservations.map(observation=>({...observation})),
  limitations:['M0 source-image coordinates only.','Display observations and imported DOM envelopes are separate from trace inputs.','This draft is not an Owner approval, physical clearance result, or Gate 3 decision.']
 };
 const blob=new Blob([JSON.stringify(output,null,2)+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download='e03-boundary-trace-draft.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function importDisplayEnvelope(file){
 const bundle=JSON.parse(await file.text());
 if(bundle.sourceImage&&(bundle.sourceImage[0]!==sourceSize[0]||bundle.sourceImage[1]!==sourceSize[1]))throw new Error('Trace uses a different source image size');
 if(!Array.isArray(bundle.viewport)||bundle.viewport.length!==2||!bundle.viewport.every(Number.isFinite))throw new Error('Trace is missing viewport dimensions');
 const directions=['forward','reverse'].filter(direction=>Array.isArray(bundle[`${direction}Trace`]));
 if(!directions.length)throw new Error('Expected forwardTrace and/or reverseTrace DOM bounds');
 const hulls=[];let frameCount=0;
 for(const direction of directions){
  const frames=bundle[`${direction}Trace`];
  if(frames.length<2||frames.some(frame=>!Array.isArray(frame.visualBounds)||frame.visualBounds.length!==4||frame.visualBounds.some(point=>!Array.isArray(point)||point.length!==2||!point.every(Number.isFinite))))throw new Error(`${direction} trace has no valid visualBounds frames`);
  frameCount+=frames.length;
  for(let index=0;index<frames.length-1;index++)hulls.push(convexHull([...frames[index].visualBounds,...frames[index+1].visualBounds]));
 }
 if(!bundle.sourceImage&&!/1672x941/.test(bundle.featureModel||''))throw new Error('Trace does not identify the 1672x941 source-art plane');
 const currentHash=await currentSourceArtHash();
 const importedArtHash=bundle.sourceArt?.sha256||null;
 if(importedArtHash&&importedArtHash!==currentHash)throw new Error('Trace source-art hash differs from current M0');
 const sourceArtIdentity=importedArtHash?'sha256-matched-current-M0':'legacy-trace-has-no-art-hash; dimensions-only match';
 displayEnvelope={fileName:file.name,directions,viewportPx:bundle.viewport,frameCount,hulls,sourceArtIdentity};
 displayObservations.push({
  order:displayObservations.length+1,kind:'imported-cart-dom-envelope',
  fileName:file.name,directions,viewportPx:bundle.viewport,frameCount,sourceArtIdentity,
  construction:'Convex hull of each adjacent pair of captured visualBounds; display envelope only.',
  recordedAt:new Date().toISOString(),displayBoundsSourcePx:hulls
 });
 $('#show-envelope').checked=true;$('#envelope-status').textContent=`已匯入 ${file.name}：${directions.join('/')} · ${frameCount} frames · ${sourceArtIdentity}。只顯示 DOM 包絡觀察。`;
 renderBoundaryLists();draw();
}
world.addEventListener('click',event=>{
 if(!boundaryMode||!plateReady||!plate.contains(event.target))return;
 const sourcePx=displayToSource([event.clientX,event.clientY],imageTransform());
 if(!sourcePx)return;
 const capturedAt={profile:viewportProfile(),viewportPx:[innerWidth,innerHeight],devicePixelRatio};
 boundaryPoints.push({order:boundaryPoints.length+1,sourcePx:sourcePx.map(rounded),capturedAt});
 renderBoundaryLists();draw();
});
$('#boundary-mode').onclick=()=>{
 stop();
 if(!boundaryMode){previousReview={art,key,index,show};boundaryMode=true;art='m0';show=false;}
 else{boundaryMode=false;if(previousReview){({art,key,index,show}=previousReview);previousReview=null;}}
 render();
};
$('#undo-point').onclick=()=>{boundaryPoints.pop();boundaryPoints=boundaryPoints.map((point,i)=>({...point,order:i+1}));renderBoundaryLists();draw();};
$('#clear-points').onclick=()=>{boundaryPoints=[];renderBoundaryLists();draw();};
$('#clear-observations').onclick=()=>{displayObservations=[];displayEnvelope=null;$('#show-envelope').checked=false;$('#envelope-file').value='';$('#envelope-status').textContent='尚未匯入 DOM envelope。';renderBoundaryLists();draw();};
$('#trace-form').onchange=draw;
$('#record-display').onclick=recordDisplayObservation;
$('#export-trace').onclick=()=>{exportBoundaryDraft().catch(error=>{$('#envelope-status').textContent=`匯出失敗：${error.message}`;});};
$('#show-envelope').onchange=draw;
$('#envelope-file').onchange=async event=>{
 const file=event.target.files?.[0];if(!file)return;
 try{await importDisplayEnvelope(file);}catch(error){displayEnvelope=null;$('#show-envelope').checked=false;$('#envelope-status').textContent=`無法匯入：${error.message}`;renderBoundaryLists();draw();}
};
document.querySelectorAll('[data-art]').forEach(b=>b.onclick=()=>{stop();art=b.dataset.art;render();});
document.querySelectorAll('[data-route]').forEach(b=>b.onclick=()=>{stop();key=b.dataset.route;index=0;render();});
$('#next').onclick=()=>{index=Math.min(limit(),index+1);render();};$('#previous').onclick=()=>{index=Math.max(0,index-1);render();};$('#reset').onclick=()=>{stop();index=0;render();};$('#walk').onclick=walk;$('#guides').onclick=()=>{show=!show;render();};$('#cart').onchange=()=>{stop();index=Math.min(index,limit());render();};
function fit(){const frame=$('.frame');$('.world').style.width=Math.min(frame.clientWidth,frame.clientHeight*1672/941)+'px';}
plate.addEventListener('load',()=>{plateReady=true;actor(currentFoot);draw();renderBoundaryLists();});
new ResizeObserver(fit).observe($('.frame'));
window.addEventListener('resize',()=>{fit();if(boundaryMode)render();});
render();fit();
