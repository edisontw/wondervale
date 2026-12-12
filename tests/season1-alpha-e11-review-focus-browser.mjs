// Keyboard review in E11 transfers focus to the new parent Alpha Chronicle.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {fresh as fresh02,dispatch as dispatch02,payload as payload02} from '../engine/s01e02.mjs';
import {fresh as fresh03,dispatch as dispatch03,payload as payload03} from '../engine/s01e03.mjs';
import {DRAFT_KEY,fresh as freshChronology,dispatch as dispatchChronology} from '../engine/s01e04-chronology.mjs';
import {E02_KEY,E03_KEY} from '../engine/s01e04-handoff.mjs';
import {E04_ALPHA_PACK} from '../season-alpha/e04-script-model.mjs';
import {publishE04AlphaHandoff,validateE04AlphaHandoff} from '../season-alpha/e04-e05-handoff.mjs';
import {ALPHA_E05_E06_KEY} from '../season-alpha/alpha-chronicle.mjs';
import * as E11 from '../engine/s01e11-authoring-prototype.mjs';
import {encodeStationGardenTransfer} from '../authoring-labs/e05-e06-scene-transfer.mjs';
import {decodeLoopTransfer,encodeLoopTransfer} from '../authoring-labs/e10-e11-scene-transfer.mjs';
import {sevenSceneUpstream} from './fixtures/season1-e04-e09-paper.mjs';
import {paperLoopFixture} from './fixtures/season1-e03-e11-paper.mjs';

const base=process.env.WONDERVALE_ALPHA_TEST_URL||'http://127.0.0.1:4174';
const drain02=s=>{while(s.queue.length)s=dispatch02(s,{type:'next'});return s;};
const drain03=s=>{while(s.queue.length)s=dispatch03(s,{type:'next'});return s;};
const move03=s=>{while(s.travel.length)s=dispatch03(s,{type:'step',to:s.travel[0]});return s;};

function readyE02(){
 let s=fresh02();const act=a=>{s=drain02(dispatch02(s,a));};
 act({type:'begin'});act({type:'go',to:'oldStones'});act({type:'inspect',what:'stones'});act({type:'close-detail'});
 act({type:'go',to:'lookoutView'});act({type:'inspect',what:'gap'});act({type:'close-detail'});
 act({type:'notebook'});act({type:'fact',choice:'gap'});act({type:'revision',choice:'A'});
 act({type:'market'});act({type:'chronicle'});act({type:'finish'});return s;
}
function readyE03(){
 let s=drain03(dispatch03(fresh03(),{type:'begin',ready:true}));
 const deliver=state=>drain03(dispatch03(move03(dispatch03(state,{type:'take-route',route:'L'})),{type:'deliver'}));
 s=deliver(s);s=drain03(move03(dispatch03(s,{type:'return'})));
 s=deliver(s);s=dispatch03(s,{type:'inspect',what:'S'});s=drain03(dispatch03(s,{type:'compare',reason:'steps'}));
 s=drain03(move03(dispatch03(s,{type:'return'})));s=deliver(s);s=drain03(move03(dispatch03(s,{type:'return'})));
 for(const kind of ['WALK','CART'])s=drain03(dispatch03(s,{type:'sign',kind,to:'L'}));
 s=move03(dispatch03(s,{type:'go-glyph'}));s=drain03(dispatch03(s,{type:'glyph'}));
 for(const which of ['station','garden'])s=drain03(dispatch03(s,{type:'memory',which}));
 s=drain03(dispatch03(s,{type:'chronicle'}));return dispatch03(s,{type:'finish'});
}
class MemoryStorage{
 data=new Map();getItem(key){return this.data.get(key)??null;}
 setItem(key,value){this.data.set(key,String(value));}
 removeItem(key){this.data.delete(key);}
}
function completeE04(){
 let s=freshChronology(E04_ALPHA_PACK);const act=a=>{s=dispatchChronology(s,a,E04_ALPHA_PACK);};
 for(const which of ['station','garden'])act({type:'inspect-memory',which});
 for(const id of ['station-route-copy','garden-route-update','undated-way-photo'])act({type:'inspect-card',id});
 act({type:'inspect-clue',id:'version-mark'});
 act({type:'place',id:'station-route-copy',slot:'earlier'});
 act({type:'place',id:'garden-route-update',slot:'later'});
 act({type:'place',id:'undated-way-photo',slot:'uncertain'});
 act({type:'explain',kind:'different_times',basis:'version-mark'});
 act({type:'chronicle'});act({type:'finish'});return s;
}
function alphaPrerequisiteFixture(){
 const storage=new MemoryStorage();
 storage.setItem(E02_KEY,JSON.stringify(payload02(readyE02())));
 storage.setItem(E03_KEY,JSON.stringify(payload03(readyE03())));
 storage.setItem(DRAFT_KEY,JSON.stringify(completeE04()));
 assert.ok(publishE04AlphaHandoff(JSON.parse(storage.getItem(DRAFT_KEY)),storage));
 const upstream=sevenSceneUpstream();
 const stationHash=encodeStationGardenTransfer(upstream.e05,upstream.e06);
 const e04=validateE04AlphaHandoff(null,storage);assert.ok(e04);
 storage.setItem(ALPHA_E05_E06_KEY,JSON.stringify({v:1,e04:e04.record,hash:stationHash}));
 return [...storage.data.entries()];
}
function readyForReview(){
 let state=E11.fresh();const act=(type,extra={})=>{state=E11.dispatch(state,{type,...extra});};
 act('place',{tokenId:'access',cells:['1,1','1,2']});
 act('place',{tokenId:'quiet',cells:['0,1']});act('place',{tokenId:'activity',cells:['0,2']});
 act('test-user',{userId:'quiet_reader'});act('test-user',{userId:'activity_group'});act('snapshot-trial');
 act('place',{tokenId:'activity',cells:['2,1']});
 act('test-user',{userId:'quiet_reader'});act('test-user',{userId:'activity_group'});act('snapshot-trial');
 act('compare-trials',{first:'trial-1',second:'trial-2'});
 act('cite-earlier',{discoveryId:'e10_needs'});
 for(const edgeId of ['square-market','market-common','common-square'])act('add-loop-edge',{edgeId});
 act('check-loop');
 assert.equal(E11.projection(state)?.reviewed,false);
 return state;
}

const upstreamLoop=decodeLoopTransfer(paperLoopFixture());
assert.ok(upstreamLoop,'the existing E04–E10 PAPER replay fixture validates');
const fragment=encodeLoopTransfer(upstreamLoop.e10,readyForReview(),upstreamLoop.upstream);
assert.ok(fragment,"the E11 fixture is ready for the child's real Review action");

const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:568,height:320},reducedMotion:'reduce'});
try{
 const page=await context.newPage(),errors=[],nonLocal=[];
 const origin=new URL(base).origin;
 page.on('pageerror',error=>errors.push(error.message));
 page.on('request',request=>{if(!request.url().startsWith(origin+'/')&&!request.url().startsWith('data:'))nonLocal.push(request.url());});
 const focus=()=>page.evaluate(()=>{
  const describe=element=>{
   if(!element)return null;const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
   return {tag:element.tagName,id:element.id||'',label:(element.getAttribute('aria-label')||element.innerText||element.textContent||'').replace(/\s+/g,' ').trim(),
    focusVisible:element.matches(':focus-visible'),rect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},
    keyboardIndicator:element.hasAttribute('data-alpha-keyboard-focus'),outlineStyle:style.outlineStyle,
    outlineWidth:parseFloat(style.outlineWidth),visible:rect.width>0&&rect.height>0&&style.display!=='none'&&style.visibility!=='hidden'};
  };
  const top=document.activeElement;
  if(top?.tagName==='IFRAME')return {where:'frame',frameKey:top.dataset.frameKey,child:describe(top.contentDocument?.activeElement)};
  return {where:'parent',parent:describe(top)};
 });
 async function tabTo(label,{where='frame',frameKey='e11',direction='Tab',limit=220}={}){
  const matches=snapshot=>where==='parent'?snapshot.where==='parent'&&(snapshot.parent?.label||'').includes(label):
   snapshot.where==='frame'&&snapshot.frameKey===frameKey&&(snapshot.child?.label||'').includes(label);
  let snapshot=await focus();if(matches(snapshot))return {snapshot,tabs:0};
  for(let tabs=1;tabs<=limit;tabs++){
   await page.keyboard.press(direction);snapshot=await focus();
   if(matches(snapshot))return {snapshot,tabs};
  }
  throw new Error('Keyboard could not reach '+label+'; last focus '+JSON.stringify(snapshot));
 }

 await page.goto(base+'/season-alpha/');
 await page.evaluate(entries=>{localStorage.clear();for(const [key,value] of entries)localStorage.setItem(key,value);},alphaPrerequisiteFixture());
 await page.reload();
 const slot=await tabTo('Open scene 12: E11',{where:'parent'});
 assert.ok(slot.snapshot.parent?.focusVisible,'the E11 scene step receives visible keyboard focus');
 await page.keyboard.press('Enter');await page.getByText('Scene 12 of 12').waitFor();
 const frame=page.locator('iframe[data-frame-key="e11"]'),priorLoad=Number(await frame.getAttribute('data-load-count'));
 await frame.evaluate((element,hash)=>{const url=new URL('../e11-scene/',location.href);url.hash=hash.slice(1);element.src=url.href;},fragment);
 await page.waitForFunction(count=>{const element=document.querySelector('iframe[data-frame-key="e11"]');
  return element?.dataset.loaded==='true'&&Number(element.dataset.loadCount)>count;},priorLoad);
 const e11=page.frameLocator('iframe[data-frame-key="e11"]');
 await e11.locator('#review-controls button').waitFor({state:'visible'});
 assert.equal(await e11.locator('#review-controls button').isDisabled(),false);
 assert.equal(await page.locator('#alpha-chronicle').isVisible(),false,'the parent Chronicle is not shown before E11 review');
 const beforeKeys=await page.evaluate(()=>Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)]));
 const productionKeys=await page.evaluate(()=>['wondervale-s01e04-progress-v1','wondervale-s01e05-progress-v1','wondervale-s01e11-progress-v1']
  .map(key=>[key,localStorage.getItem(key)]));
 assert.deepEqual(productionKeys.map(([,value])=>value),[null,null,null]);
 const review=await tabTo('Review NONCANONICAL finale');
 assert.ok(review.snapshot.child?.focusVisible,'E11 review action has visible keyboard focus');
 await page.keyboard.press('Enter');
 await page.locator('#alpha-chronicle').waitFor({state:'visible'});
 assert.equal(await page.locator('#alpha-chronicle-entries li').count(),10);
 assert.equal(await e11.locator('#chronicle').evaluate(element=>element.textContent.includes('canonical events: 0; unlocks: 0')),true);
 assert.equal(await page.locator('#alpha-chronicle-persistence').innerText(),'This E11 PAPER result is not saved when you close this page.');
 const afterReview=await focus();
 await page.screenshot({path:'/tmp/wondervale-e11-parent-review-focus-after.png'});
 assert.equal(afterReview.where,'parent');
 assert.equal(afterReview.parent?.id,'alpha-chronicle-heading');
 assert.equal(afterReview.parent?.label,"Season 1 Alpha Chronicle · Milo's PAPER world");
 assert.ok(afterReview.parent?.keyboardIndicator,'the trusted keyboard review marks the parent heading for visible focus');
 assert.equal(afterReview.parent?.outlineStyle,'solid');
 assert.ok(afterReview.parent?.outlineWidth>=3,'the parent Chronicle heading has a visible 3px focus outline');
 assert.ok(afterReview.parent?.visible,'the newly shown parent heading is visible');
 const headingBounds=await page.locator('#alpha-chronicle-heading').evaluate(element=>{
  const rect=element.getBoundingClientRect();return {left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom,width:rect.width,height:rect.height};
 });
 assert.ok(headingBounds.left>=0&&headingBounds.top>=0&&headingBounds.right<=568&&headingBounds.bottom<=320,
  'the focused Chronicle heading is inside the 568x320 parent viewport: '+JSON.stringify(headingBounds));
 await page.keyboard.press('Shift+Tab');
 const reverse=await focus();
 assert.equal(reverse.where,'parent');assert.equal(reverse.parent?.id,'previous-scene');
 assert.ok(reverse.parent.focusVisible&&reverse.parent.visible,'Shift+Tab reaches the visible Previous scene control without navigating');
 assert.equal(await page.locator('#alpha-chronicle-heading').evaluate(element=>element.hasAttribute('data-alpha-keyboard-focus')),false,
  'the explicit keyboard outline clears when focus leaves the heading');
 assert.equal(await page.locator('#scene-position').innerText(),'Scene 12 of 12','Shift+Tab does not activate the scene control');
 assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)])),beforeKeys,
  'the child review does not add or rewrite storage');
 assert.deepEqual(productionKeys.map(([,value])=>value),[null,null,null]);
 assert.deepEqual(nonLocal,[],'all requests stay on the local Alpha origin');
 assert.deepEqual(errors,[],'no browser page errors');
 console.log(JSON.stringify({result:'PASS',viewport:'568x320',parentEntryTabs:slot.tabs,reviewTabs:review.tabs,
  tabsFromReviewActionToChronicleFocus:0,focusAfterReview:afterReview,chronicleEntries:10,
  shiftTabTo:reverse.parent.label,storageUnchanged:true,
  productionKeysNull:true,canonicalEvents:0,unlocks:0,externalRequests:0,pageErrors:0},null,2));
}finally{await context.close();await browser.close();}
