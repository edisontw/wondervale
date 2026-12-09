import {encodeE07Handoff} from '../e11-scene/e07-direct-handoff.mjs';
import {gardenCareWorld} from './garden-world.mjs';
import {earnedStepsViews} from './steps-revisit.mjs';
import {runoffChoice} from './garden-connector-whatif.mjs';
import {fresh,dispatch,can,view} from './scene-model.mjs';
import {decodeTransfer,encodeTransfer} from '../authoring-labs/e06-e07-scene-transfer.mjs';
import {fresh as freshE08,view as viewE08} from '../e08-scene/scene-model.mjs';
import {decodeMemoryLantern,encodeMemoryLantern} from '../authoring-labs/e04-e08-scene-transfer.mjs';
import {decodeStepsTransfer,encodeStepsTransfer} from '../authoring-labs/e07-e08-scene-transfer.mjs';
import {decodeMemoryGardenShortcut,encodeMemoryGardenShortcut}
 from '../authoring-labs/e04-e07-scene-transfer.mjs';
const lantern=decodeMemoryLantern(location.hash);
const extended=lantern||decodeMemoryGardenShortcut(location.hash);
const stepsIncoming=extended?null:decodeStepsTransfer(location.hash);
const gardenIncoming=extended||stepsIncoming?null:decodeTransfer(location.hash);
let state=extended?.e07||stepsIncoming?.e07||gardenIncoming?.e07||fresh(),
 linkedE06=extended?.e06||stepsIncoming?.e06||gardenIncoming?.e06||null,
 linkedE08=lantern?.e08||stepsIncoming?.e08||freshE08();
const linkedE04=extended?.e04||null,linkedE05=extended?.e05||null;const $=id=>document.getElementById(id);
let gardenWorldView='now',flowChannel='blocked',flowPhase='first',stepsView='first';
const a=(type,value)=>({scene:'story',action:value===undefined?{type}:{type,value}});
const n=type=>({scene:'nav',type});
const w=(type,value)=>({scene:'walkthrough',type,...(value===undefined?{}:{value})});
function replaceRestartEntry(){
 const fragment=linkedE04&&linkedE05&&linkedE06?
  encodeMemoryGardenShortcut(linkedE04,linkedE05,linkedE06,state)||'':
  linkedE06?encodeTransfer(linkedE06,state)||'':'';
 history.replaceState(null,'',location.pathname+location.search+fragment);
}
const rows=[
 ['start','Begin Finn’s PAPER idea',a('start')],
 ['walk-entry','Walk Milo to Entry',a('walk','entry')],
 ['walk-shared','Walk Milo to Shared Path',a('walk','shared-path')],
 ['inspect-shared','Look: shared path',a('inspect','shared-path')],
 ['walk-channel','Walk Milo to Water Channel',a('walk','channel')],
 ['inspect-channel','Look: water route',a('inspect','channel')],
 ['walk-workbench','Walk Milo to Model Bench',a('walk','workbench')],
 ['test-milo','Test Milo',a('trial','milo')],
 ['test-resident','Test another traveler',a('trial','resident')],
 ['test-water','Test water',a('trial','water')],
 ['place-water','Move piece: path clear, water blocked',a('place','path-clear-water-blocked')],
 ['place-path','Move piece: water clear, path blocked',a('place','channel-clear-path-blocked')],
 ['place-upper','Move piece: upper detour',a('place','side-offset')],
 ['place-lower','Move piece: lower detour',a('place','lower-offset')],
 ['undo','Undo piece',a('undo')],
 ['compare','Compare FIRST / NOW',a('compare')],
 ['finish','Keep PAPER proposal',a('finish')],
 ['garden','Review two garden PAPER contexts',n('garden')],
 ['connector','Return to connector',n('connector')],
 ['restart','Restart E07 PAPER story',n('restart')]
];
const walkRows=[
 ['walk-start','Begin revised PAPER route walk',w('start')],
 ['walk-crossing','Walk Milo to model crossing',w('move','crossing')],
 ['walk-check-crossing','Look: can another traveler pass?',w('inspect','crossing')],
 ['other-start','Let another traveler approach',w('other-start')],
 ['other-step','Move traveler one PAPER step',w('other-step')],
 ['other-reset','Retry traveler crossing',w('other-reset')],
 ['walk-closed','Try CLOSED North Hill boundary (stop)',w('try-closed')],
 ['walk-water','Walk Milo to model water edge',w('move','water-edge')],
 ['walk-check-water','Look: can water pass?',w('inspect','water-edge')],
 ['walk-base','Walk Milo to Lantern Steps BASE',w('move','steps-base')],
 ['walk-review','Review the PAPER route walk',w('review')]
];
const allRows=[...rows,...walkRows];
const groups={'walkthrough-controls':walkRows,'walk-controls':rows.slice(0,7),'test-controls':rows.slice(7,10),
 'piece-controls':rows.slice(10,15),'compare-controls':rows.slice(15,17),'nav-controls':rows.slice(17)};
for(const [host,items] of Object.entries(groups))for(const [key,label,action] of items){
 const b=document.createElement('button');b.type='button';b.dataset.key=key;b.textContent=label;
 b.addEventListener('click',()=>{state=dispatch(state,action);
  const restarted=action.scene==='nav'&&action.type==='restart';
  if(restarted){linkedE08=freshE08();replaceRestartEntry();}
  render();
  if(restarted&&window.parent!==window)
   window.parent.postMessage({type:'wondervale-alpha-e07-restart'},location.origin);
  });$(host).append(b);
}
const names={milo:'Milo',resident:'Traveler',water:'Water'};
const results=t=>['milo','resident','water'].map(k=>names[k]+': '+(t[k]?(t[k].pass?'PASS':'BLOCKED'):'NOT TESTED')).join(' · ');
const placementTargets=new Map([
 ['3,2',{value:'path-clear-water-blocked',symbol:'P×',label:'Move the connector away from the shared path. Then test the water route.'}],
 ['4,4',{value:'channel-clear-path-blocked',symbol:'W×',label:'Move the connector away from the water route. Then test the shared path.'}],
 ['2,1',{value:'side-offset',symbol:'↑',label:'Try the longer upper detour, then test all three uses.'}],
 ['2,5',{value:'lower-offset',symbol:'↓',label:'Try the longer lower detour, then test all three uses.'}]
]);
function draw(layout,snapshot){
 const root=$('board');
 const focusedCell=root.contains(document.activeElement)&&document.activeElement.matches('button[data-placement-target]')
  ?document.activeElement.dataset.cell:null;
 root.replaceChildren();const C=new Set(layout.footprint),P=new Set(layout.traces.resident.path),W=new Set(layout.traces.water.path);
 let conflicts=0,activeTargets=0;
 for(let y=0;y<7;y++)for(let x=0;x<8;x++){
  const id=x+','+y,c=C.has(id),p=P.has(id),w=W.has(id),target=placementTargets.get(id),
   action=target&&a('place',target.value),enabled=!!(action&&can(snapshot,action)),
   el=document.createElement(enabled?'button':'div');
  el.className='cell';el.dataset.conflict=String(c&&(p||w));el.dataset.cell=id;
  if(c&&(p||w))conflicts++;
  if(enabled){
   el.type='button';el.classList.add('placement-target');el.dataset.placementTarget=target.value;
   el.setAttribute('aria-label',target.label);el.title=target.label;activeTargets++;
   el.addEventListener('click',()=>{state=dispatch(state,action);render();});
  }else{
   el.setAttribute('aria-hidden','true');
  }
  el.textContent=enabled?target.symbol:c&&(p||w)?'X':c?'C':p?'P':w?'W':'·';root.append(el);
 }
 root.setAttribute('aria-label','Synthetic connector board. Current layout '+layout.layout+
  '; '+conflicts+' overlap cells; '+activeTargets+' direct snap targets are available.');
 if(focusedCell){
  const targets=[...root.querySelectorAll('button[data-placement-target]')];
  const cellIndex=cell=>{const [x,y]=cell.split(',').map(Number);return y*8+x;};
  const currentIndex=cellIndex(focusedCell);
  (targets.find(target=>target.dataset.cell===focusedCell)||
   targets.find(target=>cellIndex(target.dataset.cell)>currentIndex)||targets[0]||root).focus();
 }
}
function drawGardenWorld(){
 const paper=gardenCareWorld(linkedE06),panel=$('e06-world');
 panel.hidden=!paper;
 if(!paper)return;
 panel.dataset.view=gardenWorldView;
 for(const key of ['first','now'])
  $('e06-world-'+key).setAttribute('aria-pressed',String(gardenWorldView===key));
 const selected=paper[gardenWorldView],root=$('e06-garden-tiles');
 root.replaceChildren();
 const labels={'runoff-channel':'Water route','footpath':'Shared path','raised-pocket':'Raised pocket'};
 for(const tile of selected.tiles){
  const el=document.createElement('div');el.className='garden-tile';
  el.dataset.site=tile.site;el.dataset.marker=String(tile.marker);
  el.dataset.risk=String(tile.marker&&gardenWorldView==='first');
  const heading=document.createElement('strong'),detail=document.createElement('span');
  heading.textContent=labels[tile.site];
  detail.textContent=tile.marker?'Milo’s PAPER marker':tile.waterRoute?'Water stays here':
   tile.sharedPath?'Keep walking clear':'No marker here';
  el.append(heading,detail);root.append(el);
 }
 root.setAttribute('aria-label',gardenWorldView.toUpperCase()+
  ' PAPER garden: marker at '+labels[selected.markerSite]+
  ', water trial '+selected.water+', no real planting.');
 $('e06-garden-water').textContent='MODEL water: '+selected.water.toUpperCase()+
  ' → '+selected.waterResult+'.';
 $('e06-garden-result').textContent=gardenWorldView==='first'?
  'FIRST: Milo tested '+labels[selected.markerSite]+
  '. '+selected.risk+'. The marker can move; no penalty.':
  'NOW: Milo moved the marker to the raised pocket and tested gentler MODEL water. '+
  selected.risk+'. This is only a possible PAPER sprout.';
}
function drawGardenFlow(){
 const comparison=runoffChoice(linkedE06,state,flowChannel,flowPhase);
 const panel=$('garden-flow');panel.hidden=!comparison;
 if(!comparison)return;
 panel.dataset.phase=flowPhase;panel.dataset.channel=flowChannel;
 for(const b of document.querySelectorAll('[data-flow-channel]'))
  b.setAttribute('aria-pressed',String(b.dataset.flowChannel===flowChannel));
 for(const b of document.querySelectorAll('[data-flow-phase]'))
  b.setAttribute('aria-pressed',String(b.dataset.flowPhase===flowPhase));
 $('flow-water').textContent='E06 RAIN / '+flowChannel.toUpperCase()+
  ': '+comparison.catchment+' of 3 PAPER catchment marks. This is a garden tray, not measured downstream water.';
 $('flow-people').textContent='E07 '+flowPhase.toUpperCase()+
  ': shared-path overlap '+comparison.residentOverlaps.length+
  ', water-channel overlap '+comparison.waterOverlaps.length+
  '. Milo model route '+(comparison.modelWalkClear?'and both other uses clear':'needs revision for other uses')+'.';
 $('flow-summary').textContent=comparison.bothPaperChecksClear?
  'Both separate PAPER checks are clear. A real garden-to-passage connection is still UNKNOWN.':
  'Try changing the garden channel or Finn’s connector piece. These are two separate PAPER models; a real connection is UNKNOWN.';
 const grid=$('flow-grid'),C=new Set(comparison.footprint),P=new Set(comparison.residentPath),
  W=new Set(comparison.waterPath);
 grid.replaceChildren();
 for(let y=0;y<7;y++)for(let x=0;x<8;x++){
  const id=x+','+y,c=C.has(id),p=P.has(id),w=W.has(id);
  const el=document.createElement('div');el.className='cell';
  el.dataset.conflict=String(c&&(p||w));el.dataset.cell=id;
  el.textContent=c&&(p||w)?'X':c?'C':p?'P':w?'W':'·';grid.append(el);
 }
 grid.setAttribute('aria-label','E07 '+flowPhase+' synthetic footprint: '+
  comparison.overlap.length+' overlap cells; E06 rain '+flowChannel+
  ' garden catchment '+comparison.catchment+' of 3. Independent models.');
}
function drawStepsRevisit(){
 const evidence=earnedStepsViews(state,linkedE08),panel=$('e08-revisit-panel');
 panel.hidden=!evidence;
 const board=$('e08-revisit-marks');board.replaceChildren();
 if(!evidence)return;
 panel.dataset.view=stepsView;
 for(const key of ['first','second'])
  $('e08-revisit-'+key).setAttribute('aria-pressed',String(stepsView===key));
 const frame=evidence[stepsView];
 for(const mark of frame.marks){
  const dot=document.createElement('span');dot.className='steps-mark';
  dot.dataset.mark=mark.mark;dot.textContent=mark.mark;
  dot.style.left=(mark.x/320*100).toFixed(1)+'%';
  dot.style.top=(mark.y/160*100).toFixed(1)+'%';
  board.append(dot);
 }
 board.setAttribute('aria-label','PAPER '+stepsView+' viewpoint: fixed marks A B C, apparent spread '+
  frame.spreadDegrees.toFixed(1)+' degrees. North Hill CLOSED.');
 $('e08-revisit-detail').textContent='Milo looked from '+frame.anchor.replaceAll('-',' ')+
  '. PAPER spacing: '+frame.spreadDegrees.toFixed(1)+' degrees. '+
  'The marks stayed still. The viewpoint changed. Real Steps lights are OFF.';
}
function render(){
 const v=view(state),s=v.story;
 $('connector-scene').hidden=v.screen!=='connector';$('garden-revisit').hidden=v.screen!=='garden';
 $('route-walk').hidden=v.screen!=='connector'||s.stage!=='finished';
 $('route-position').textContent='Milo at '+v.walkthrough.positionLabel+' (synthetic MODEL only).';
 $('route-feedback').textContent=v.walkthrough.feedback;
 $('other-traveler').textContent=v.walkthrough.otherFeedback;
 for(const el of document.querySelectorAll('[data-other-point]'))
  el.dataset.here=String(el.dataset.otherPoint===v.walkthrough.otherPosition);
 $('route-note').textContent='Checked: '+(v.walkthrough.checked.join(', ')||'none yet')+
  ' · Hill CLOSED · Steps lights OFF · no real route or unlock.';
 for(const el of document.querySelectorAll('[data-walk-point]'))
  el.dataset.here=String(el.dataset.walkPoint===v.walkthrough.position);
 $('stage').textContent='E07 '+s.stage+' · '+v.screen+' · production LOCKED';
 const lastAction=state.history.at(-1),waterTrial=s.revisedTrials.water||s.firstTrials.water;
 const inlineWaterFeedback=v.screen==='connector'&&lastAction?.scene==='story'&&
  lastAction.action?.type==='trial'&&lastAction.action.value==='water'&&waterTrial?.pass===false;
 const dialogue=$('dialogue'),inlineDialogue=$('dialogue-inline');
 if(inlineWaterFeedback){inlineDialogue.hidden=false;inlineDialogue.append(dialogue);}
 else{$('stage').after(dialogue);inlineDialogue.hidden=true;}
 $('speaker').textContent=s.speaker;$('line').textContent=s.line;
 $('milo').textContent='Milo at '+s.milo.replaceAll('-',' ');
 $('observed').textContent='Looked at: '+(s.observed.join(', ')||'nothing yet');
 $('first').textContent='FIRST — '+results(s.firstTrials);$('now').textContent='NOW — '+results(s.revisedTrials);
 $('layout').textContent='Model footprint: '+s.layout.layout+' · Milo route steps: '+s.layout.traces.milo.steps;
 $('connector-world').dataset.done=String(v.connectorPaperRevised);
 const checkedWater=s.revisedTrials.water?.pass===true&&v.walkthrough.reviewed;
 const twoGardenCompared=gardenCareWorld(linkedE06)?.twoGardenRevisitCompared===true;
 $('e06-transfer-note').textContent=linkedE06?
  (checkedWater?
   'E06 hypothetical PAPER sprout revisited after Milo checked E07 MODEL water: PASS. No real drainage, planting or growth proven.':
   'E06 hypothetical PAPER sprout carried from the other playable model. E07 MODEL water still needs a child-checked route walk.')+
   (twoGardenCompared?' Milo also returned to compare the healthy upper bed (NOW) with the lower PAPER possibility; neither is evidence of real planting.':' Milo has not yet earned the two-garden return comparison.'):
  'No E06 PAPER care record in this independent visit; the lower pocket remains unbuilt.';
 drawGardenWorld();
 drawGardenFlow();
 const e11Fragment=encodeE07Handoff(state.history);
 const e11Link=$('e11-turn-transfer');e11Link.hidden=!e11Fragment;
 const mainLink=$('e11-main-transfer');mainLink.hidden=!e11Fragment;
 if(e11Fragment)mainLink.href='../e11-scene/'+e11Fragment;
 if(e11Fragment)e11Link.href='../e11-scene/e07-earned-turn-taking.html'+e11Fragment;
 const stepsFragment=linkedE04?
  encodeMemoryLantern(linkedE04,linkedE05,linkedE06,state,linkedE08):
  encodeStepsTransfer(state,linkedE08,linkedE06);
 const stepsLink=$('e08-transfer');stepsLink.hidden=!stepsFragment;
 if(stepsFragment)stepsLink.href='../e08-scene/'+stepsFragment;
 $('e08-paper-callback').textContent=viewE08(linkedE08).story.previewComplete?
  'E08 PAPER callback: Milo compared two lower-model viewpoints. The real Steps remain unlit and the hill CLOSED.':
  'E08 PAPER comparison not yet made. Real Steps lights OFF; no official E08 unlock.';
 drawStepsRevisit();
 const back=$('e06-return'),fragment=linkedE06&&(linkedE04?
  (lantern?(encodeMemoryLantern(linkedE04,linkedE05,linkedE06,state,linkedE08)||
   encodeMemoryGardenShortcut(linkedE04,linkedE05,linkedE06,state)):
   encodeMemoryGardenShortcut(linkedE04,linkedE05,linkedE06,state)):
  encodeTransfer(linkedE06,state));
 $('e04-e05-context').hidden=!linkedE04;
 if(linkedE04)$('e04-e05-context').textContent=
  'E04 two sincere memories: UNKNOWN dates. E05 MOCK station question retained. Milo must test E07 himself; no canonical source, access, Chronicle or E08 unlock.';
 back.hidden=!fragment;
 if(fragment)back.href='../e06-scene/'+fragment;
 $('connector-world-note').textContent=(v.walkthrough.reviewed?
  'Milo walked and checked the revised PAPER route. No real route built.':
  v.connectorPaperRevised?'Revised PAPER proposal visible. No real route built.':'FIRST model needs testing.')+
  (v.earnedFinnResponse?' '+v.earnedFinnResponse:'');
 $('note').textContent=s.paperNote+(v.walkthrough.reviewed?
  ' PAPER WALK: BEFORE only a tested connector layout; NOW Milo checked a shared crossing and water edge on the synthetic route. No construction or historical proof.':'');
 $('parent').textContent='Optional parent cue: '+(s.parentCue||'Who else uses this space?');
 $('hook').textContent=v.walkthrough.reviewed?
  'Milo reached the PAPER Steps BASE. Lights remain OFF; E08 is NOT unlocked.':
  v.connectorPaperRevised?'Next: try walking the PAPER route to Lantern Steps BASE. Lights OFF.':'Lantern Steps not yet open.';
 draw(s.layout,state);
 for(const [key,,action] of allRows)document.querySelector('[data-key="'+key+'"]').disabled=!can(state,action);
 for(const el of document.querySelectorAll('[data-anchor]'))el.dataset.here=String(el.dataset.anchor===s.milo);
}
for(const key of ['first','now'])$('e06-world-'+key).addEventListener('click',()=>{
 gardenWorldView=key;render();
});
for(const b of document.querySelectorAll('[data-flow-channel]'))
 b.addEventListener('click',()=>{flowChannel=b.dataset.flowChannel;render();});
for(const b of document.querySelectorAll('[data-flow-phase]'))
 b.addEventListener('click',()=>{flowPhase=b.dataset.flowPhase;render();});
for(const key of ['first','second'])$('e08-revisit-'+key).addEventListener('click',()=>{
 stepsView=key;render();
});
render();
