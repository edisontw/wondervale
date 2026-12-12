// E09 fictional safe-survey browser lab. No production imports, storage, telemetry or real route claims.
import {NODES,SAFE_EDGES,CLOSED_NODE,CLOSED_EDGE,CLUES,HYPOTHESES} from '../engine/s01e09-authoring-prototype.mjs';
import {fresh,dispatch,can,view} from './scene-model.mjs';
import {paperReaction} from './paper-reaction.mjs';
import {view as viewE08} from '../e08-scene/scene-model.mjs';
import {lanternWorld} from './lantern-world.mjs';
import {fourFrameEvidence,placeQuestion} from './field-question.mjs';
import {decodeHillTransfer,encodeHillTransfer} from '../authoring-labs/e08-e09-scene-transfer.mjs';
import {decodeMemoryHill,encodeMemoryHill} from '../authoring-labs/e04-e09-scene-transfer.mjs';
import {decodeMemoryCourtyard,encodeMemoryCourtyard} from '../authoring-labs/e04-e10-scene-transfer.mjs';
import {fresh as freshE10} from '../authoring-labs/unnamed-story-model.mjs';
import {decodeUnnamedTransfer,encodeUnnamedTransfer} from '../authoring-labs/e09-e10-scene-transfer.mjs';

const $=id=>document.getElementById(id);
const names={steps_base:'Steps base',signpost:'Signpost',fence_view:'Fence lookout',
  lower_bend:'Lower bend',overlook:'Overlook'};
const clueNames={entry_note:'Old sketch',boundary_sign:'Closed sign',
  disturbed_ground:'Uneven ground',runoff_marks:'Water marks',distant_symbol:'Distant mark'};
const edgeNames={'steps_base:signpost':'Steps–Signpost','signpost:fence_view':'Signpost–Fence',
  'signpost:lower_bend':'Signpost–Bend','lower_bend:overlook':'Bend–Overlook'};
const coords={steps_base:[13,56],signpost:[36,46],fence_view:[64,32],
  lower_bend:[57,76],overlook:[86,70],upper_closed:[80,16]};
const incoming=decodeMemoryCourtyard(location.hash)||decodeMemoryHill(location.hash)||decodeUnnamedTransfer(location.hash)||decodeHillTransfer(location.hash);
let state=incoming?.e09||fresh();
const linkedE08=incoming?.e08||null,linkedE07=incoming?.e07||null,linkedE06=incoming?.e06||null;
const linkedE04=incoming?.e04||null,linkedE05=incoming?.e05||null;
let linkedE10=incoming?.e10||null;
function replaceRestartEntry(){
 let fragment=linkedE04&&linkedE05&&linkedE06&&linkedE07&&linkedE08?
  encodeMemoryHill(linkedE04,linkedE05,linkedE06,linkedE07,linkedE08,state)||'':'';
 if(!fragment&&linkedE08)
  fragment=encodeHillTransfer(linkedE08,state,linkedE07,linkedE06)||'';
 history.replaceState(null,'',location.pathname+location.search+fragment);
}
const linkedLampWorld=lanternWorld(linkedE08);
let lampLayer='now';
let fieldPlan={question:'access',anchor:null,feedback:''};
let selectedGround='disturbed_ground';
let selectedSightline='light';
const fourFrames=fourFrameEvidence(linkedE07,linkedE08);
const story=()=>view(state).story;
const wrap=action=>({scene:'story',action});
const nav=type=>({scene:'nav',type});
const projection=()=>{const s=story();return {cards:{
 seen:s.observations,think:s.hypotheses.map(id=>HYPOTHESES[id]),
 unknown:['Actual closure cause and date','Actual public access and terrain safety','Identity of the distant place']}};};
const actor=document.createElement('div');
actor.className='milo';actor.textContent='Milo';actor.setAttribute('aria-hidden','true');
const adjacent=(a,b)=>SAFE_EDGES.some(e=>(e.a===a&&e.b===b)||(e.b===a&&e.a===b));
const required=['boundary_sign','disturbed_ground','runoff_marks','distant_symbol'];
function act(action){state=dispatch(state,wrap(action));render();}
function focusNextSafeAnchor(fromAnchor){
 const anchors=[...document.querySelectorAll('button.anchor[data-anchor]')];
 const index=anchors.findIndex(button=>button.dataset.anchor===fromAnchor);
 const ordered=index<0?anchors:[...anchors.slice(index+1),...anchors.slice(0,index+1)];
 ordered.find(button=>!button.disabled)?.focus();
}
function navigate(type){
 if(type==='restart'&&window.parent!==window&&
    !window.confirm('Restart E09? This clears E09 and any later PAPER work (E10–E11). Earlier scenes stay.'))return;
 state=dispatch(state,nav(type));
 if(type==='restart'){
  linkedE10=null;fieldPlan={question:'access',anchor:null,feedback:''};
  selectedGround='disturbed_ground';selectedSightline='light';
  replaceRestartEntry();
 }
 render();
 if(type==='restart'&&window.parent!==window)
  window.parent.postMessage({type:'wondervale-alpha-e09-restart'},location.origin);
}
function button(host,label,action,disabled=false,pressed=false){
  const b=document.createElement('button');b.type='button';b.textContent=label;
  b.disabled=disabled||!can(state,wrap(action));
  b.dataset.key=action.type+(action.to?'-'+action.to:action.clueId?'-'+action.clueId:action.edgeId?'-'+action.edgeId:action.hypothesisId?'-'+action.hypothesisId:'');
  if(pressed)b.setAttribute('aria-pressed','true');
  b.addEventListener('click',event=>{
   act(action);
   if(event.detail===0&&action.type==='walk')focusNextSafeAnchor(action.to);
  });host.append(b);return b;
}
function edgeLine(host,a,b,classes,gapLabel=null){
  const w=host.clientWidth,h=host.clientHeight;
  const x1=coords[a][0]*w/100,y1=coords[a][1]*h/100;
  const x2=coords[b][0]*w/100,y2=coords[b][1]*h/100;
  const line=document.createElement('div');line.className='edge '+classes;
  if(gapLabel){line.setAttribute('role','img');line.setAttribute('aria-label','PAPER sketch gap: '+gapLabel);}
  line.style.left=x1+'px';line.style.top=y1+'px';
  line.style.width=Math.hypot(x2-x1,y2-y1)+'px';
  line.style.transform='rotate('+Math.atan2(y2-y1,x2-x1)+'rad)';
  host.append(line);
}
function world(){const s=story(),v=view(state);
  const notes=s.previewComplete&&v.surveyLayer==='notes';
  const host=$('scene');host.replaceChildren();
  const label=document.createElement('span');label.className='world-label';
  label.textContent=s.previewComplete?(notes?'MODEL NOW — MILO\'S NOTES':'MODEL BEFORE — BLANK SKETCH'):'SYNTHETIC SURVEY';host.append(label);
  const closed=document.createElement('span');closed.className='closed-label';
  closed.textContent='UPPER HILL CLOSED — NO ENTRY';host.append(closed);
  for(const e of SAFE_EDGES){
    const gap=!s.previewComplete&&s.routeResult&&!s.routeResult.complete&&s.routeResult.nextGap===e.id;
    edgeLine(host,e.a,e.b,((notes||!s.previewComplete)&&s.surveyedEdges.includes(e.id)?
      'surveyed '+((notes||!s.previewComplete)&&s.markedEdges.includes(e.id)?'marked':''):'')+(gap?' gap':''),gap?edgeNames[e.id]:null);
  }
  edgeLine(host,'fence_view',CLOSED_NODE,'closed');
  const closedNode=document.createElement('span');closedNode.className='closed-node';
  closedNode.textContent='CLOSED';host.append(closedNode);
  if(notes){
    const pins=[['boundary_sign','signpost','SIGN'],['disturbed_ground','fence_view','GROUND'],
      ['runoff_marks','lower_bend','WATER'],['distant_symbol','overlook','MARK']];
    for(const [id,at,word] of pins){
      if(!s.inspected.includes(id))continue;
      const pin=document.createElement('span');pin.className='evidence-pin';
      pin.textContent=word;pin.setAttribute('aria-label','Milo observed '+clueNames[id]);
      pin.style.left=Math.min(94,coords[at][0]+5)+'%';
      pin.style.top=Math.max(5,coords[at][1]-13)+'%';host.append(pin);
    }
  }
  for(const id of NODES){
    const b=document.createElement('button');b.type='button';
    b.className='anchor'+(s.position===id?' active':'');
    b.dataset.anchor=id;
    b.textContent=names[id];b.setAttribute('aria-label','Walk Milo to '+names[id]);
    b.disabled=!can(state,wrap({type:'walk',to:id}));
    b.style.left=coords[id][0]+'%';b.style.top=coords[id][1]+'%';
    b.addEventListener('click',event=>{
      act({type:'walk',to:id});
      if(event.detail===0)focusNextSafeAnchor(id);
    });host.append(b);
  }
  const mark=fieldPlan.anchor&&placeQuestion(linkedE07,linkedE08,state,fieldPlan.question,fieldPlan.anchor);
  if(mark?.ok){
    const pin=document.createElement('span');pin.className='evidence-pin';
    pin.dataset.fieldPin=mark.question;pin.textContent='?';
    pin.setAttribute('aria-label','Future PAPER check at '+names[mark.anchor]+' — NOT DONE');
    pin.style.left=Math.min(94,coords[mark.anchor][0]+9)+'%';
    pin.style.top=Math.min(90,coords[mark.anchor][1]+12)+'%';
    host.append(pin);
  }
  if(linkedLampWorld){
    for(const [question,at] of Object.entries(v.sightlineBoard.placements)){
      if(!at)continue;
      const pin=document.createElement('span');pin.className='sightline-pin';
      pin.dataset.sightlinePin=question;pin.textContent=question==='light'?'L?':'V?';
      pin.setAttribute('aria-label',(question==='light'?'Visibility':'Viewpoint')+' future PAPER check at '+names[at]+' — NOT DONE');
      pin.style.left=Math.min(95,coords[at][0]+13)+'%';
      pin.style.top=Math.max(5,coords[at][1]-21)+'%';host.append(pin);
    }
  }
  // A child-earned, reversible link on the actual PAPER scene, never a real path.
  if(linkedLampWorld&&v.sightlineBoard.compared){
    const ns='http://www.w3.org/2000/svg';
    const overlay=document.createElementNS(ns,'svg');
    overlay.setAttribute('viewBox','0 0 100 100');
    overlay.setAttribute('preserveAspectRatio','none');
    overlay.setAttribute('role','img');
    overlay.setAttribute('aria-label','Milo linked two future PAPER questions; no real hill route or lighting approved');
    overlay.dataset.sightlineLink='paper';
    overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
    const line=document.createElementNS(ns,'line');
    for(const [key,value] of Object.entries({x1:77,y1:11,x2:95,y2:49,stroke:'#245e67','stroke-width':1.5,'stroke-dasharray':'2 2'}))
      line.setAttribute(key,String(value));
    overlay.append(line);host.append(overlay);
  }
  host.append(actor);
  actor.style.left=coords[s.position][0]+'%';
  actor.style.top=Math.min(91,coords[s.position][1]+16)+'%';
  host.dataset.phase=s.previewComplete?'complete':'survey';
}
function movement(){const s=story();
  const host=$('walk-controls');host.replaceChildren();
  for(const id of NODES){
    button(host,'Go to '+names[id],{type:'walk',to:id},
      s.previewComplete||!adjacent(s.position,id));
  }
}
function inspect(){const s=story();
  const host=$('inspect-controls');host.replaceChildren();
  for(const [id,clue] of Object.entries(CLUES)){
    button(host,'Look: '+clueNames[id],{type:'inspect',clueId:id},
      s.previewComplete||s.position!==clue.at||s.inspected.includes(id));
  }
  const boundary=$('boundary-controls');boundary.replaceChildren();
  button(boundary,'Try closed way (stop safely)',{type:'walk',to:CLOSED_NODE},
    s.previewComplete||s.position!=='fence_view');
  $('feedback').textContent=s.feedback;
  $('inspections').textContent='Milo: '+names[s.position]+'. Inspected: '+
    (s.inspected.map(id=>clueNames[id]).join(', ')||'nothing yet')+
    '. Closed attempts: '+s.blockedAttempts+'. No crossing.';
  $('parent-cue').hidden=!s.inspected.includes('boundary_sign')||s.previewComplete;
}
function sketch(){const s=story();
  const host=$('mark-controls');host.replaceChildren();
  for(const e of SAFE_EDGES){
    const marked=s.markedEdges.includes(e.id);
    button(host,(marked?'Remove: ':'Mark: ')+edgeNames[e.id],
      {type:marked?'unmark':'mark',edgeId:e.id},s.previewComplete,marked);
  }
  button(host,'Try marking closed edge',{type:'mark',edgeId:CLOSED_EDGE},
    s.previewComplete);
  const controls=$('route-controls');controls.replaceChildren();
  button(controls,'Check my sketch',{type:'check-route'},s.previewComplete);
  const r=s.routeResult;
  $('route-status').textContent='Walked '+s.surveyedEdges.length+'/4 model edges; marked '+
    s.markedEdges.length+'. '+(!r?'Check your marked route.':
      r.complete?'Continuous model route to overlook.':
      'Sketch has a gap at '+edgeNames[r.nextGap]+'. Walk and revise.')+
    ' A model route is not real access permission.';
}
function thoughts(){const s=story();
  const host=$('thought-controls');host.replaceChildren();
  for(const id of Object.keys(HYPOTHESES)){
    button(host,'Consider: '+(id==='water_may_change_ground'?'Water and ground':'Old line continues'),
      {type:'consider',hypothesisId:id},
      s.previewComplete||!s.inspected.includes('disturbed_ground')||
        s.hypotheses.includes(id));
  }
  button(host,'Compare distant mark shape',{type:'compare-symbol'},
    s.previewComplete||s.position!=='overlook'||
    !s.inspected.includes('distant_symbol')||s.symbolCompared);
  $('symbol-status').textContent=s.symbolCompared?
    'The shape matches the E01 sketch. The place is still unknown.':
    'Look at the distant mark from the model overlook before comparing.';
}
function items(host,values){
  host.replaceChildren();
  for(const value of values){
    const li=document.createElement('li');li.textContent=value;host.append(li);
  }
}
function notebook(){const s=story();
  const p=projection();
  items($('seen'),p.cards.seen.map(x=>x.text));
  items($('think'),p.cards.think.length?p.cards.think:['No guesses recorded.']);
  items($('unknown'),p.cards.unknown);
  const host=$('finish-controls');host.replaceChildren();
  const ready=!!s.routeResult?.complete&&s.symbolCompared&&
    required.every(id=>s.inspected.includes(id));
  button(host,'Review field notes',{type:'review'},
    s.previewComplete||!ready||s.reviewed);
  button(host,'Finish model survey',{type:'finish-preview'},
    s.previewComplete||!s.reviewed);
  $('chronicle').textContent=paperReaction(state).chronicle;
  $('hook').hidden=!s.previewComplete;
  $('hook').textContent=s.previewComplete?
    'Model complete. E10 remains NOT UNLOCKED. What is the place beyond the mark? The old hill way stays closed.':'';
}
function survey(){const v=view(state),s=v.story,done=s.previewComplete;
 $('survey-compare').hidden=!done;
 $('blank-board').disabled=!can(state,nav('blank'));
 $('notes-board').disabled=!can(state,nav('notes'));
 $('blank-board').setAttribute('aria-pressed',String(done&&v.surveyLayer==='blank'));
 $('notes-board').setAttribute('aria-pressed',String(done&&v.surveyLayer==='notes'));
 $('survey-summary').textContent=!done?'':v.surveyLayer==='blank'?
  'BEFORE: A blank fictional sketch. No walked evidence is shown. The upper hill stays CLOSED.':
  'NOW: Milo walked '+v.surveyBoard.walkedEdges+' model edges, marked '+v.surveyBoard.markedEdges+
  ' on his sketch, and observed '+v.surveyBoard.inspectedClues+
  ' clues. The lower route is a PAPER model only. The upper hill stays CLOSED.';
}
function renderGround(){
 const s=story(),board=view(state).groundBoard;
 const sites={fence_view:$('ground-fence-pin'),lower_bend:$('ground-bend-pin')};
 for(const [site,el] of Object.entries(sites)){
  const pins=Object.entries(board.placements).filter(([,at])=>at===site)
   .map(([clue])=>clue==='disturbed_ground'?'GROUND':'WATER');
  el.textContent=pins.join(' + ')||'No pin';
  el.dataset.groundPins=pins.length.toString();
 }
 for(const b of document.querySelectorAll('[data-ground-select]')){
  b.disabled=!s.inspected.includes(b.dataset.groundSelect)||s.previewComplete;
  b.setAttribute('aria-pressed',String(selectedGround===b.dataset.groundSelect));
 }
 for(const b of document.querySelectorAll('[data-ground-site]'))
  b.disabled=!s.inspected.includes(selectedGround)||s.previewComplete;
 for(const b of document.querySelectorAll('[data-ground-remove]'))
  b.disabled=!board.placements[b.dataset.groundRemove]||s.previewComplete;
 $('ground-compare').disabled=s.previewComplete||
  !['disturbed_ground','runoff_marks'].every(id=>s.inspected.includes(id));
 $('ground-link').hidden=!board.compared;
 $('ground-feedback').textContent=board.feedback+
  ' PAPER ONLY — no real access, historical date or closure cause confirmed.';
}
for(const b of document.querySelectorAll('[data-ground-select]'))
 b.addEventListener('click',()=>{selectedGround=b.dataset.groundSelect;renderGround();});
for(const b of document.querySelectorAll('[data-ground-site]'))
 b.addEventListener('click',()=>{state=dispatch(state,{scene:'ground',type:'place',
  clue:selectedGround,at:b.dataset.groundSite});render();});
for(const b of document.querySelectorAll('[data-ground-remove]'))
 b.addEventListener('click',()=>{state=dispatch(state,{scene:'ground',type:'remove',
  clue:b.dataset.groundRemove});render();});
$('ground-compare').addEventListener('click',()=>{
 state=dispatch(state,{scene:'ground',type:'compare'});render();
});
function renderSightline(){
 const panel=$('sightline-panel');panel.hidden=!linkedLampWorld;
 if(!linkedLampWorld)return;
 const board=view(state).sightlineBoard,s=story();
 for(const [at,id] of [['fence_view','sightline-fence-pin'],['overlook','sightline-overlook-pin']]){
  const pins=Object.entries(board.placements).filter(([,site])=>site===at)
   .map(([q])=>q==='light'?'VISIBILITY ?':'VIEWPOINT ?');
  $(id).textContent=pins.join(' + ')||'No question pinned';
 }
 for(const b of document.querySelectorAll('[data-sightline-select]')){
  b.setAttribute('aria-pressed',String(b.dataset.sightlineSelect===selectedSightline));
  b.disabled=s.previewComplete;
 }
 for(const b of document.querySelectorAll('[data-sightline-site]'))
  b.disabled=s.previewComplete||!can(state,{scene:'sightline',type:'place',
   question:selectedSightline,at:b.dataset.sightlineSite});
 for(const b of document.querySelectorAll('[data-sightline-remove]'))
  b.disabled=s.previewComplete||!board.placements[b.dataset.sightlineRemove];
 $('sightline-compare').disabled=s.previewComplete||
  !can(state,{scene:'sightline',type:'compare'});
 $('sightline-feedback').textContent=board.feedback+
  ' PAPER ONLY — real hill lighting, access, history and route remain unverified.';
}
for(const b of document.querySelectorAll('[data-sightline-select]'))
 b.addEventListener('click',()=>{selectedSightline=b.dataset.sightlineSelect;renderSightline();});
for(const b of document.querySelectorAll('[data-sightline-site]'))
 b.addEventListener('click',()=>{
  state=dispatch(state,{scene:'sightline',type:'place',question:selectedSightline,
   at:b.dataset.sightlineSite});render();
 });
for(const b of document.querySelectorAll('[data-sightline-remove]'))
 b.addEventListener('click',()=>{
  state=dispatch(state,{scene:'sightline',type:'remove',question:b.dataset.sightlineRemove});
  render();
 });
$('sightline-compare').addEventListener('click',()=>{
 state=dispatch(state,{scene:'sightline',type:'compare'});render();
});
function renderLanternWorld(){
 const panel=$('lantern-world-panel');
 panel.hidden=!linkedLampWorld;
 if(!linkedLampWorld)return;
 const now=lampLayer==='now';
 $('lantern-first').setAttribute('aria-pressed',String(!now));
 $('lantern-now').setAttribute('aria-pressed',String(now));
 const root=$('lantern-world-map');root.replaceChildren();
 const ns='http://www.w3.org/2000/svg';
 const put=(tag,attrs,label)=>{
  const el=document.createElementNS(ns,tag);
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,String(value));
  if(label!==undefined)el.textContent=label;
  root.append(el);return el;
 };
 const xy=(x,y)=>({x:28+x*34,y:20+y*34});
 put('rect',{x:0,y:0,width:360,height:240,fill:'#f4f7f5'});
 if(now)for(const ray of linkedLampWorld.now.rays){
  const a=xy(ray.x1,ray.y1),b=xy(ray.x2,ray.y2);
  put('line',{class:'view-ray','data-view':ray.from,
   x1:a.x,y1:a.y,x2:b.x,y2:b.y,stroke:ray.from==='here'?'#4b7290':'#9a5e38',
   'stroke-width':2,'stroke-dasharray':ray.from==='there'?'5 3':'none'});
 }
 for(const [i,mark] of linkedLampWorld.markers.entries()){
  const p=xy(mark.x,mark.y);
  put('circle',{'data-fixed-marker':'ABC'[i],cx:p.x,cy:p.y,r:10,
   fill:now?'#b5d3db':'#d4d9d8',stroke:'#314c58'});
  put('text',{x:p.x,y:p.y+4,'text-anchor':'middle','font-size':12,fill:'#203b45'},'ABC'[i]);
 }
 if(now)for(const vp of linkedLampWorld.viewpoints){
  const p=xy(vp.x,vp.y);
  put('circle',{'data-viewpoint':vp.id,cx:p.x,cy:p.y,r:10,
   fill:vp.id==='here'?'#4b7290':'#9a5e38'});
  put('text',{x:p.x,y:p.y+4,'text-anchor':'middle','font-size':12,fill:'white'},
   vp.id==='here'?'1':'2');
 }
 for(const [i,x] of [78,282].entries()){
  put('circle',{'data-lamp':i===0?'lower-a':'lower-b','data-on':String(now),
   cx:x,cy:213,r:9,fill:now?'#f1d17d':'#b7c2c0',stroke:'#596e69'});
  put('text',{x:x,y:235,'text-anchor':'middle','font-size':10,fill:'#28453f'},
   'LOWER '+(i===0?'A':'B')+' '+(now?'ON':'OFF'));
 }
 root.setAttribute('aria-label',now?
  'PAPER NOW: two lower lamps ON, six sight lines from two safe viewpoints to three unchanged fixed marks. Upper hill CLOSED.':
  'PAPER FIRST: two lower lamps OFF, three fixed marks, no sight lines. Upper hill CLOSED.');
 $('lantern-world-result').textContent=now?
  'NOW: Two LOWER PAPER lamps ON. FROM HERE '+linkedLampWorld.viewpoints[0].spreadDegrees.toFixed(1)+
  '°, FROM THERE '+linkedLampWorld.viewpoints[1].spreadDegrees.toFixed(1)+
  '°. Three fixed marks, six model sight lines; apparent spacing changed by '+
  linkedLampWorld.differenceDegrees.toFixed(1)+'°. Real lights NOT restored. Upper hill CLOSED.':
  'FIRST: Both LOWER PAPER lamps OFF. No usable viewpoint rays yet. The same three marks remain. Upper hill CLOSED.';
}
function renderFieldQuestion(){
 const panel=$('field-question-panel');panel.hidden=!fourFrames;
 if(!fourFrames)return;
 const cards=$('field-frames');cards.replaceChildren();
 for(const frame of fourFrames.cells){
  const card=document.createElement('div');card.className='card';
  card.textContent=(frame.layout==='first'?'FIRST':'NOW')+' / '+
   (frame.view==='first'?'FROM HERE':'FROM THERE')+
   ': '+frame.conflicts+' model overlap cells; A/B/C spread '+
   frame.spreadDegrees.toFixed(1)+'°.';
  cards.append(card);
 }
 const seen=view(state).story.inspected;
 for(const b of document.querySelectorAll('[data-field-question]')){
  b.setAttribute('aria-pressed',String(b.dataset.fieldQuestion===fieldPlan.question));
 }
 for(const b of document.querySelectorAll('[data-field-place]')){
  b.disabled=!seen.includes('boundary_sign');
 }
 const placed=fieldPlan.anchor&&placeQuestion(linkedE07,linkedE08,state,fieldPlan.question,fieldPlan.anchor);
 $('field-note').textContent=placed?.ok?
  'PAPER QUESTION — NOT DONE: '+placed.note+
  ' E07 FIRST/NOW changed model overlap; E08 viewpoints changed apparent spacing, not the fixed marks. The hill stays CLOSED.':
  fieldPlan.feedback||'Milo can inspect the fence, then put a ? at a safe observation point. These four results are recomputed from verified E07/E08 PAPER histories; E08 local pin choices are not transferred. No real access or lighting is approved.';
}
for(const b of document.querySelectorAll('[data-field-question]')){
 b.addEventListener('click',()=>{
  if(!fourFrames)return;
  fieldPlan={question:b.dataset.fieldQuestion,anchor:null,feedback:''};render();
 });
}
for(const b of document.querySelectorAll('[data-field-place]')){
 b.addEventListener('click',()=>{
  const at=b.dataset.fieldPlace;
  const result=placeQuestion(linkedE07,linkedE08,state,fieldPlan.question,at);
  fieldPlan.anchor=result?.ok?at:null;
  fieldPlan.feedback=result?.ok?'':result?.reason||'This PAPER clue is not available.';
  render();
 });
}
$('field-clear').addEventListener('click',()=>{
 fieldPlan.anchor=null;fieldPlan.feedback='Question marker removed. Nothing was checked in the real world.';render();
});
function render(){
 const v=view(state),s=v.story;
 $('stage').textContent='E09 '+s.stage+' · '+v.screen+' · production LOCKED';
 const response=paperReaction(state);
 $('dialogue').textContent=response.speaker+': '+response.line;
 $('lantern-revisit').hidden=v.screen!=='lantern';
 $('start').disabled=!can(state,wrap({type:'start'}));
 $('revisit').disabled=!can(state,nav('lantern'));
 $('back').disabled=!can(state,nav('hill'));
 const paper=linkedE08&&viewE08(linkedE08).story;
 $('lantern-context').textContent=paper?.comparison?
  'E08 PAPER clue carried forward: FROM HERE '+paper.firstView.spreadDegrees.toFixed(1)+
  '°, FROM THERE '+paper.secondView.spreadDegrees.toFixed(1)+
  '°. The SAME marks looked different. Milo must inspect the CLOSED hill from safe ground; neither view proves access.'+
  (linkedE04?' E04 memories: UNKNOWN dates; E05 station evidence: MOCK. Neither grants real history or access.':''):
  'No E08 PAPER viewpoint record linked. This direct authoring visit cannot claim E08 completion.';
 const returnLink=$('e08-return'),fragment=linkedE08&&(
  linkedE04?encodeMemoryHill(linkedE04,linkedE05,linkedE06,linkedE07,linkedE08,state):
  encodeHillTransfer(linkedE08,state,linkedE07,linkedE06));
 returnLink.hidden=!fragment;if(fragment)returnLink.href='../e08-scene/'+fragment;
 const e10Fragment=linkedE08&&(linkedE04?
  encodeMemoryCourtyard(linkedE04,linkedE05,linkedE06,linkedE07,linkedE08,state,linkedE10||freshE10()):
  encodeUnnamedTransfer(linkedE08,state,linkedE10||freshE10(),linkedE07,linkedE06));
 const e10Link=$('e10-paper');e10Link.hidden=!e10Fragment;
 if(e10Fragment)e10Link.href='../e10-scene/'+e10Fragment;
 if(linkedE04)e10Link.textContent='Visit independent E10 PAPER scene (E04 UNKNOWN memories and E05 MOCK sources travel as PAPER notes; no official unlock)';
 world();movement();inspect();sketch();thoughts();notebook();survey();renderGround();renderSightline();renderLanternWorld();renderFieldQuestion();
}
$('lantern-first').addEventListener('click',()=>{lampLayer='first';renderLanternWorld();});
$('lantern-now').addEventListener('click',()=>{lampLayer='now';renderLanternWorld();});
$('start').addEventListener('click',()=>act({type:'start'}));
$('revisit').addEventListener('click',()=>navigate('lantern'));
$('back').addEventListener('click',()=>navigate('hill'));
$('restart').addEventListener('click',()=>navigate('restart'));
$('blank-board').addEventListener('click',()=>navigate('blank'));
$('notes-board').addEventListener('click',()=>navigate('notes'));
window.addEventListener('resize',world);
render();
