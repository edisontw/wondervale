// E11 independent PAPER scene. Reuses the strict fictional reducer; never unlocks production.
import {START,BOUNDARY,TOKENS,USERS,EVIDENCE,SAFE_LINKS,
  fresh,dispatch,replay,projection} from '../engine/s01e11-authoring-prototype.mjs';
import {paperRevisit} from './revisit-model.mjs';
import {paperRoleWalk,dispatchRoleWalk} from './role-walk.mjs';
import {paperSharedUse,dispatchSharedUse} from './shared-use-followthrough.mjs';
import {paperWorldAtlasSources} from './world-atlas.mjs';
import {paperAtlasRepair,dispatchAtlasRepair} from './atlas-repair.mjs';
import {paperLoopVisual} from './loop-visual.mjs';
import {paperE11Story} from './story-reactions.mjs';
import {paperGardenRevisit} from './garden-revisit.mjs';
import {paperReturnRoute,WALK_LABELS} from './return-route.mjs';
import {paperTableRetest,dispatchTableRetest} from './map-room-retest.mjs';
import {paperCrossingRetest,dispatchCrossingRetest} from './crossing-retest.mjs';
import {paperReturnReflection} from './return-reflection.mjs';
import {paperReflectionWorld} from './reflection-world.mjs';
import {paperReflectionFollowUp} from './reflection-follow-up.mjs';
import {paperFollowUpMap,PAPER_CHECK_STOPS} from './follow-up-map.mjs';
import {paperNeedsRetest,dispatchNeedsRetest} from './needs-retest.mjs';
import {paperE10NeedsRevisit} from './e10-needs-revisit.mjs';
import {paperE10UseRevisit} from './e10-use-revisit.mjs';
import {paperHillTraceRevisit,PAPER_FUTURE_STOPS,freshFutureMarker,restoreFutureMarker,dispatchFutureMarker,paperFutureCheckDialogue,paperFutureMarkerChronicle} from './hill-trace-revisit.mjs';
import {inspectPaperRole} from './role-inspection.mjs';
import {PAPER_QUESTIONS,PAPER_CHECKS,draftPaperVerification} from './verification-plan.mjs';
import {view as viewE10} from '../e10-scene/unnamed-story-model.mjs';
import {encodeLoopTransfer,decodeLoopTransfer} from '../e10-scene/e10-e11-scene-transfer.mjs';
import {paperChronicle} from '../authoring-labs/e03-e11-paper-chronicle.mjs';
import {decodeE07Handoff} from './e07-direct-handoff.mjs';
import {decodeE05Handoff} from './e05-direct-handoff.mjs';
const $=id=>document.getElementById(id);
const titles={quiet:'Quiet seat',activity:'Activity area',access:'Access strip',
 quiet_reader:'Quiet reader',activity_group:'Activity group',
 e03_delivery:'E03 delivery',e06_drainage:'E06 water',e07_user_impact:'E07 shared use',
 e09_closure:'E09 closed hill',e10_needs:'E10 needs'};
const toolNames={walk:'Walk Milo',quiet:'Place quiet seat',activity:'Place activity area'};
const e05Earned=decodeE05Handoff(location.hash);
const e07Earned=e05Earned?null:decodeE07Handoff(location.hash);
const incoming=e05Earned||e07Earned?null:decodeLoopTransfer(location.hash);
if(e07Earned||e05Earned)history.replaceState(null,'',location.pathname+location.search);
const e05Status=document.getElementById('e05-earned-context');
if(e05Status)e05Status.textContent=e05Earned?
 'Milo tried a PAPER Map Room. The table now leaves a clear path. Nia asks: who else needs space? Finn asks: can we test another plan? Try the E11 layout below. PAPER only; no station access, real route, or official Chronicle.':
 'No child-checked E05 PAPER Map Room linked. A model is not real station permission.';
const e07Status=document.getElementById('e07-earned-context');
if(e07Status)e07Status.textContent=e07Earned?
 'Milo checked Finn’s revised PAPER crossing for another traveler and water. Nia asks: who needs quiet here? Finn asks: who needs room? Try a new E11 plan below. This is not a real route, permission, official Chronicle or E11 unlock.':
 'No E07 child-checked PAPER crossing linked. Finn’s proposal is not evidence of a built route.';
const linkedE10=incoming?.e10||null,upstream=incoming?.upstream||null;
const linkedQuestionTrial=incoming?.questionTrial||null;
const linkedUseTrial=incoming?.useTrial||null;
let state=incoming?.e11||fresh(),tool='walk',begun=!!(incoming?.e11?.history.length||incoming?.markerTrial?.history.length),
 screen='trial',revisitFocus='quiet_reader',roleCell=null,mapView='now';
let selectedUnknown=null,draftChecks={},planFeedback='',returnSteps=[],
 reflectionChoices={},reflectionFocus=null,followUpQuestion=null,followUpAction=null,
 followUpStop=null;
let markerTrial=incoming?.markerTrial||freshFutureMarker();
let roleWalkHistory=[];
let sharedUseHistory=[];
let tableRetestHistory=[];
let crossingRetestHistory=[];
let needsRetestHistory=[];
let atlasStage='now',atlasFocus='garden',atlasRepairHistory=[];
const returnModelLines={
 e05:'Nia: You moved the table and left a way through. Can both visitors get to their spots here?',
 e07:'Finn: We left room for a traveler and for water. Where can both visitors get through here?',
 e10:'Nia: You made two spots. Finn: Let’s see if one person can read while the other group plays.'
};
const returnModelButtons=[...$('return-models').querySelectorAll('button')];
let selectedReturnModel=null;
function paperTransferFragment(){
 return linkedE10&&encodeLoopTransfer(linkedE10,state,upstream,linkedQuestionTrial,
  paperHillTraceRevisit(linkedE10,upstream,linkedQuestionTrial)?markerTrial:null,
  paperE10UseRevisit(linkedE10,linkedUseTrial)?linkedUseTrial:null);
}
function replaceEntryFragment(){
 const fragment=paperTransferFragment();
 history.replaceState(null,'',location.pathname+location.search+(fragment||''));
}
function showReturnModel(id){
 selectedReturnModel=id;
 for(const button of returnModelButtons)
  button.setAttribute('aria-pressed',String(button.dataset.returnModel===id));
 const line=$('return-model-line');
 const dialogue=returnModelLines[id]||'';
 if(line.textContent!==dialogue)line.textContent=dialogue;
}
for(const button of returnModelButtons)
 button.addEventListener('click',()=>{
  if(!button.hidden)showReturnModel(button.dataset.returnModel);
 });
function clearPlan(){selectedUnknown=null;draftChecks={};planFeedback='';}
function clearReflection(){reflectionChoices={};reflectionFocus=null;followUpQuestion=null;followUpAction=null;followUpStop=null;}
const adjacent=(a,b)=>{const [r,c]=a.split(',').map(Number),[s,d]=b.split(',').map(Number);return Math.abs(r-s)+Math.abs(c-d)===1;};
const validCell=x=>/^[0-2],[0-3]$/.test(x)&&!BOUNDARY.includes(x);
let keyboardFocusRequest=null;
document.addEventListener('click',event=>{
 if(event.detail!==0)return;
 const source=event.target instanceof Element?event.target.closest('button'):null;
 if(!source)return;
 const container=source.parentElement;
 const siblings=[...(container?.querySelectorAll('button')||[])];
 const all=[...document.querySelectorAll('button')];
 const request={source,container,containerId:container?.id||'',
  key:source.dataset.focusKey||source.id||source.getAttribute('aria-label')||source.textContent.trim(),
  siblingIndex:siblings.indexOf(source),globalIndex:all.indexOf(source)};
 keyboardFocusRequest=request;
 setTimeout(()=>{if(keyboardFocusRequest===request)keyboardFocusRequest=null;},0);
},true);
function restoreKeyboardFocus(){
 const request=keyboardFocusRequest;keyboardFocusRequest=null;
 if(!request)return;
 const enabled=button=>!button.disabled&&button.getClientRects().length>0;
 const keyOf=button=>button.dataset.focusKey||button.id||
  button.getAttribute('aria-label')||button.textContent.trim();
 const container=request.container.isConnected?request.container:
  (request.containerId?$(request.containerId):null);
 const local=[...(container?.querySelectorAll('button')||[])];
 const same=local.find(button=>keyOf(button)===request.key);
 const localNext=local.slice(Math.max(0,request.siblingIndex+1)).find(enabled);
 const localPrevious=local.slice(0,Math.max(0,request.siblingIndex)).reverse().find(enabled);
 const localFallback=request.containerId==='citation-controls'?
  localNext||localPrevious||local.find(enabled):
  localNext||local.find(enabled);
 if(!(same&&enabled(same))&&request.key==='Save tested trial'&&state.trials.length===1){
  const selectedTool=[...$('tools').querySelectorAll('button')].find(button=>
   keyOf(button)===toolNames[tool]&&enabled(button));
  if(selectedTool){selectedTool.focus();return;}
 }
 const global=[...document.querySelectorAll('button')];
 const globalNext=global.slice(Math.max(0,request.globalIndex+1)).find(enabled)||
  global.find(enabled);
 (same&&enabled(same)?same:localFallback||globalNext)?.focus();
}
function clearDependentPaperViews(){
 needsRetestHistory=[];
 returnSteps=[];tableRetestHistory=[];crossingRetestHistory=[];clearReflection();markerTrial=freshFutureMarker();
 roleWalkHistory=[];sharedUseHistory=[];atlasRepairHistory=[];atlasStage='now';atlasFocus='garden';
}
function act(action){
 const previousCitation=state.citation;
 clearDependentPaperViews();state=dispatch(state,action);render();
 // Reveal the optional cue after a child chooses it without scrolling its replacement focus away.
 if(action.type==='cite-earlier'&&state.citation&&state.citation!==previousCitation)
  $('citation-rationale-prompt').scrollIntoView({block:'nearest',inline:'nearest'});
}
function undoModelAction(){
 if(!state.history.length)return;
 // Reconstruct prior state from valid child actions, not by editing derived flags.
 const prior=replay(state.history.slice(0,-1));
 if(!prior)return;
 clearDependentPaperViews();state=prior;render();
}
function button(host,name,handler,disabled=false,pressed=false){
 const b=document.createElement('button');b.type='button';b.textContent=name;b.disabled=disabled;
 b.dataset.focusKey=name;
 if(pressed)b.setAttribute('aria-pressed','true');
 b.addEventListener('click',handler);host.append(b);return b;
}
function controls(){
 const host=$('tools');host.replaceChildren();
 for(const [id,name] of Object.entries(toolNames))
  button(host,name,()=>{tool=id;render();},false,tool===id);
 $('access').disabled=state.layout.access.length>0;
 $('lift-quiet').disabled=!state.layout.quiet.length;
 $('lift-activity').disabled=!state.layout.activity.length;
}
function board(){
 const host=$('grid');host.replaceChildren();
 for(let r=0;r<3;r++)for(let c=0;c<4;c++){
  const cell=r+','+c,blocked=BOUNDARY.includes(cell);
  const quiet=state.layout.quiet.includes(cell),activity=state.layout.activity.includes(cell);
  const access=state.layout.access.includes(cell),milo=state.position===cell;
  const b=document.createElement('button');b.type='button';b.className='cell';
  b.dataset.focusKey='Cell '+cell;
  if(blocked)b.classList.add('boundary');
  if(quiet)b.classList.add('quiet');if(activity)b.classList.add('activity');
  if(access)b.classList.add('access');if(milo)b.classList.add('milo');
  b.setAttribute('aria-label','Cell '+cell);
  const name=document.createElement('span');name.textContent=cell;
  const details=document.createElement('small');
  details.textContent=[blocked?'BOUNDARY':'',milo?'Milo':'',quiet?'Quiet':'',activity?'Activity':'',access?'Access':''].filter(Boolean).join(' · ')||'Open';
  b.append(name,details);
  if(tool==='walk'){
   b.disabled=blocked||!adjacent(state.position,cell);
   b.addEventListener('click',()=>act({type:'move-milo',to:cell}));
  }else{
   b.disabled=!validCell(cell)||[START,'1,3'].includes(cell)||
    (tool==='quiet'&&activity)||(tool==='activity'&&quiet)||
    state.layout[tool].includes(cell);
   b.addEventListener('click',()=>act({type:'place',tokenId:tool,cells:[cell]}));
  }
  host.append(b);
 }
 $('position').textContent='Milo at '+state.position+' · selected tool: '+toolNames[tool]+
  ' · safe stops at occupied cells: '+state.blockedAttempts+'.';
 $('feedback').textContent=state.feedback.replace(/\bCommon\b/g,'the unnamed place');
}
function tests(){
 const host=$('tests');host.replaceChildren();
 for(const id of USERS)button(host,'Test '+titles[id],
  ()=>act({type:'test-user',userId:id}),Object.hasOwn(state.tests,id));
 const result=$('test-results');
 result.textContent=USERS.map(id=>titles[id]+': '+(!Object.hasOwn(state.tests,id)?'not tested':
  (state.tests[id].passed?'PASS':'RETRY')+' — '+state.tests[id].reason)).join(' | ');
 $('parent-cue').hidden=!Object.values(state.tests).some(t=>!t.passed)&&state.blockedAttempts===0;
 const trialHost=$('trial-controls');trialHost.replaceChildren();
 button(trialHost,'Save tested trial',()=>act({type:'snapshot-trial'}),
  !USERS.every(id=>Object.hasOwn(state.tests,id))||
  state.trials.some(t=>t.revision===state.revision));
 const cards=$('trials');cards.replaceChildren();
 for(const t of state.trials){
  const div=document.createElement('div');div.className='trial';
  const title=document.createElement('strong');title.textContent=t.id+' · revision '+t.revision;
  const detail=document.createElement('p');
  detail.textContent='Quiet '+(t.layout.quiet[0]||'none')+', activity '+(t.layout.activity[0]||'none')+
   ' · reader '+(t.tests.quiet_reader?.passed?'PASS':'RETRY')+
   ', group '+(t.tests.activity_group?.passed?'PASS':'RETRY');
  div.append(title,detail);cards.append(div);
 }
}
function comparison(){
 const host=$('compare-controls');host.replaceChildren();
 const first=state.trials[0],last=state.trials[state.trials.length-1];
 button(host,'Compare FIRST and NOW',()=>act({type:'compare-trials',first:first.id,second:last.id}),
  !first||!last||first===last||!!state.comparison);
 $('comparison').textContent=state.comparison?
  'FIRST '+state.comparison.first+' → NOW '+state.comparison.second+
  '. '+state.comparison.limitation:
  'Change a piece, retest both users, save a second trial, then compare.';
 const refs=$('citation-controls');refs.replaceChildren();
 for(const id of EVIDENCE)button(refs,'Recall '+titles[id],()=>act({type:'cite-earlier',discoveryId:id}),
  state.citation===id,state.citation===id);
 $('citation').textContent=state.citation?
  'SYNTHETIC earlier-discovery label: '+titles[state.citation]+'. No verified source or canonical E10 handoff.':
  'No earlier model clue selected.';
 $('citation-rationale-prompt').hidden=!state.citation;
 $('jump-to-loop-check').hidden=!state.citation;
}
function loopHints(){
 if(state.history.at(-1)?.type!=='check-loop'||state.loopChecked)return [];
 const counts={};
 for(const id of state.loopEdges)for(const node of SAFE_LINKS[id])counts[node]=(counts[node]||0)+1;
 const labels={square:'Square',market:'Market',common:'Unnamed place',garden:'Garden',map_room:'Map Room'};
 return Object.entries(counts).filter(([,count])=>count!==2).map(([id,count])=>({id,label:labels[id],count}));
}
function map(){
 const host=$('map');host.replaceChildren();
 for(const [id,nodes] of Object.entries(SAFE_LINKS)){
  const chosen=state.loopEdges.includes(id);
  button(host,(chosen?'Remove link: ':'Add link: ')+nodes.map(x=>x==='common'?'unnamed place':x).join(' ↔ '),
   ()=>act({type:chosen?'remove-loop-edge':'add-loop-edge',edgeId:id}),false,chosen);
 }
 $('check-loop').disabled=state.loopChecked;
 $('loop-status').textContent='Chosen links: '+(state.loopEdges.join(', ')||'none')+
  '. Connected current cycle: '+(state.loopChecked?'YES — FICTIONAL ONLY':'not established')+
  '. Historic hill remains CLOSED.'+(loopHints().length?
  ' PAPER check — connections at '+loopHints().map(x=>x.label+': '+x.count).join(', ')+'. A loop needs two at each used stop.':'');
}

const SVG_NS='http://www.w3.org/2000/svg';
function svgPart(tag,attributes,text=null){
 const el=document.createElementNS(SVG_NS,tag);
 for(const [key,value] of Object.entries(attributes))el.setAttribute(key,String(value));
 if(text!==null)el.textContent=text;
 return el;
}
function drawPaperLoop(){
 const model=paperLoopVisual(state),svg=$('loop-visual');
 svg.replaceChildren();
 if(!model)return;
 const now=mapView==='now',shown=now?model.selectedCount:0;
 svg.dataset.view=mapView;
 svg.dataset.selectedCount=String(shown);
 svg.dataset.connected=String(now&&model.loopChecked);
 svg.dataset.reviewed=String(now&&model.reviewed);
 svg.setAttribute('aria-label',(now?'NOW':'FIRST')+' fictional PAPER map with '+shown+
  ' chosen model links. North Hill CLOSED; unnamed place NOT OPEN.');
 const nodes=Object.fromEntries(model.nodes.map(n=>[n.id,n]));
 for(const edge of model.edges){
  const a=nodes[edge.from],b=nodes[edge.to],selected=now&&edge.selected;
  const line=svgPart('line',{x1:a.x,y1:a.y,x2:b.x,y2:b.y,
   stroke:selected?'#246c58':'#b9c7bc','stroke-width':selected?5:2,
   'stroke-linecap':'round','stroke-dasharray':selected?'none':'4 7',
   'data-edge':edge.id,'data-selected':selected});
  svg.append(line);
 }
 for(const node of model.nodes){
  const hint=now&&loopHints().find(x=>x.id===node.id);
  svg.append(svgPart('circle',{cx:node.x,cy:node.y,r:16,
   fill:hint?'#ffe1a8':'#e6ede6',stroke:hint?'#a45a12':'#466d61','stroke-width':hint?4:2,'data-connections':hint?.count??''}));
  if(hint)svg.append(svgPart('text',{x:node.x,y:node.y+4,'text-anchor':'middle','font-size':12,'font-weight':'bold',fill:'#703b08','data-loop-hint':node.id},String(hint.count)));
  const label=node.label==='Unnamed place'?'Unnamed place':node.label;
  svg.append(svgPart('text',{x:node.x,y:node.y+29,'text-anchor':'middle',
   'font-size':12,fill:'#253f37'},label));
 }
 svg.append(svgPart('rect',{x:326,y:155,width:88,height:68,rx:7,
  fill:'#eee5df',stroke:'#925b52','stroke-width':2}));
 svg.append(svgPart('line',{x1:335,y1:164,x2:405,y2:213,stroke:'#925b52','stroke-width':3}));
 svg.append(svgPart('line',{x1:405,y1:164,x2:335,y2:213,stroke:'#925b52','stroke-width':3}));
 svg.append(svgPart('text',{x:370,y:180,'text-anchor':'middle',
  'font-size':11,'font-weight':'bold',fill:'#5b3029'},'North Hill'));
 svg.append(svgPart('text',{x:370,y:199,'text-anchor':'middle',
  'font-size':12,'font-weight':'bold',fill:'#5b3029'},'CLOSED'));
 $('loop-first').setAttribute('aria-pressed',String(!now));
 $('loop-now').setAttribute('aria-pressed',String(now));
 $('loop-visual-status').textContent=(now?'NOW: '+shown+' child-chosen PAPER links. ':
  'FIRST: no child-chosen links yet. ')+
  (now&&model.loopChecked?'Connected fictional cycle; ':'Cycle not proven in this view; ')+
  (now&&model.reviewed?'Milo reviewed this model. ':'Milo can revise and check again. ')+
  'Dashed links are unchosen candidates, not real paths. North Hill CLOSED; unnamed place NOT OPEN.';
}

function review(){
 const host=$('review-controls');host.replaceChildren();
 button(host,'Review NONCANONICAL finale',event=>{
  act({type:'review-preview'});
  if(event.isTrusted&&event.detail===0)
   window.parent.postMessage({type:'wondervale-alpha-keyboard-review-complete'},location.origin);
 },
  state.reviewed||!state.comparison||!state.citation||!state.loopChecked||
  !USERS.every(id=>state.tests[id]?.passed));
 const p=projection(state);
 $('chronicle').textContent='AUTHORING ONLY · '+(state.reviewed?'model review recorded':'model review pending')+
  ' · old map: '+p.oldMapStatus+' · new map: '+p.currentMapStatus+
  ' · canonical events: '+p.canonicalEvents.length+'; unlocks: '+p.unlocks.length+
  '; historical claims: '+p.historicalClaims.length+'; finished: '+p.finished+'.';
 $('hook').hidden=!state.reviewed;
 $('hook').textContent=state.reviewed?
  'Milo: "We changed it because both people matter." What real evidence and permissions are still missing? The unnamed place is NOT OPEN; Season 1 is NOT COMPLETE.':'';
}

function miniBoard(host,trial,focus,stage){
 host.replaceChildren();
 host.setAttribute('aria-label',stage+' fictional paper board for '+titles[focus]);
 for(let r=0;r<3;r++)for(let c=0;c<4;c++){
  const cell=r+','+c,quiet=trial.layout.quiet.includes(cell),
   activity=trial.layout.activity.includes(cell),
   access=trial.layout.access.includes(cell),closed=BOUNDARY.includes(cell);
  const mark=document.createElement(stage==='FIRST'?'button':'span');mark.className='mini-cell';
  if(stage==='FIRST'){
   mark.type='button';mark.dataset.cell=cell;
   mark.setAttribute('aria-label','Inspect FIRST cell '+cell);
   mark.addEventListener('click',()=>{
    if(roleCell!==cell)clearPlan();
    roleCell=cell;worldRevisit();
    const next=[...$('revisit-first').querySelectorAll('button')].find(b=>b.dataset.cell===cell);
    next?.focus();
   });
  }
  if(closed)mark.classList.add('mini-closed');
  if(access)mark.classList.add('mini-access');
  if(quiet)mark.classList.add('mini-quiet');
  if(activity)mark.classList.add('mini-activity');
  if((focus==='quiet_reader'&&quiet)||(focus==='activity_group'&&activity))
   mark.classList.add('mini-focus');
  mark.textContent=closed?'CLOSED':quiet?'Quiet':activity?'Activity':access?'Way':'·';
  mark.setAttribute('aria-label',stage==='FIRST'?'Inspect FIRST cell '+cell:
   cell+': '+(closed?'closed boundary':quiet?'quiet seat':
   activity?'activity area':access?'access strip':'empty paper cell'));
  host.append(mark);
 }
}
function visitorWalk(){
 const model=paperRoleWalk(state,roleWalkHistory),panel=$('visitor-walk');
 panel.hidden=!model;
 if(!model){worldAtlas();return;}
 const choices=$('visitor-walk-choices');choices.replaceChildren();
 for(const [stage,role,label] of [
  ['first','quiet_reader','FIRST · quiet reader'],
  ['first','activity_group','FIRST · activity group'],
  ['now','quiet_reader','NOW · quiet reader'],
  ['now','activity_group','NOW · activity group']
 ]){
  button(choices,'Walk '+label,()=>{
   roleWalkHistory=dispatchRoleWalk(state,roleWalkHistory,{type:'choose',stage,role});
   sharedUseHistory=[];atlasRepairHistory=[];visitorWalk();
  },false,model.stage===stage&&model.role===role);
 }
 const board=$('visitor-walk-board');board.replaceChildren();
 board.dataset.stage=model.stage||'none';
 board.dataset.role=model.role||'none';
 board.dataset.position=model.position;
 const layout=model.stage?model.boards[model.stage]:null;
 for(let r=0;r<3;r++)for(let c=0;c<4;c++){
  const cell=r+','+c,closed=BOUNDARY.includes(cell),
   quiet=!!layout?.quiet.includes(cell),activity=!!layout?.activity.includes(cell),
   here=model.stage&&model.position===cell;
  const checked=model.stage&&model.role&&model.visits[model.stage+':'+model.role];
  const target=model.role==='quiet_reader'?'quiet':'activity';
  const isTarget=!!checked&&!!layout?.[target].includes(cell);
  const b=document.createElement('button');b.type='button';b.className='mini-cell';
  b.dataset.checked=isTarget?(checked.passed?'pass':'retry'):'none';
  if(closed)b.classList.add('mini-closed');
  if(quiet)b.classList.add('mini-quiet');
  if(activity)b.classList.add('mini-activity');
  if(here)b.classList.add('mini-focus');
  // Show only steps earned in this visitor's current reversible PAPER walk.
  const visitIndex=model.trail.lastIndexOf(cell);
  b.dataset.trail=String(visitIndex>=0);
  b.textContent=(here?'Visitor · ':'')+(quiet?'Quiet':activity?'Group':closed?'CLOSED':cell)+
   (visitIndex>=0?' · step '+visitIndex:'')+
   (isTarget?(checked.passed?' · PAPER checked':' · PAPER retry'):'');
  b.setAttribute('aria-label','Walk visitor to '+cell);
  b.disabled=!model.stage||closed||!adjacent(model.position,cell);
  b.addEventListener('click',()=>{
   roleWalkHistory=dispatchRoleWalk(state,roleWalkHistory,{type:'step',to:cell});
   sharedUseHistory=[];visitorWalk();
  });
  board.append(b);
 }
 $('visitor-walk-position').textContent=model.stage?
  model.stage.toUpperCase()+' · '+titles[model.role]+' at '+model.position+
  ' · '+model.steps+' steps · '+model.blocked+' safe blocked tries.':
  'Choose a visitor to start at the model entrance.';
 const selectedCheck=model.stage&&model.role&&model.visits[model.stage+':'+model.role];
 $('visitor-walk-feedback').textContent=model.feedback+(selectedCheck?
  (selectedCheck.passed?
   ' Nia: I can see this PAPER visitor reached the place. Milo, can we check another need?':
   ' Finn: This PAPER route needs another try. Milo, retrace and change the model.'):'');
 const controls=$('visitor-walk-controls');controls.replaceChildren();
 button(controls,'Retrace one visitor step',()=>{
  roleWalkHistory=dispatchRoleWalk(state,roleWalkHistory,{type:'retrace'});
  sharedUseHistory=[];visitorWalk();
 },!model.stage||model.trail.length<2);
 button(controls,'Check visitor at place',()=>{
  roleWalkHistory=dispatchRoleWalk(state,roleWalkHistory,{type:'check'});
  sharedUseHistory=[];visitorWalk();
 },!model.stage||model.steps<1);
 // Withdraw only the most recent check; replay restores all earlier visitor evidence.
 button(controls,'Undo last visitor check',()=>{
  if(roleWalkHistory.at(-1)?.type!=='check')return;
  roleWalkHistory=roleWalkHistory.slice(0,-1);
  sharedUseHistory=[];visitorWalk();
 },roleWalkHistory.at(-1)?.type!=='check');
 button(controls,'Restart visitor rehearsal',()=>{roleWalkHistory=[];sharedUseHistory=[];visitorWalk();},!roleWalkHistory.length);
 $('visitor-walk-results').textContent=['first','now'].flatMap(stage=>
  USERS.map(role=>{
   const result=model.visits[stage+':'+role];
   return stage.toUpperCase()+' '+titles[role]+': '+(result?
    (result.passed?'PASS':'RETRY')+' after '+result.steps+' child steps':'not walked');
  })).join(' | ');
 $('visitor-walk-chronicle').textContent=model.chronicle;
 sharedUseView();
}

function sharedUseView(){
 const model=paperSharedUse(state,roleWalkHistory,upstream,sharedUseHistory);
 const panel=$('shared-use');panel.hidden=!model;
 if(!model){worldAtlas();return;}
 const choices=$('shared-use-choices');choices.replaceChildren();
 const choose=(phase,channel)=>{
  sharedUseHistory=dispatchSharedUse(state,roleWalkHistory,upstream,sharedUseHistory,
   {type:'choose',phase,channel});
  atlasRepairHistory=[];sharedUseView();
 };
 for(const phase of ['first','now'])
  button(choices,phase.toUpperCase()+' connector',()=>choose(phase,model.channel),
   false,model.phase===phase);
 for(const channel of ['blocked','open'])
  button(choices,channel.toUpperCase()+' PAPER water channel',
   ()=>choose(model.phase,channel),false,model.channel===channel);
 const grid=$('shared-use-grid');grid.replaceChildren();
 const C=new Set(model.selected.footprint),P=new Set(model.selected.residentPath),
  W=new Set(model.selected.waterPath);
 for(let y=0;y<7;y++)for(let x=0;x<8;x++){
  const id=x+','+y,c=C.has(id),p=P.has(id),w=W.has(id);
  const tile=document.createElement('span');tile.className='paper-flow-cell';
  tile.dataset.conflict=String(c&&(p||w));
  tile.textContent=c&&(p||w)?'X':c?'C':p?'P':w?'W':'·';
  grid.append(tile);
 }
 grid.setAttribute('aria-label',model.phase.toUpperCase()+' independent PAPER connector: '+
  model.selected.overlap.length+' overlap cells; E06 rain '+model.channel+
  ' '+model.selected.catchment+' of 3 model marks.');
 $('shared-use-observation').textContent=
  'E06 RAIN '+model.channel.toUpperCase()+': '+model.selected.catchment+
  '/3 model marks. E07 '+model.phase.toUpperCase()+': '+
  model.selected.overlap.length+' connector overlap cells. E11 quiet visitor '+
  (model.visitors[model.phase+':quiet_reader'].passed?'PASS':'RETRY')+
  ', group '+(model.visitors[model.phase+':activity_group'].passed?'PASS':'RETRY')+
  '. These are separate PAPER models, not measured connected places.';
 const controls=$('shared-use-controls');controls.replaceChildren();
 button(controls,'Record '+model.phase.toUpperCase()+' PAPER check',()=>{
  sharedUseHistory=dispatchSharedUse(state,roleWalkHistory,upstream,sharedUseHistory,
   {type:'record'});sharedUseView();
 },model.phase==='first'?!!model.first:!model.first||!!model.now);
 button(controls,'Compare shared-use PAPER changes',()=>{
  sharedUseHistory=dispatchSharedUse(state,roleWalkHistory,upstream,sharedUseHistory,
   {type:'compare'});sharedUseView();
 },!model.first||!model.now||model.compared);
 button(controls,'Revise NOW shared-use PAPER check',()=>{
  sharedUseHistory=dispatchSharedUse(state,roleWalkHistory,upstream,sharedUseHistory,
   {type:'revise-now'});sharedUseView();
 },!model.compared);
 button(controls,'Restart shared-use PAPER checks',()=>{
  sharedUseHistory=[];sharedUseView();
 },!sharedUseHistory.length);
 $('shared-use-first').textContent=model.first?
  'FIRST: '+model.first.catchment+'/3 rain marks; '+
  model.first.overlaps+' connector overlaps; quiet '+
  (model.first.quietPass?'PASS':'RETRY')+', group '+
  (model.first.groupPass?'PASS':'RETRY')+'.':
  'FIRST: no child-recorded shared-use check.';
 $('shared-use-now').textContent=model.now?
  'NOW: '+model.now.catchment+'/3 rain marks; '+
  model.now.overlaps+' connector overlaps; quiet '+
  (model.now.quietPass?'PASS':'RETRY')+', group '+
  (model.now.groupPass?'PASS':'RETRY')+'.':
  'NOW: choose NOW and record a second check.';
 $('shared-use-note').textContent=model.chronicle;
 worldAtlas();
}


function worldAtlas(){
 const sourceView=paperWorldAtlasSources(state,roleWalkHistory,upstream,sharedUseHistory,
  linkedE10,linkedUseTrial,e05Earned,e07Earned),model=sourceView.atlas;
 // Carry only replay-verified models into the opening of the current trial.
 const returns=sourceView.partial.map(source=>source.id).filter(id=>Object.hasOwn(returnModelLines,id));
 for(const button of returnModelButtons)
  button.hidden=!returns.includes(button.dataset.returnModel);
 $('return-models').hidden=!returns.length;
 if(!returns.includes(selectedReturnModel))
  showReturnModel(returns.includes('e10')?'e10':returns[0]??null);
 const panel=$('world-atlas');panel.hidden=!model;
 $('world-atlas-source-panel').hidden=!sourceView.visible;
 const sourceList=$('world-atlas-sources');sourceList.replaceChildren();
 for(const source of sourceView.sources){
  const row=document.createElement('p');row.className='status';
  row.dataset.source=source.id;row.dataset.status=source.status;
  row.textContent=source.label+': '+source.status+' PAPER replay. '+source.note;
  sourceList.append(row);
 }
 $('world-atlas-partial').textContent=sourceView.partialChronicle;
 // Earlier PAPER changes follow strict replay; raw completion flags cannot
 // turn an unverified source into an earned visual change.
 const echoHost=$('world-atlas-echo');echoHost.replaceChildren();
 for(const echo of sourceView.echoes){
  const card=document.createElement('div');card.className='world-echo-card';
  card.dataset.echoSource=echo.id;card.dataset.status=echo.status;
  const heading=document.createElement('strong');
  heading.textContent=echo.label+' · '+(echo.changed?'PAPER CHANGED':'NOT CHECKED');
  const first=document.createElement('p');first.textContent=echo.first;
  const now=document.createElement('p');now.textContent=echo.now;
  card.append(heading,first,now);echoHost.append(card);
 }
 for(const id of ['world-atlas-stages','world-atlas-places',
  'world-atlas-observation','world-atlas-chronicle'])$(id).hidden=!model;
 const existingRepair=$('world-atlas-repair');
 if(existingRepair)existingRepair.hidden=!model;
 if(!model){
  atlasRepairHistory=[];
  if(existingRepair)existingRepair.replaceChildren();
  return;
 }
 const stages=$('world-atlas-stages');stages.replaceChildren();
 for(const phase of ['first','now'])
  button(stages,'Show '+phase.toUpperCase()+' three-place PAPER world',
   ()=>{atlasStage=phase;worldAtlas();},false,atlasStage===phase);
 const places=$('world-atlas-places');places.replaceChildren();
 places.dataset.stage=atlasStage;
 for(const item of model.boards[atlasStage]){
  const b=button(places,'Inspect '+item.label+' PAPER change',
   ()=>{atlasFocus=item.id;worldAtlas();},false,atlasFocus===item.id);
  b.className='atlas-place';b.setAttribute('aria-label','Inspect '+item.label+' PAPER change');
  b.dataset.place=item.id;
  b.dataset.mark=item.mark;b.dataset.selected=String(atlasFocus===item.id);
  const label=document.createElement('small');label.textContent=item.title;
  b.append(label);
 }
 const focused=model.boards[atlasStage].find(p=>p.id===atlasFocus);
 $('world-atlas-observation').textContent=
  atlasStage.toUpperCase()+' · '+focused.label+'. '+focused.detail+
  ' Milo can switch the view or inspect another PAPER place.';
 $('world-atlas-chronicle').textContent=model.chronicle;

 const repair=paperAtlasRepair(state,roleWalkHistory,upstream,sharedUseHistory,
  linkedE10,linkedUseTrial,atlasRepairHistory);
 const host=$('world-atlas-repair')||document.createElement('div');
 if(!host.id){host.id='world-atlas-repair';panel.append(host);}
 host.replaceChildren();
 if(repair){
  const note=document.createElement('p');note.setAttribute('aria-live','polite');
  note.textContent=repair.feedback+(repair.chronicle?' '+repair.chronicle:'');
  host.append(note);
  const apply=action=>{
   atlasRepairHistory=dispatchAtlasRepair(state,roleWalkHistory,upstream,sharedUseHistory,
    linkedE10,linkedUseTrial,atlasRepairHistory,action);worldAtlas();
  };
  if(!repair.checked)for(const place of repair.places)for(const phase of ['first','now'])
   button(host,'Place '+phase.toUpperCase()+' '+place.label+' model claim',
    ()=>apply({type:'place',place:place.id,phase}),false,
    repair.place===place.id&&repair.phase===phase);
  button(host,'Test PAPER atlas claim',()=>apply({type:'test'}),!repair.place||repair.checked);
  button(host,'Undo PAPER atlas repair',()=>{
   atlasRepairHistory=atlasRepairHistory.slice(0,-1);worldAtlas();
  },!atlasRepairHistory.length);
  button(host,'Restart PAPER atlas repair',()=>{atlasRepairHistory=[];worldAtlas();},
   !atlasRepairHistory.length);
  if(repair.visibleClaim){
   const changed=document.createElement('p');changed.dataset.atlasRepair='changed';
   changed.textContent='CHANGED PAPER NOTE: '+repair.visibleClaim.label+
    ' — '+repair.visibleClaim.title+'. '+repair.visibleClaim.detail;
   host.append(changed);
  }
 }

}

function verificationPlan(){
 const inspection=roleCell?inspectPaperRole(state,revisitFocus,roleCell):null;
 const host=$('verification-plan');host.hidden=!inspection?.found;
 if(!inspection?.found)return;
 const questions=$('unknown-cards');questions.replaceChildren();
 for(const q of PAPER_QUESTIONS)
  button(questions,'Unknown: '+q.label,()=>{
   selectedUnknown=q.id;planFeedback='Choose a future check station for this question.';verificationPlan();
  },false,selectedUnknown===q.id);
 const stations=$('check-stations');stations.replaceChildren();
 for(const check of PAPER_CHECKS)
  button(stations,check.label,()=>{
   const result=draftPaperVerification(state,revisitFocus,roleCell,selectedUnknown,check.id);
   if(!result)return;
   planFeedback=result.feedback;
   if(result.matched)draftChecks[selectedUnknown]=result.draft;
   verificationPlan();
  },!selectedUnknown);
 $('plan-feedback').textContent=planFeedback||
  'Milo: "Which question should we plan to check outside this paper model?"';
 const cards=$('draft-checks');cards.replaceChildren();
 for(const q of PAPER_QUESTIONS){
  const line=document.createElement('p');
  line.textContent=draftChecks[q.id]||q.label+' — still needs a plan';
  cards.append(line);
 }
 $('plan-finish').textContent=PAPER_QUESTIONS.every(q=>draftChecks[q.id])?
  'Three future checks drafted, ZERO performed. Nia: "We must ask, inspect and get permission before anyone opens this place."':
  'A plan is not real testimony, an inspection, permission or a completed season.';
}
function worldRevisit(){
 const model=paperRevisit(state,revisitFocus);
 $('revisit').hidden=!model;
 if(!model){roleCell=null;clearPlan();return;}
 const choices=$('revisit-focus');choices.replaceChildren();
 for(const [id,name] of [['quiet_reader','Trace quiet reader'],['activity_group','Trace activity group']])
  button(choices,name,()=>{revisitFocus=id;roleCell=null;clearPlan();worldRevisit();restoreKeyboardFocus();},false,revisitFocus===id);
 miniBoard($('revisit-first'),model.first,revisitFocus,'FIRST');
 miniBoard($('revisit-now'),model.now,revisitFocus,'NOW');
 $('revisit-first-result').textContent='FIRST '+titles[revisitFocus]+': '+
  (model.firstPass?'PASS':'RETRY')+' — '+model.first.tests[revisitFocus].reason;
 $('revisit-now-result').textContent='NOW '+titles[revisitFocus]+': '+
  (model.nowPass?'PASS':'RETRY')+' — '+model.now.tests[revisitFocus].reason;
 const inspected=roleCell?inspectPaperRole(state,revisitFocus,roleCell):null;
 $('role-response').textContent=inspected?.response||'Milo: "Choose a FIRST piece to inspect."';
 $('role-dialogue').textContent=inspected?.found?inspected.finn+' '+inspected.nia:'';
 $('role-next').textContent=inspected?.found?inspected.nextQuestion:
  'The model is not a real consultation. We can try again.';
 verificationPlan();
 $('revisit-world').textContent=model.reviewed?
  'PAPER revisit: '+model.links.join(' | ')+
  '. Recalled synthetic label: '+(titles[model.recalled]||'none')+
  '. North Hill CLOSED; unnamed place NOT OPEN; no actual access, Chronicle or season completion.':
  'Both boards come from Milo\'s saved model trials. The new loop is not yet reviewed; no real place is open.';
}

function returnRoute(){
 const model=paperReturnRoute(state,returnSteps,upstream);
 const panel=$('return-route');panel.hidden=!model;
 if(!model)return;
 $('return-route-position').textContent='Milo at '+WALK_LABELS[model.at]+
  ' · visited: '+(model.visited.map(id=>WALK_LABELS[id]).join(' + ')||'none')+
  ' · returned with both stops: '+(model.complete?'YES, PAPER ONLY':'not yet')+'.';
 const map=$('return-route-map');map.replaceChildren();
 for(const id of ['square','market','garden','map_room','connector']){
  const stop=document.createElement('div');stop.className='route-stop';
  stop.dataset.place=id;stop.dataset.here=String(model.at===id);
  stop.dataset.visited=String(model.visited.includes(id));
  stop.textContent=(model.at===id?'Milo here · ':'')+WALK_LABELS[id];
  map.append(stop);
 }
 $('return-route-trail').textContent='Milo walked: '+model.trail.map(id=>WALK_LABELS[id]).join(' → ')+
  '. This is a paper sketch, not a verified public path.';
 $('return-route-feedback').textContent=model.feedback;
 $('return-route-garden').textContent=model.gardenNote||
  'Garden stop not visited. No earlier growth is claimed.';
 $('return-route-station').textContent=model.stationNote||
  'Map Room stop not visited. No earlier room change is claimed.';
 $('return-route-feedback').textContent=model.feedback+(model.connectorNote?' '+model.connectorNote:'');
 const host=$('return-route-controls');host.replaceChildren();
 const labels={
  'square:market':'Try Market PAPER detour',
  'square:connector':'Visit shared crossing PAPER stop',
  'connector:square':'Return to Square PAPER start',
  'square:garden':'Visit Garden PAPER stop',
  'market:square':'Return to Square PAPER start',
  'garden:square':'Return to Square PAPER start',
  'garden:map_room':'Visit Map Room PAPER stop',
  'map_room:garden':'Return to Garden PAPER stop'
 };
 for(const to of model.choices)
  button(host,labels[model.at+':'+to],()=>{returnSteps=[...returnSteps,to];tableRetestHistory=[];crossingRetestHistory=[];clearReflection();returnRoute();reflection();},
   returnSteps.length>=24);
 if(model.at==='connector'&&model.crossingEarned){
  const trial=paperCrossingRetest(state,returnSteps,upstream,crossingRetestHistory);
  if(trial){
   for(const width of ['narrow','shared'])
    button(host,'Place '+width+' PAPER crossing',()=>{
     crossingRetestHistory=dispatchCrossingRetest(state,returnSteps,upstream,crossingRetestHistory,{type:'place',width});returnRoute();
    },trial.tested,trial.width===width);
   button(host,'Test another traveler at PAPER crossing',()=>{
    crossingRetestHistory=dispatchCrossingRetest(state,returnSteps,upstream,crossingRetestHistory,{type:'test'});returnRoute();
   },trial.tested);
   button(host,'Revise PAPER crossing trial',()=>{
    crossingRetestHistory=dispatchCrossingRetest(state,returnSteps,upstream,crossingRetestHistory,{type:'revise'});returnRoute();
   },!trial.tested);
   button(host,'Undo last PAPER crossing action',()=>{
    crossingRetestHistory=crossingRetestHistory.slice(0,-1);returnRoute();
   },!crossingRetestHistory.length);
   $('return-route-feedback').textContent=trial.feedback+' '+trial.chronicle;
  }
 }
 if(model.at==='map_room'&&model.stationEarned){
  const trial=paperTableRetest(state,returnSteps,upstream,tableRetestHistory);
  if(trial){
   for(const spot of ['across-walkway','near-wall'])
    button(host,'Place PAPER table '+(spot==='near-wall'?'by wall':'across walkway'),()=>{
     tableRetestHistory=dispatchTableRetest(state,returnSteps,upstream,tableRetestHistory,{type:'place',spot});
     returnRoute();
    },trial.tested,trial.spot===spot);
   button(host,'Walk and test PAPER path',()=>{
    tableRetestHistory=dispatchTableRetest(state,returnSteps,upstream,tableRetestHistory,{type:'test'});
    returnRoute();
   },trial.tested);
   button(host,'Revise PAPER table trial',()=>{
    tableRetestHistory=dispatchTableRetest(state,returnSteps,upstream,tableRetestHistory,{type:'revise'});
    returnRoute();
   },!trial.tested);
   button(host,'Undo last PAPER table action',()=>{
    tableRetestHistory=tableRetestHistory.slice(0,-1);returnRoute();
   },!tableRetestHistory.length);
   $('return-route-station').textContent=trial.feedback+' '+trial.chronicle;
  }
 }
 button(host,'Undo last PAPER step',()=>{
  returnSteps=returnSteps.slice(0,-1);tableRetestHistory=[];crossingRetestHistory=[];clearReflection();returnRoute();reflection();
 },!returnSteps.length);
 button(host,'Restart PAPER return route',()=>{returnSteps=[];tableRetestHistory=[];crossingRetestHistory=[];clearReflection();returnRoute();reflection();},!returnSteps.length);
 $('return-route-result').textContent=model.complete?
  'PAPER route tested: both stops visited and Milo returned. No real route, Common access or official unlock.':
  'Not complete. Milo must visit both model stops and return to Square; a wrong turn is safe.';
}

function reflection(){
 const model=paperReturnReflection(state,returnSteps,upstream,reflectionChoices);
 const panel=$('return-reflection');panel.hidden=!model;
 if(!model){reflectionWorld();return;}
 const cards=$('reflection-cards');cards.replaceChildren();
 for(const card of model.cards){
  const shelf=card.placed==='paper'?'SEEN IN PAPER':card.placed==='check'?'NEEDS REAL CHECK':'not sorted';
  button(cards,'Choose '+card.label+' · '+shelf,()=>{
   reflectionFocus=card.id;reflection();
  },false,reflectionFocus===card.id);
 }
 const actions=$('reflection-places');actions.replaceChildren();
 for(const [shelf,label] of [['paper','Place under SEEN IN PAPER'],
  ['check','Place under NEEDS REAL CHECK']]){
  button(actions,label,()=>{
   if(!reflectionFocus)return;
   reflectionChoices={...reflectionChoices,[reflectionFocus]:shelf};
    followUpQuestion=null;followUpAction=null;followUpStop=null;
   reflection();
  },!reflectionFocus);
 }
 const chosen=model.cards.find(c=>c.id===reflectionFocus);
 $('reflection-feedback').textContent=!chosen?
  'Milo: "Pick a note. Where does our evidence belong?"':
  !chosen.placed?'Milo: "Try placing this note on a shelf."':
  (chosen.correct?'Nia: "That matches what we can check. "':
   'Nia: "Look again. A PAPER test is not a real-world fact. "')
  +chosen.explanation+' You can move the note again.';
 const shelves=$('reflection-shelves');shelves.replaceChildren();
 for(const [shelf,label] of [['paper','SEEN IN PAPER'],['check','NEEDS REAL CHECK']]){
  const p=document.createElement('p');
  p.textContent=label+': '+(model.cards.filter(c=>c.placed===shelf)
   .map(c=>c.label).join(' · ')||'No notes yet');shelves.append(p);
 }
 $('reflection-result').textContent=model.complete?
  'Four notes sorted. Milo: "Our PAPER world changed, but real facts still need checking." No real planting, public route, official Chronicle or unlock.':
  model.sortedCount+' of 4 notes supported by the model. Move any uncertain note and try again. No real-world facts verified.';
 reflectionWorld();
}

// Reconstruct a visible FIRST/NOW diary only from a completed, strictly replayed
// child return route and all four correctly placed evidence notes.
function reflectionWorld(){
 const world=paperReflectionWorld(state,returnSteps,upstream,reflectionChoices);
 const panel=$('reflection-world');panel.hidden=!world;
 if(!world){$('reflection-follow-up').hidden=true;$('follow-up-map').hidden=true;return;}
 for(const stage of ['first','now']){
  const host=$('reflection-world-'+stage);host.replaceChildren();
  for(const card of world[stage]){
   const note=document.createElement('div');note.className='reflection-note';
   note.dataset.shelf=card.shelf;
   const name=document.createElement('strong');name.textContent=card.label;
   const status=document.createElement('span');
   status.textContent=card.shelf==='paper'?'SEEN IN PAPER':
    card.shelf==='check'?'NEEDS REAL CHECK':'NOT SORTED';
   note.append(name,status);host.append(note);
  }
 }
 $('reflection-world-summary').textContent='Milo moved '+world.paperCount+
  ' verified PAPER model note(s) to SEEN IN PAPER and kept '+world.checkCount+
  ' note(s) for real checks. This is a changed PAPER notebook, not an opened place.';
 $('reflection-chronicle-preview').textContent=world.chroniclePreview;
 reflectionFollowUp();
}

function reflectionFollowUp(){
 const model=paperReflectionFollowUp(state,returnSteps,upstream,reflectionChoices,
  followUpQuestion,followUpAction);
 const panel=$('reflection-follow-up');panel.hidden=!model;
 if(!model){$('follow-up-map').hidden=true;return;}
 const questions=$('follow-up-questions');questions.replaceChildren();
 for(const q of model.unknowns)button(questions,'Question: '+q.label,()=>{
  followUpQuestion=q.id;followUpAction=null;followUpStop=null;reflectionFollowUp();
 },false,followUpQuestion===q.id);
 const actions=$('follow-up-actions');actions.replaceChildren();
 for(const action of model.actions)button(actions,action.label,()=>{
  followUpAction=action.id;followUpStop=null;reflectionFollowUp();
 },!followUpQuestion,followUpAction===action.id);
 $('follow-up-feedback').textContent=model.feedback;
 $('follow-up-diary').textContent=model.diaryLine||
  'PAPER NEXT STEP: none chosen. Real-world facts, permissions and access remain UNKNOWN.';
 followUpMap();
}

function followUpMap(){
 const model=paperFollowUpMap(state,returnSteps,upstream,reflectionChoices,
  followUpQuestion,followUpAction,followUpStop);
 const panel=$('follow-up-map');panel.hidden=!model;
 if(!model)return;
 const controls=$('follow-up-map-controls');controls.replaceChildren();
 for(const stop of PAPER_CHECK_STOPS)button(controls,'Place ? at '+stop.label,()=>{
  followUpStop=stop.id;followUpMap();
 },false,followUpStop===stop.id);
 button(controls,'Remove PAPER question mark',()=>{
  followUpStop=null;followUpMap();
 },!model.markerPlaced);
 for(const stage of ['first','now']){
  const host=$('follow-up-map-'+stage);host.replaceChildren();
  for(const stop of model[stage]){
   const note=document.createElement('div');note.className='check-map-stop';
   note.dataset.place=stop.id;note.dataset.marker=String(stop.marker);
   note.textContent=(stop.marker?'? · ':'')+stop.label;
   host.append(note);
  }
 }
 $('follow-up-map-feedback').textContent=model.feedback;
 $('follow-up-map-diary').textContent=model.chroniclePreview||
  'PAPER MAP: no completed check. Move the question mark to try another place.';
}

function gardenRevisit(){
 const recall=paperGardenRevisit(upstream?.e06);
 const panel=$('garden-revisit');panel.hidden=!recall;
 if(!recall)return;
 $('garden-current').dataset.stage=recall.current.stage;
 $('garden-lower-first').dataset.stage=recall.lower.firstStage;
 $('garden-lower-now').dataset.stage=recall.lower.nowStage;
 $('garden-current-note').textContent=recall.current.note;
 $('garden-lower-first-note').textContent='FIRST: removable PAPER seed marker; no planting.';
 $('garden-lower-now-note').textContent=recall.lower.note;
 $('garden-trials').textContent='Child-tested MODEL water trials: '+recall.lower.trialCount+
  '. Real growth, actual site access, planting/care permission and official unlock: NONE.';
}
function e10NeedsWorld(){
 const atlas=paperE10NeedsRevisit(linkedE10);
 const panel=$('e10-needs-world');panel.hidden=!atlas;
 if(!atlas)return;
 for(const stage of ['first','now']){
  const board=$('e10-needs-'+stage);board.replaceChildren();
  board.setAttribute('aria-label','E10 '+stage.toUpperCase()+
   ' child-tested fictional needs board; no real people, history or access');
  for(const slot of atlas[stage]){
   const el=document.createElement('div');el.className='needs-slot';
   el.dataset.slot=slot.id;el.dataset.occupied=String(slot.quiet||slot.activity);
   el.dataset.conflict=String(slot.conflict);
   const name=document.createElement('strong');name.textContent=slot.id.toUpperCase();
   const roles=document.createElement('span');
   roles.textContent=[slot.quiet?'Quiet reader':'',slot.activity?'Activity group':'']
    .filter(Boolean).join(' + ')||'Open PAPER spot';
   el.append(name,roles);board.append(el);
  }
 }
 $('e10-needs-result').textContent='FIRST: '+(atlas.firstConflict?'1 tested PAPER overlap':'no overlap')+
  ' → NOW: '+(atlas.nowConflict?'overlap':'0 overlaps after Milo moved a card')+
  '. The two simulated needs remain visible. Source, consent and real access UNKNOWN; North Hill CLOSED.';
 needsRetestView();
}
function needsRetestView(){
 const panel=$('e10-needs-world');
 let host=$('e10-needs-retest');
 if(!host){host=document.createElement('div');host.id='e10-needs-retest';panel.append(host);}
 host.replaceChildren();
 const trial=paperNeedsRetest(linkedE10,needsRetestHistory);
 if(!trial)return;
 const status=document.createElement('p');status.setAttribute('aria-live','polite');
 status.textContent='NEW PAPER trial: Quiet '+trial.quiet+' / Activity '+trial.activity+'. '+trial.feedback+' '+trial.chronicle;
 host.append(status);
 const apply=a=>{needsRetestHistory=dispatchNeedsRetest(linkedE10,needsRetestHistory,a);needsRetestView();};
 for(const role of ['quiet','activity'])for(const slot of ['left','shared','right'])
  button(host,'Move PAPER '+role+' to '+slot,()=>apply({type:'place',role,slot}),trial.tested);
 button(host,'Ask both PAPER visitors',()=>apply({type:'test'}),trial.tested||!trial.moved);
 button(host,'Revise PAPER needs trial',()=>apply({type:'revise'}),!trial.tested);
 button(host,'Undo last PAPER needs action',()=>{needsRetestHistory=needsRetestHistory.slice(0,-1);needsRetestView();},!needsRetestHistory.length);
}
function e10UseWorld(){
 const atlas=paperE10UseRevisit(linkedE10,linkedUseTrial);
 $('e10-use-world').hidden=!atlas;
 if(!atlas)return;
 $('e10-use-first').textContent=atlas.first.map(x=>x.label).join(' + ')+'. Both imagined pieces overlap.';
 $('e10-use-now').textContent=atlas.now.map(x=>x.label).join(' / ')+'. Milo moved a cutout.';
 $('e10-use-result').textContent=atlas.paperNote;
}
function hillTraceRevisit(){
 const atlas=paperHillTraceRevisit(linkedE10,upstream,linkedQuestionTrial);
 const panel=$('hill-trace-world');panel.hidden=!atlas;
 if(!atlas)return;
 $('hill-trace-first').textContent='E10 SEEN: '+atlas.traceLabel+
  ' at '+atlas.anchorLabel+'. Milo compared this fictional trace. '+atlas.questionLabel+
  ' STILL UNKNOWN.';
 const controls=$('hill-trace-controls');controls.replaceChildren();
 const checked=restoreFutureMarker(markerTrial,atlas);
 const marker=checked?.stop||null;
 for(const stop of PAPER_FUTURE_STOPS)button(controls,'Move ? to '+stop.label,()=>{
  markerTrial=dispatchFutureMarker(markerTrial,{type:'move',stop:stop.id},atlas);render();
 },false,marker===stop.id);
 button(controls,'Remove future ? marker',()=>{
  markerTrial=dispatchFutureMarker(markerTrial,{type:'remove'},atlas);render();
 },!marker);
 const matched=marker===atlas.futureStop;
 $('hill-trace-now').dataset.marker=String(!!marker);
 $('hill-trace-now').textContent='NOW: '+(marker?
  '? at '+PAPER_FUTURE_STOPS.find(x=>x.id===marker).label:
  'no future check marked')+'. '+(matched?
  'PAPER NEXT STEP — NOT DONE.':
  marker?'That stop does not check this question. Move ? and try again.':
  'Choose where Milo should seek a real check later.');
 $('hill-trace-diary').textContent=paperFutureMarkerChronicle(markerTrial,atlas)||
  'PAPER Chronicle unavailable. No real check completed.';
 $('hill-trace-dialogue').textContent=paperFutureCheckDialogue(markerTrial,atlas)||'';
}
function render(){
 gardenRevisit();
 hillTraceRevisit();
 e10NeedsWorld();
 e10UseWorld();
 const linked=linkedE10&&viewE10(linkedE10);
 const fragment=paperTransferFragment();
 const returnLink=$('e10-return');
 returnLink.hidden=true;returnLink.removeAttribute('href');
 if(fragment){returnLink.href='../e10-scene/'+fragment;returnLink.hidden=false;}
 const fullMemory=!!(linked?.finishedPaper&&upstream?.e04&&upstream?.e05);
 $('e04-e05-context').hidden=!fullMemory;
 $('e04-e05-context').textContent=fullMemory?
  'E04 PAPER: two sincere but undated memories; earlier/later order UNKNOWN. E05 PAPER: two MOCK station drawings; maker, date and original UNKNOWN. These are strictly replayed child actions, NOT verified historical sources, rights or official Chronicle.':
  'No E04/E05 PAPER provenance linked. This is not historical proof.';
 const continuity=paperChronicle(null,null,fragment);
 $('e03-paper-source').textContent=continuity.e03Ready?
  'E03 canonical source gate verified: both attributed memory event IDs exist. E04-E11 are still PAPER ONLY; no official unlock.':
  'E03 canonical source gate NOT verified. PAPER actions do not establish earlier canonical completion.';
 const list=$('paper-chronicle');list.replaceChildren();
 for(const entry of continuity.entries){
  const item=document.createElement('li');item.textContent=entry.scene+': '+entry.text;list.append(item);
 }
 if(!continuity.entries.length){
  const item=document.createElement('li');item.textContent='No complete replayed E04-E11 PAPER chain. Direct authoring does not claim earlier progress.';list.append(item);
 }
 $('e10-linked-context').textContent=linked?.finishedPaper?
  'E10 PAPER notes earned: Milo observed '+linked.observations.length+
  ' fictional traces and compared two SIMULATED needs. The place name, real access and history remain UNKNOWN. E11 is a separate model, NOT UNLOCKED.':
  'No E10 PAPER investigation linked. Direct E11 authoring proves no prior completion.';
 $('e10-linked-notes').textContent=linked?.finishedPaper?
  'SEEN: '+linked.observations.map(x=>x.text).join(' / ')+
  '. MAYBE: '+linked.hypotheses.map(x=>x.traceId+' '+x.useTag).join(' / ')+
  '. SIMULATED NEEDS: '+linked.needs.map(x=>x.role+' '+x.want).join(' / ')+
  '. UNKNOWN: actual use, name, consent and safe entry. These are not real witnesses or canonical completion.':
  'No linked E10 field notes. The model is not testimony.';
 $('begin').hidden=begun;
 $('e11-work').hidden=!begun||screen==='callback';
 $('e10-notes').hidden=screen!=='callback';
 $('e11-back').hidden=screen!=='callback';
 $('e10-callback').disabled=!state.reviewed||screen==='callback';
 $('story-line').textContent=paperE11Story(state);
 $('undo-paper').disabled=!state.history.length;
 controls();board();tests();comparison();map();drawPaperLoop();review();worldRevisit();visitorWalk();returnRoute();reflection();
 restoreKeyboardFocus();
}
$('access').addEventListener('click',()=>act({type:'place',tokenId:'access',cells:['1,1','1,2']}));
$('lift-quiet').addEventListener('click',()=>act({type:'lift',tokenId:'quiet'}));
$('lift-activity').addEventListener('click',()=>act({type:'lift',tokenId:'activity'}));
$('check-loop').addEventListener('click',()=>act({type:'check-loop'}));
$('jump-to-loop-check').addEventListener('click',()=>
 $('map').querySelector('button:not(:disabled)')?.focus());
$('loop-first').addEventListener('click',()=>{mapView='first';drawPaperLoop();});
$('loop-now').addEventListener('click',()=>{mapView='now';drawPaperLoop();});
$('begin').addEventListener('click',()=>{begun=true;render();});
$('e10-callback').addEventListener('click',()=>{if(state.reviewed){screen='callback';render();}});
$('e11-back').addEventListener('click',()=>{screen='trial';render();});
$('undo-paper').addEventListener('click',undoModelAction);
$('restart').addEventListener('click',()=>{tool='walk';begun=false;screen='trial';revisitFocus='quiet_reader';roleCell=null;mapView='now';clearPlan();act({type:'reset'});replaceEntryFragment();});
render();
