import {decodeStationGardenTransfer} from '../authoring-labs/e05-e06-scene-transfer.mjs';
import {ALPHA_E05_E06_KEY,buildAlphaChronicle,recordAlphaStationTransfer,replayedAlphaStationHash} from './alpha-chronicle.mjs';

const scenes=[
  {slot:1,episode:'E01',title:'The Map Behind the Board',url:'../',frameKey:'e01'},
  {slot:2,episode:'E02',title:'The Bridge That Stops',url:'../e02/',frameKey:'e02',blockedHeading:'Riverside is next'},
  {slot:3,episode:'E03',title:'Three Deliveries, One Wrong Turn',url:'../e03/',frameKey:'e03',blockedHeading:'Market Lane comes after Riverside'},
  {slot:4,episode:'E04',title:'Everyone Remembers It Differently',url:'./e04-preview.html',frameKey:'e04',blockedHeading:'Episode 04 is not available yet'},
  {slot:5,episode:'E05',title:'The Station with No Trains',url:'../e05-scene/',frameKey:'e05'},
  {slot:6,episode:'E06',title:'Current Garden',url:'../e06-scene/',frameKey:'e06',hint:'Scene 06 · Current Garden'},
  {slot:7,episode:'E06',title:'Lower Garden',url:'../e06-scene/',frameKey:'e06',hint:'Scene 07 · Lower Garden. Continue in the E06 scene using its “Walk to Lower Garden PAPER model” action.'},
  {slot:8,episode:'E07',title:'Finn’s Perfect Shortcut',url:'../e07-scene/',frameKey:'e07'},
  {slot:9,episode:'E08',title:'When the Steps Light Up',url:'../e08-scene/',frameKey:'e08'},
  {slot:10,episode:'E09',title:'The Closed Hill',url:'../e09-scene/',frameKey:'e09'},
  {slot:11,episode:'E10',title:'The Place with No Name',url:'../e10-scene/',frameKey:'e10'},
  {slot:12,episode:'E11',title:'A New Line on the Map',url:'../e11-scene/',frameKey:'e11'}
];
const $=id=>document.getElementById(id);
const stepNav=$('scene-steps');
const frameHost=$('scene-frame');
const frames=new Map();
const reviewObservers=new WeakMap();
let current=0;
let pendingSceneFocusCancel=null;
const opened=new Set();

for(const scene of scenes){
  const button=document.createElement('button');
  button.type='button';button.className='scene-step';button.textContent=String(scene.slot).padStart(2,'0');
  button.setAttribute('aria-label',`Open scene ${scene.slot}: ${scene.episode} ${scene.title}`);
  button.dataset.slot=String(scene.slot);
  button.addEventListener('click',()=>show(scene.slot-1));
  stepNav.append(button);
}

function frameFor(scene,initialUrl=null){
  let frame=frames.get(scene.frameKey);
  if(frame)return frame;
  frame=document.createElement('iframe');
  frame.title=`Scene ${scene.slot}: ${scene.episode} ${scene.title}`;
  frame.loading='eager';
  frame.referrerPolicy='no-referrer';
  frame.dataset.frameKey=scene.frameKey;
  frame.addEventListener('load',()=>{
    try{if(frame.contentWindow.location.href==='about:blank')return;}catch{return;}
    if(frame.dataset.frameKey==='e01')frame.contentDocument?.documentElement?.classList.add('alpha-preview');
    frame.dataset.loaded='true';
    frame.dataset.loadCount=String(Number(frame.dataset.loadCount||0)+1);
    bindSceneLinks(frame);
    observeE11Review(frame);
    refreshAlphaChronicle();
  });
  frame.hidden=true;
  frameHost.append(frame);
  frames.set(scene.frameKey,frame);
  const href=initialUrl||entryUrlFor(scene);
  frame.src=href;
  return frame;
}

function currentE05StationReplayHash(frame){
  if(!frame||frame.dataset.loaded!=='true')return null;
  try{
    const doc=frame.contentDocument;
    const link=doc?.getElementById('e06-paper');
    if(!link||link.hidden||!link.hasAttribute('href')||!link.isConnected)return null;
    const target=new URL(link.href,frame.contentWindow.location.href);
    const expected=new URL('../e06-scene/',frame.contentWindow.location.href);
    return target.origin===location.origin&&target.pathname===expected.pathname&&
      target.search===expected.search&&decodeStationGardenTransfer(target.hash)?target.hash:null;
  }catch{return null;}
}

function stationReplayHashFor(scene){
  if(scene.frameKey!=='e05'&&scene.frameKey!=='e06')return null;
  const e05=frames.get('e05');
  if(e05)return scene.frameKey==='e06'?currentE05StationReplayHash(e05):null;
  return replayedAlphaStationHash(localStorage);
}

function entryUrlFor(scene,baseHref=null){
  const url=new URL(baseHref||scene.url,location.href);
  const stationHash=stationReplayHashFor(scene);
  if(stationHash)url.hash=stationHash;
  return url.href;
}

function sceneAt(href){
  const url=new URL(href,location.href);
  if(url.origin!==location.origin)return null;
  const index=scenes.findIndex(scene=>new URL(scene.url,location.href).pathname===url.pathname);
  return index<0?null:{index,scene:scenes[index],url};
}

function focusE02Begin(frame){
  let observer,timer,loadListener,cancelled=false;
  const stop=()=>{
    if(cancelled)return;
    cancelled=true;
    observer?.disconnect();
    clearTimeout(timer);
    if(loadListener)frame.removeEventListener('load',loadListener);
    if(pendingSceneFocusCancel===stop)pendingSceneFocusCancel=null;
  };
  pendingSceneFocusCancel=stop;
  const focus=()=>{
    if(cancelled)return true;
    if(frame.hidden||scenes[current]?.frameKey!=='e02'){stop();return true;}
    if(frame.dataset.loaded!=='true')return false;
    try{
      const button=frame.contentDocument?.querySelector('button[data-a="begin"]');
      if(!button)return false;
      stop();button.focus();return true;
    }catch{stop();return true;}
  };
  const start=()=>{
    if(focus())return;
    try{
      observer=new MutationObserver(focus);
      observer.observe(frame.contentDocument.documentElement,{childList:true,subtree:true});
      timer=setTimeout(stop,10000);
    }catch{stop();}
  };
  if(frame.dataset.loaded==='true')start();
  else{
    loadListener=()=>{
      if(frame.dataset.loaded!=='true')return;
      frame.removeEventListener('load',loadListener);
      loadListener=null;
      start();
    };
    frame.addEventListener('load',loadListener);
  }
}

function focusE09Begin(frame){
  let observer,timer,loadListener,cancelled=false;
  const stop=()=>{
    if(cancelled)return;
    cancelled=true;
    observer?.disconnect();
    clearTimeout(timer);
    if(loadListener)frame.removeEventListener('load',loadListener);
    if(pendingSceneFocusCancel===stop)pendingSceneFocusCancel=null;
  };
  pendingSceneFocusCancel=stop;
  const focus=()=>{
    if(cancelled)return true;
    if(frame.hidden||scenes[current]?.frameKey!=='e09'){stop();return true;}
    if(frame.dataset.loaded!=='true')return false;
    try{
      const button=frame.contentDocument?.querySelector('#start');
      if(!button)return false;
      stop();button.focus();return true;
    }catch{stop();return true;}
  };
  const start=()=>{
    if(focus())return;
    try{
      observer=new MutationObserver(focus);
      observer.observe(frame.contentDocument.documentElement,{childList:true,subtree:true});
      timer=setTimeout(stop,10000);
    }catch{stop();}
  };
  if(frame.dataset.loaded==='true')start();
  else{
    loadListener=()=>{
      if(frame.dataset.loaded!=='true')return;
      frame.removeEventListener('load',loadListener);
      loadListener=null;
      start();
    };
    frame.addEventListener('load',loadListener);
  }
}

function focusE10FirstAction(frame){
  let observer,timer,loadListener,cancelled=false;
  const stop=()=>{
    if(cancelled)return;
    cancelled=true;
    observer?.disconnect();
    clearTimeout(timer);
    if(loadListener)frame.removeEventListener('load',loadListener);
    if(pendingSceneFocusCancel===stop)pendingSceneFocusCancel=null;
  };
  pendingSceneFocusCancel=stop;
  const focus=()=>{
    if(cancelled)return true;
    if(frame.hidden||scenes[current]?.frameKey!=='e10'){stop();return true;}
    if(frame.dataset.loaded!=='true')return false;
    try{
      const button=frame.contentDocument?.querySelector('#hill-first');
      if(!button||button.disabled||button.getClientRects().length===0)return false;
      stop();button.focus();return true;
    }catch{stop();return true;}
  };
  const start=()=>{
    if(focus())return;
    try{
      observer=new MutationObserver(focus);
      observer.observe(frame.contentDocument.documentElement,{childList:true,subtree:true});
      timer=setTimeout(stop,10000);
    }catch{stop();}
  };
  if(frame.dataset.loaded==='true')start();
  else{
    loadListener=()=>{
      if(frame.dataset.loaded!=='true')return;
      frame.removeEventListener('load',loadListener);
      loadListener=null;
      start();
    };
    frame.addEventListener('load',loadListener);
  }
}

function focusE11Begin(frame){
  let observer,timer,loadListener,cancelled=false;
  const stop=()=>{
    if(cancelled)return;
    cancelled=true;
    observer?.disconnect();
    clearTimeout(timer);
    if(loadListener)frame.removeEventListener('load',loadListener);
    if(pendingSceneFocusCancel===stop)pendingSceneFocusCancel=null;
  };
  pendingSceneFocusCancel=stop;
  const focus=()=>{
    if(cancelled)return true;
    if(frame.hidden||scenes[current]?.frameKey!=='e11'){stop();return true;}
    if(frame.dataset.loaded!=='true')return false;
    try{
      const button=frame.contentDocument?.querySelector('#begin');
      if(!button||button.disabled||button.getClientRects().length===0)return false;
      stop();button.focus();return true;
    }catch{stop();return true;}
  };
  const start=()=>{
    if(focus())return;
    try{
      observer=new MutationObserver(focus);
      observer.observe(frame.contentDocument.documentElement,{childList:true,subtree:true});
      timer=setTimeout(stop,10000);
    }catch{stop();}
  };
  if(frame.dataset.loaded==='true')start();
  else{
    loadListener=()=>{
      if(frame.dataset.loaded!=='true')return;
      frame.removeEventListener('load',loadListener);
      loadListener=null;
      start();
    };
    frame.addEventListener('load',loadListener);
  }
}

function bindSceneLinks(frame){
  try{
    const doc=frame.contentDocument;
    if(!doc?.documentElement||doc.documentElement.dataset.alphaLinksBound==='true')return;
    doc.documentElement.dataset.alphaLinksBound='true';
    doc.addEventListener('click',event=>{
      if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
      const target=event.target?.nodeType===1?event.target:event.target?.parentElement;
      const link=target?.closest?.('a[href]');
      if(!link||link.hasAttribute('download')||(link.target&&link.target!=='_self'))return;
      const destination=sceneAt(link.href);
      if(!destination||destination.scene.frameKey===frame.dataset.frameKey)return;
      event.preventDefault();event.stopPropagation();
      const keyboardE01Handoff=event.detail===0&&frame.dataset.frameKey==='e01'&&
        destination.scene.frameKey==='e02';
      const keyboardE08Handoff=event.detail===0&&frame.dataset.frameKey==='e08'&&
        destination.scene.frameKey==='e09';
      const keyboardE09Handoff=event.detail===0&&frame.dataset.frameKey==='e09'&&
        destination.scene.frameKey==='e10';
      const keyboardE10Handoff=event.detail===0&&frame.dataset.frameKey==='e10'&&
        destination.scene.frameKey==='e11';
      if(frame.dataset.frameKey==='e05'&&destination.scene.frameKey==='e06'){
        recordAlphaStationTransfer(localStorage,frame.contentWindow.location.hash,destination.url.hash);
      }
      const reuseStationFrame=destination.scene.frameKey==='e05'&&frames.has('e05');
      show(destination.index,reuseStationFrame?null:entryUrlFor(destination.scene,destination.url.href));
      if(keyboardE01Handoff)focusE02Begin(frames.get('e02'));
      if(keyboardE08Handoff)focusE09Begin(frames.get('e09'));
      if(keyboardE09Handoff)focusE10FirstAction(frames.get('e10'));
      if(keyboardE10Handoff)focusE11Begin(frames.get('e11'));
    },true);
  }catch{}
}

function observeE11Review(frame){
  if(frame.dataset.frameKey!=='e11')return;
  // An iframe survives navigation, but its document and observed nodes do not.
  reviewObservers.get(frame)?.disconnect();
  reviewObservers.delete(frame);
  try{
    const doc=frame.contentDocument;
    const chronicle=doc?.getElementById('chronicle');
    const returnLink=doc?.getElementById('e10-return');
    if(!chronicle||!returnLink)return;
    const reviewControls=doc.getElementById('review-controls');
    if(reviewControls&&doc.body&&!doc.getElementById('alpha-parent-nav-skip')){
      const style=doc.createElement('style');
      style.textContent='.alpha-parent-nav-skip{position:fixed;top:.5rem;left:.5rem;z-index:2147483647;transform:translateY(calc(-100% - 1rem))}.alpha-parent-nav-skip:focus-visible{transform:translateY(0);outline:3px solid #a56815;outline-offset:2px}';
      doc.head.append(style);
      const skip=doc.createElement('button');
      skip.id='alpha-parent-nav-skip';
      skip.type='button';
      skip.className='alpha-parent-nav-skip';
      skip.textContent='Skip to Alpha scene navigation';
      skip.addEventListener('click',()=>{
        if(scenes[current]?.frameKey==='e11'&&frames.get('e11')===frame){
          const previous=$('previous-scene');
          previous.dataset.alphaKeyboardFocus='true';
          previous.focus();
          const clearFocusMarker=()=>{
            delete previous.dataset.alphaKeyboardFocus;
            previous.removeEventListener('blur',clearFocusMarker);
          };
          previous.addEventListener('blur',clearFocusMarker);
        }
      });
      // A conventional skip link comes first in the E11 tab order, but is
      // never auto-focused and leaves the child in control until activated.
      doc.body.prepend(skip);
    }
    const observer=new MutationObserver(()=>refreshAlphaChronicle());
    observer.observe(chronicle,{childList:true,characterData:true,subtree:true});
    observer.observe(returnLink,{attributes:true,attributeFilter:['href','hidden']});
    reviewObservers.set(frame,observer);
  }catch{}
}

function currentE10ReturnReplay(frame){
  if(!frame||frame.hidden||frame.dataset.loaded!=='true')return null;
  try{
    const doc=frame.contentDocument;
    const link=doc?.getElementById('e10-return');
    if(!link||link.hidden||!link.hasAttribute('href')||!link.isConnected||
       link.getClientRects().length===0)return null;
    const target=new URL(link.href,frame.contentWindow.location.href);
    const expected=new URL('../e10-scene/',frame.contentWindow.location.href);
    if(target.origin!==location.origin||target.pathname!==expected.pathname||
       target.search!==expected.search||!target.hash.startsWith('#paper-loop='))return null;
    return target.hash;
  }catch{return null;}
}

function refreshAlphaChronicle(){
  const panel=$('alpha-chronicle');
  if(scenes[current]?.frameKey!=='e11'){
    panel.hidden=true;
    return;
  }
  const frame=frames.get('e11');
  try{
    const hash=currentE10ReturnReplay(frame);
    const ledger=hash&&buildAlphaChronicle(localStorage,
      localStorage.getItem(ALPHA_E05_E06_KEY),hash);
    panel.hidden=!ledger;
    if(!ledger)return;
    $('alpha-chronicle-source').textContent='E02/E03 prerequisites replay-checked for this local handoff; E04–E11 remain fictional PAPER and do not write Canon.';
    const list=$('alpha-chronicle-entries');
    list.replaceChildren();
    for(const entry of ledger.entries){
      const item=document.createElement('li');
      item.textContent=entry.scene+': '+entry.text;
      list.append(item);
    }
  }catch{panel.hidden=true;}
}

function loadEntry(frame,href){
  frame.dataset.loaded='false';
  const destination=new URL(href,location.href);
  try{
    const currentUrl=new URL(frame.contentWindow.location.href);
    if(currentUrl.origin===destination.origin&&currentUrl.pathname===destination.pathname&&
      currentUrl.search===destination.search){
      frame.contentWindow.location.hash=destination.hash;
      frame.contentWindow.location.reload();
      return;
    }
  }catch{}
  frame.src=href;
}

function isStillBlocked(scene,frame){
  if(!scene.blockedHeading||frame.dataset.loaded!=='true')return false;
  try{return [...frame.contentDocument.querySelectorAll('h1,h2')]
    .some(heading=>heading.textContent.trim()===scene.blockedHeading);}
  catch{return false;}
}

function show(index,entryUrl=null){
  pendingSceneFocusCancel?.();
  pendingSceneFocusCancel=null;
  current=Math.max(0,Math.min(scenes.length-1,index));
  const scene=scenes[current];
  opened.add(current);
  const existing=frames.get(scene.frameKey);
  const revisitBlocked=Boolean(existing?.hidden&&isStillBlocked(scene,existing));
  const frame=frameFor(scene,entryUrl);
  if(entryUrl&&existing){
    loadEntry(frame,entryUrl);
  }else if(revisitBlocked){
    loadEntry(frame,entryUrlFor(scene));
  }
  for(const other of frames.values())other.hidden=other!==frame;
  frame.title=`Scene ${scene.slot}: ${scene.episode} ${scene.title}`;
  $('scene-position').textContent=`Scene ${scene.slot} of ${scenes.length}`;
  $('scene-episode').textContent=scene.episode;
  $('scene-title').textContent=scene.title;
  $('scene-opened').textContent=`Opened in this session: ${opened.size} of ${scenes.length}`;
  $('scene-handoff-note').textContent=scene.hint||
    'Use a scene’s own PAPER handoff when available to carry its replay-checked actions forward. These step controls only switch the preview.';
  $('previous-scene').disabled=current===0;
  $('next-scene').disabled=current===scenes.length-1;
  $('next-scene').textContent=current===scenes.length-1?'End of season preview':'Next scene';
  for(const button of stepNav.querySelectorAll('button')){
    const slot=Number(button.dataset.slot);
    if(slot===scene.slot)button.setAttribute('aria-current','step');
    else button.removeAttribute('aria-current');
    button.dataset.opened=String(opened.has(slot-1));
  }
  if(scene.frameKey==='e05'){
    frame.contentWindow.postMessage({type:'wondervale-alpha-activate'},location.origin);
  }
  refreshAlphaChronicle();
  document.title=`Wondervale · ${scene.episode} ${scene.title} · Season 1 Alpha`;
}

$('previous-scene').addEventListener('click',()=>show(current-1));
$('next-scene').addEventListener('click',()=>show(current+1));
window.addEventListener('storage',refreshAlphaChronicle);
const restartBoundaries=new Map([
  ['wondervale-alpha-e05-restart',{frameKey:'e05',slot:5,clearStation:true}],
  ['wondervale-alpha-e06-restart',{frameKey:'e06',slot:7,refreshStation:true}],
  ['wondervale-alpha-e07-restart',{frameKey:'e07',slot:8}],
  ['wondervale-alpha-e08-restart',{frameKey:'e08',slot:9}],
  ['wondervale-alpha-e09-restart',{frameKey:'e09',slot:10}],
  ['wondervale-alpha-e10-restart',{frameKey:'e10',slot:11}]
]);
window.addEventListener('message',event=>{
  if(event.origin===location.origin&&
     event.data?.type==='wondervale-alpha-keyboard-review-complete'){
    const frame=frames.get('e11');
    if(!frame||event.source!==frame.contentWindow||frame.hidden||
       scenes[current]?.frameKey!=='e11')return;
    try{
      const status=frame.contentDocument?.getElementById('chronicle')?.textContent||'';
      if(!status.includes('model review recorded'))return;
    }catch{return;}
    // Review displays a new parent-level Chronicle. Follow the keyboard action
    // into that result only when the replay-validated PAPER ledger is present.
    refreshAlphaChronicle();
    if(!$('alpha-chronicle').hidden){
      const heading=$('alpha-chronicle-heading');
      const clearKeyboardFocus=()=>{
        heading.removeAttribute('data-alpha-keyboard-focus');
        heading.removeEventListener('blur',clearKeyboardFocus);
      };
      heading.setAttribute('data-alpha-keyboard-focus','true');
      heading.addEventListener('blur',clearKeyboardFocus);
      heading.focus();
    }
    return;
  }
  const boundary=restartBoundaries.get(event.data?.type);
  if(event.origin!==location.origin||!boundary)return;
  const source=frames.get(boundary.frameKey);
  if(!source||event.source!==source.contentWindow)return;
  if(boundary.clearStation)localStorage.removeItem(ALPHA_E05_E06_KEY);
  if(boundary.refreshStation){
    const hash=event.data?.hash;
    if(typeof hash==='string'&&decodeStationGardenTransfer(hash)&&
       recordAlphaStationTransfer(localStorage,hash,hash)){
      const e05=frames.get('e05');
      try{
        const link=e05?.contentDocument?.getElementById('e06-paper');
        if(link){
          const target=new URL('../e06-scene/',e05.contentWindow.location.href);
          target.hash=hash;
          link.href=target.href;
        }
      }catch{}
    }
  }
  const resetFrames=new Set();
  for(const scene of scenes){
    if(scene.slot<=boundary.slot)continue;
    const downstream=frames.get(scene.frameKey);
    if(downstream&&!resetFrames.has(downstream)){
      resetFrames.add(downstream);
      loadEntry(downstream,entryUrlFor(scene));
    }
  }
  refreshAlphaChronicle();
});
show(0);
