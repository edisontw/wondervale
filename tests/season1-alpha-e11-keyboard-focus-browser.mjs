// Keyboard focus stays on E11's rebuilt FIRST/NOW trace control inside Alpha.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import * as E11 from '../engine/s01e11-authoring-prototype.mjs';
import {decodeLoopTransfer,encodeLoopTransfer} from '../authoring-labs/e10-e11-scene-transfer.mjs';
import {paperLoopFixture} from './fixtures/season1-e03-e11-paper.mjs';

const base=process.env.WONDERVALE_ALPHA_TEST_URL||'http://127.0.0.1:4174';
const upstreamLoop=decodeLoopTransfer(paperLoopFixture());
assert.ok(upstreamLoop,'the existing E04–E10 PAPER replay fixture validates');

function reviewedE11(){
 let state=E11.fresh();
 const act=(type,extra={})=>{state=E11.dispatch(state,{type,...extra});};
 act('place',{tokenId:'access',cells:['1,1','1,2']});
 act('place',{tokenId:'quiet',cells:['0,1']});
 act('place',{tokenId:'activity',cells:['0,2']});
 act('test-user',{userId:'quiet_reader'});act('test-user',{userId:'activity_group'});
 act('snapshot-trial');
 act('place',{tokenId:'activity',cells:['2,1']});
 act('test-user',{userId:'quiet_reader'});act('test-user',{userId:'activity_group'});
 act('snapshot-trial');
 act('compare-trials',{first:'trial-1',second:'trial-2'});
 act('cite-earlier',{discoveryId:'e10_needs'});
 for(const edgeId of ['square-market','market-common','common-square'])act('add-loop-edge',{edgeId});
 act('check-loop');act('review-preview');
 assert.equal(E11.projection(state)?.reviewed,true);
 return state;
}

const fragment=encodeLoopTransfer(upstreamLoop.e10,reviewedE11(),upstreamLoop.upstream);
assert.ok(fragment,'the reviewed E11 PAPER model encodes against replay-checked upstream');

const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:568,height:320},reducedMotion:'reduce'});
try{
 const page=await context.newPage(),errors=[],nonLocal=[];
 const origin=new URL(base).origin;
 page.on('pageerror',error=>errors.push(error.message));
 page.on('request',request=>{if(!request.url().startsWith(origin+'/')&&!request.url().startsWith('data:'))nonLocal.push(request.url());});
 const focus=()=>page.evaluate(()=>{
  const describe=element=>{
   if(!element)return null;
   const rect=element.getBoundingClientRect(),style=getComputedStyle(element);
   return {tag:element.tagName,id:element.id||'',label:(element.getAttribute('aria-label')||element.innerText||element.textContent||'').replace(/\s+/g,' ').trim(),
    focusVisible:element.matches(':focus-visible'),visible:rect.width>0&&rect.height>0&&style.display!=='none'&&style.visibility!=='hidden'};
  };
  const top=document.activeElement;
  if(top?.tagName==='IFRAME'){
   const frameRect=top.getBoundingClientRect(),child=describe(top.contentDocument?.activeElement);
   if(child){const rect=top.contentDocument.activeElement.getBoundingClientRect();child.topLevelVisible=
    frameRect.x+rect.x>=0&&frameRect.y+rect.y>=0&&frameRect.x+rect.x+rect.width<=innerWidth&&frameRect.y+rect.y+rect.height<=innerHeight;}
   return {where:'frame',frameKey:top.dataset.frameKey,child};
  }
  return {where:'parent',parent:describe(top)};
 });
 async function tabTo(label,{where='frame',frameKey='e11',direction='Tab',limit=220}={}){
  const matches=snapshot=>where==='parent'?snapshot.where==='parent'&&(snapshot.parent?.label||'').includes(label):
   snapshot.where==='frame'&&snapshot.frameKey===frameKey&&(snapshot.child?.label||'').includes(label);
  let snapshot=await focus();
  if(matches(snapshot))return {snapshot,tabs:0};
  for(let tabs=1;tabs<=limit;tabs++){
   await page.keyboard.press(direction);snapshot=await focus();
   if(matches(snapshot))return {snapshot,tabs};
  }
  throw new Error('Keyboard could not reach '+label+'; last focus '+JSON.stringify(snapshot));
 }

 await page.goto(base+'/season-alpha/');
 const e11Step=await tabTo('Open scene 12: E11',{where:'parent'});
 assert.ok(e11Step.snapshot.parent?.focusVisible,'the Alpha E11 scene step receives visible keyboard focus');
 await page.keyboard.press('Enter');
 await page.getByText('Scene 12 of 12').waitFor();
 const frame=page.locator('iframe[data-frame-key="e11"]');
 const priorLoad=Number(await frame.getAttribute('data-load-count'));
 // Test setup only: put the already replay-validated PAPER fixture in E11's URL.
 await frame.evaluate((element,hash)=>{const url=new URL('../e11-scene/',location.href);url.hash=hash.slice(1);element.src=url.href;},fragment);
 await page.waitForFunction(count=>{
  const element=document.querySelector('iframe[data-frame-key="e11"]');
  return element?.dataset.loaded==='true'&&Number(element.dataset.loadCount)>count;
 },priorLoad);
 const e11=page.frameLocator('iframe[data-frame-key="e11"]');
 await e11.locator('#revisit').waitFor({state:'visible'});
 await e11.locator('#alpha-parent-nav-skip').waitFor();
 assert.equal(await e11.locator('#alpha-parent-nav-skip').count(),1);
 assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[],'the PAPER fixture does not write browser storage');

 const skip=await tabTo('Skip to Alpha scene navigation');
 assert.ok(skip.snapshot.child?.focusVisible,'the embedded E11 parent-navigation skip is visibly focused');
 const activity=await tabTo('Trace activity group');
 assert.ok(activity.snapshot.child?.focusVisible,'the FIRST/NOW choice is visibly focused before activation');
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>{
  const frame=document.querySelector('iframe[data-frame-key="e11"]');
  return frame?.contentDocument?.querySelector('#revisit-focus button[aria-pressed="true"]')?.textContent==='Trace activity group';
 });
 const afterActivity=await focus();
 assert.deepEqual(afterActivity,{where:'frame',frameKey:'e11',child:{tag:'BUTTON',id:'',label:'Trace activity group',focusVisible:true,visible:true,topLevelVisible:true}},
  'keyboard activation keeps visible focus on the re-created FIRST/NOW choice');
 assert.equal(await e11.locator('#revisit-first').getAttribute('aria-label'),'FIRST fictional paper board for Activity group');
 assert.equal(await e11.locator('#revisit-now').getAttribute('aria-label'),'NOW fictional paper board for Activity group');

 const quiet=await tabTo('Trace quiet reader',{direction:'Shift+Tab'});
 assert.ok(quiet.snapshot.child?.focusVisible,'Shift+Tab moves to the other FIRST/NOW choice');
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>{
  const frame=document.querySelector('iframe[data-frame-key="e11"]');
  return frame?.contentDocument?.querySelector('#revisit-focus button[aria-pressed="true"]')?.textContent==='Trace quiet reader';
 });
 const afterQuiet=await focus();
 assert.deepEqual(afterQuiet,{where:'frame',frameKey:'e11',child:{tag:'BUTTON',id:'',label:'Trace quiet reader',focusVisible:true,visible:true,topLevelVisible:true}},
  'reverse keyboard activation also keeps visible focus on the re-created choice');
 assert.equal(await e11.locator('#chronicle').evaluate(element=>element.textContent.includes('canonical events: 0; unlocks: 0')),true);
 assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
 assert.deepEqual(nonLocal,[],'the focused browser path stays on the isolated localhost origin');
 assert.deepEqual(errors,[],'no browser page errors');
 await page.screenshot({path:'/tmp/wondervale-e11-keyboard-focus-after-fix.png'});
 console.log(JSON.stringify({result:'PASS',viewport:'568x320',entry:'Alpha E11 iframe with the existing replay-validated PAPER fixture; no production state or storage seeded',
  parentEntryTabs:e11Step.tabs,skipTabs:skip.tabs,traceTabs:activity.tabs,selected:['Trace activity group','Trace quiet reader'],
  focusAfterEnter:[afterActivity,afterQuiet],productionUnlocks:0,localStorageKeys:0,nonLocalRequests:nonLocal.length,pageErrors:errors.length},null,2));
}finally{await context.close();await browser.close();}
