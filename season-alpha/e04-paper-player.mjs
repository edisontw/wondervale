// Separate Alpha/PAPER player route. It uses the existing E04 chronology and
// E04→E05 publisher; it is intentionally not linked from the Alpha launcher.
import {
  DRAFT_KEY,dispatch,fresh,draftPayload,restoreDraft,
  chronicleProjection,timelineSupported
} from '../engine/s01e04-chronology.mjs';
import {MEMORIES} from '../engine/arc1-memory-station-handoff-model.mjs';
import {E02_KEY,E03_KEY,E04_KEY,e04Handoff} from '../engine/s01e04-handoff.mjs';
import {E04_ALPHA_PACK} from './e04-script-model.mjs';
import {
  ALPHA_HANDOFF_KEY,publishE04AlphaHandoff,validateE04AlphaHandoff
} from './e04-e05-handoff.mjs';

const $=id=>document.getElementById(id);
const readJson=key=>{
  try{
    const text=localStorage.getItem(key);
    return text===null?null:JSON.parse(text);
  }catch{return null;}
};
const gate=e04Handoff(readJson(E02_KEY),readJson(E03_KEY));
if(!gate.ready){
  $('blocked').hidden=false;
}else{
  const upstreamBaseline={e02:localStorage.getItem(E02_KEY),e03:localStorage.getItem(E03_KEY)};
  const priorDraft=localStorage.getItem(DRAFT_KEY);
  let expectedDraft=priorDraft;
  let state=restoreDraft(readJson(DRAFT_KEY),E04_ALPHA_PACK,'draft_preview');
  let paused=false;
  let storageConflict=false;

  const upstreamCurrent=()=>{
    if(localStorage.getItem(E02_KEY)!==upstreamBaseline.e02||
       localStorage.getItem(E03_KEY)!==upstreamBaseline.e03)return false;
    return e04Handoff(readJson(E02_KEY),readJson(E03_KEY)).ready;
  };
  const createButton=(label,action,disabled=false,pressed=null,focusKey='')=>{
    const button=document.createElement('button');
    button.type='button';button.textContent=label;
    button.dataset.action=action.type;
    for(const key of ['which','id','slot'])if(action[key]!==undefined)button.dataset[key]=action[key];
    if(focusKey)button.dataset.focusKey=focusKey;
    button.disabled=disabled;
    if(pressed!==null)button.setAttribute('aria-pressed',String(pressed));
    button.addEventListener('click',()=>apply(action,focusKey));
    return button;
  };
  const focusAfter=key=>{
    if(!key)return;
    const target=key.startsWith('place:')
      ?[...document.querySelectorAll('[data-focus-key]')].find(node=>
        node.dataset.focusKey===key&&!node.disabled&&!node.hidden)
      :$(key);
    if(target&&!target.disabled&&!target.hidden)target.focus();
  };
  const saveDraft=next=>{
    const payload=draftPayload(next);
    if(!payload)return {ok:true};
    try{
      if(localStorage.getItem(DRAFT_KEY)!==expectedDraft)return {ok:false,conflict:true};
      const text=JSON.stringify(payload);
      localStorage.setItem(DRAFT_KEY,text);
      if(localStorage.getItem(DRAFT_KEY)!==text)return {ok:false};
      expectedDraft=text;
      return {ok:true};
    }catch{return {ok:false};}
  };
  const apply=(action,focusKey='')=>{
    if(paused||!upstreamCurrent()){
      paused=true;render();$('status').focus();return;
    }
    const before=JSON.stringify(state);
    const next=dispatch(state,action,E04_ALPHA_PACK);
    if(JSON.stringify(next)===before)return;
    const saved=saveDraft(next);
    if(!saved.ok){
      storageConflict=Boolean(saved.conflict);render();$('status').focus();return;
    }
    state=next;
    render();
    if(state.phase==='completed')publish();
    focusAfter(focusKey);
  };
  const publish=()=>{
    if(!upstreamCurrent()){
      paused=true;render();$('status').focus();return;
    }
    const href=publishE04AlphaHandoff(state,localStorage);
    const hash=href?.slice(href.indexOf('#'))||'';
    const handoff=hash?validateE04AlphaHandoff(hash,localStorage):null;
    $('completion').hidden=false;
    $('handoff-status').hidden=false;
    $('handoff-status').textContent=handoff
      ?'The existing replay check accepted this noncanonical E05 PAPER handoff.'
      :'No replay-validated E05 PAPER handoff was produced.';
    if(handoff){
      $('e05-handoff').href=href;
      $('e05-handoff').hidden=false;
    }
    $('boundary').hidden=false;
    $('boundary').textContent=`E04 canonical events: ${chronicleProjection(state,E04_ALPHA_PACK).canonicalEvents.length} · E04 production completion: false · E04_KEY set: ${localStorage.getItem(E04_KEY)!==null}`;
  };

  const inspectMemory=(which,memory)=>{
    const article=document.createElement('article');
    const heading=document.createElement('h3');heading.textContent=memory.speaker;
    const inspected=state.memoryViewed.includes(which);
    article.append(heading,createButton(inspected?'Memory inspected':'Inspect memory',
      {type:'inspect-memory',which},inspected,null,`memory-quote-${which}`));
    if(inspected){
      const quote=document.createElement('blockquote');quote.id=`memory-quote-${which}`;
      quote.tabIndex=-1;quote.textContent=memory.text;
      const source=document.createElement('small');source.textContent=memory.sourceId;
      article.append(quote,source);
    }
    $('memories').append(article);
  };
  const render=()=>{
    $('app').hidden=false;
    $('status').textContent=paused
      ?'An earlier chapter checkpoint changed. Return to Riverside and Market Lane before continuing.'
      :storageConflict
        ?'The saved draft changed in another tab. Reload this page before continuing.'
        :'Inspect both memories and the paper clue. The clue orders the papers; the memories and photo may stay undated.';
    $('status').setAttribute('role',paused||storageConflict?'alert':'status');

    $('memories').replaceChildren();
    for(const which of ['station','garden'])inspectMemory(which,MEMORIES[which]);

    const cards=$('cards');cards.replaceChildren();
    for(const card of E04_ALPHA_PACK.cards){
      const article=document.createElement('article');
      const heading=document.createElement('h3');heading.textContent=card.label;
      const kind=document.createElement('p');kind.className='kind';kind.textContent=card.kind;
      const inspected=state.cardViewed.includes(card.id);
      article.append(heading,kind,createButton(inspected?'Inspected':'Inspect source',
        {type:'inspect-card',id:card.id},inspected,null,`place:${card.id}:earlier`));
      if(inspected){
        const choices=document.createElement('div');choices.className='choices';
        choices.setAttribute('role','group');choices.setAttribute('aria-label','Time position for '+card.label);
        for(const [slot,label] of [['earlier','Earlier'],['later','Later'],['uncertain','Not sure yet']])
          choices.append(createButton(label,{type:'place',id:card.id,slot},state.phase==='completed',
            state.slots[card.id]===slot,`place:${card.id}:${slot}`));
        article.append(choices);
      }
      cards.append(article);
    }

    const clues=$('clues');clues.replaceChildren();
    for(const clue of E04_ALPHA_PACK.clues){
      const article=document.createElement('article');
      const heading=document.createElement('h3');heading.textContent=clue.label;
      const inspected=state.clueViewed.includes(clue.id);
      article.append(heading,createButton(inspected?'Clue inspected':'Inspect clue',
        {type:'inspect-clue',id:clue.id},inspected,null,'clue-copy'));
      if(inspected){
        const text=document.createElement('p');text.id='clue-copy';text.tabIndex=-1;
        text.textContent=clue.text;article.append(text);
      }
      clues.append(article);
    }

    const memoriesReady=['station','garden'].every(key=>state.memoryViewed.includes(key));
    const clueReady=state.clueViewed.includes(E04_ALPHA_PACK.relativeOrder.basis);
    const orderReady=timelineSupported(state,E04_ALPHA_PACK);
    $('explain').disabled=!memoriesReady||!clueReady||!orderReady||state.phase==='completed'||paused;
    $('chronicle').disabled=state.phase!=='chronicle'||paused;
    $('finish').disabled=state.phase!=='ready_to_finish'||paused;
    const allPlaced=E04_ALPHA_PACK.cards.every(card=>Object.hasOwn(state.slots,card.id));
    const needsOrderReview=allPlaced&&!orderReady&&state.phase!=='completed';
    $('review-feedback').hidden=!needsOrderReview&&!state.explanation;
    $('review-feedback').textContent=needsOrderReview
      ?'All source cards have a position, but the draft timeline still needs review. Compare the clues and your choices; no answer has been selected for you.'
      :state.explanation?'A supported relative order can be recorded. Unknown dates remain unknown.':'';

    $('chronicle-panel').hidden=!state.chronicleSeen;
    if(state.chronicleSeen){
      const summary=chronicleProjection(state,E04_ALPHA_PACK);
      $('chronicle-order').replaceChildren();
      for(const [label,id] of [['Earlier',summary.relativeOrder?.earlier],['Later',summary.relativeOrder?.later]]){
        if(!id)continue;
        const item=document.createElement('li');
        item.textContent=E04_ALPHA_PACK.cards.find(card=>card.id===id)?.label||id;
        item.prepend(document.createTextNode(label+': '));$('chronicle-order').append(item);
      }
      $('chronicle-uncertain').replaceChildren();
      for(const id of summary.uncertain){
        const item=document.createElement('li');
        item.textContent=E04_ALPHA_PACK.cards.find(card=>card.id===id)?.label||id;
        $('chronicle-uncertain').append(item);
      }
    }
    $('completion').hidden=state.phase!=='completed';
    $('handoff-status').hidden=state.phase!=='completed';
    $('e05-handoff').hidden=state.phase!=='completed'||!$('e05-handoff').href.includes('#alpha-e04-e05=');
    $('boundary').hidden=state.phase!=='completed';
  };

  $('explain').addEventListener('click',()=>apply({
    type:'explain',kind:'different_times',basis:E04_ALPHA_PACK.relativeOrder.basis
  },'chronicle'));
  $('chronicle').addEventListener('click',()=>apply({type:'chronicle'},'chronicle-heading'));
  $('finish').addEventListener('click',()=>apply({type:'finish'},'e05-handoff'));
  window.addEventListener('storage',event=>{
    if([E02_KEY,E03_KEY].includes(event.key)&&!upstreamCurrent()){
      paused=true;render();$('status').focus();
    }else if(event.key===DRAFT_KEY&&event.newValue!==expectedDraft){
      paused=true;storageConflict=true;render();$('status').focus();
    }
  });

  render();
  if(state.phase==='completed')publish();
}
