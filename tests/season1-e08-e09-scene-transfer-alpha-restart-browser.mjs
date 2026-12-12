import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import * as E09 from '../e09-scene/scene-model.mjs';
import {encodeHillTransfer} from '../authoring-labs/e08-e09-scene-transfer.mjs';
import {sevenSceneUpstream} from './fixtures/season1-e04-e09-paper.mjs';

const base=process.env.TEST_BASE_URL||'http://127.0.0.1:4173';
const upstream=sevenSceneUpstream();
const fixture=encodeHillTransfer(upstream.e08,E09.fresh(),upstream.e07,upstream.e06);
assert.ok(fixture,'the existing E06–E08 replay fixture supplies a strict E09 Alpha entry');

const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:568,height:320}});
 try{
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/season-alpha/');
  const initialStorage=await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length}));
  assert.deepEqual(initialStorage,{local:0,session:0});
  await page.evaluate(()=>{
   window.__e09RestartMessages=[];
   window.addEventListener('message',event=>{
    if(event.data?.type!=='wondervale-alpha-e09-restart')return;
    const source=[...document.querySelectorAll('iframe')].find(frame=>frame.contentWindow===event.source);
    window.__e09RestartMessages.push({sourceKey:source?.dataset.frameKey||null});
   },true);
  });
  await page.locator('.scene-step[data-slot="10"]').click();
  const e09Frame=page.locator('iframe[data-frame-key="e09"]');
  await page.waitForFunction(()=>document.querySelector('iframe[data-frame-key="e09"]')?.dataset.loaded==='true');
  const priorLoads=Number(await e09Frame.getAttribute('data-load-count'));
  await e09Frame.evaluate((frame,hash)=>{
   const url=new URL('../e09-scene/?alpha-restart-confirm-test=1',location.href);
   url.hash=hash;
   frame.src=url.href;
  },fixture);
  await page.waitForFunction(previous=>{
   const frame=document.querySelector('iframe[data-frame-key="e09"]');
   return Number(frame?.dataset.loadCount)>previous&&frame.contentWindow.location.hash.startsWith('#paper-hill=');
  },priorLoads);
  await page.waitForFunction(()=>document.querySelector('iframe[data-frame-key="e09"]')?.contentDocument?.querySelector('#stage')?.textContent.includes('E09 opening'));
  const e09=page.frameLocator('iframe[data-frame-key="e09"]');
  assert.equal(await e09.locator('#e08-return').isVisible(),true,'the replayed E08 context is present');
  const hit=async(frame,key)=>{
   const button=frame.locator(`[data-key="${key}"]`);
   assert.equal(await button.isDisabled(),false,`${key} is enabled by the real player state`);
   await button.click();
  };
  await hit(e09,'start');
  for(const key of ['inspect-entry_note','walk-signpost','inspect-boundary_sign',
   'walk-fence_view','walk-upper_closed','inspect-disturbed_ground','walk-signpost',
   'walk-lower_bend','inspect-runoff_marks','walk-overlook','inspect-distant_symbol',
   'mark-steps_base:signpost','mark-signpost:lower_bend','mark-lower_bend:overlook',
   'check-route','compare-symbol','review','finish-preview'])await hit(e09,key);
  assert.equal(await e09.locator('#e10-paper').isVisible(),true,'E09 UI earned the dependent E10 handoff');
  assert.match(await e09.locator('#hook').innerText(),/E10 remains NOT UNLOCKED/);
  await e09.locator('#e10-paper').click();
  await page.waitForFunction(()=>document.querySelector('#scene-position')?.textContent==='Scene 11 of 12');
  await page.waitForFunction(()=>document.querySelector('iframe[data-frame-key="e10"]')?.contentDocument?.querySelector('#hill-context')?.textContent.includes('Milo inspected'));
  const e10Frame=page.locator('iframe[data-frame-key="e10"]');
  const e10=page.frameLocator('iframe[data-frame-key="e10"]');
  await e10.locator('[data-action="start"]').click();
  await e10.locator('[data-action="compare-symbol"]').click();
  await e10.locator('[data-action="walk"][data-value="stone_edge"]').click();
  await e10.locator('[data-action="inspect"][data-value="surface"]').click();
  const e10BeforeRestart=await e10.locator('#stage').innerText();
  assert.match(e10BeforeRestart,/Milo: stone edge/i,'E10 contains actual partial UI work');
  const e10Href=await e10Frame.evaluate(frame=>frame.contentWindow.location.href);
  const e10Loads=Number(await e10Frame.getAttribute('data-load-count'));

  await page.locator('#previous-scene').click();
  await page.waitForFunction(()=>document.querySelector('#scene-position')?.textContent==='Scene 10 of 12');
  assert.match(await e09.locator('#stage').innerText(),/finished/);
  assert.equal(await e09.locator('#e10-paper').isVisible(),true);

  const expected='Restart E09? This clears E09 and any later PAPER work (E10–E11). Earlier scenes stay.';
  const cancelDialogPromise=page.waitForEvent('dialog',{timeout:2000});
  const cancelClick=e09.locator('#restart').click();
  const cancelDialog=await cancelDialogPromise;
  assert.equal(cancelDialog.type(),'confirm');
  assert.equal(cancelDialog.message(),expected);
  await cancelDialog.dismiss();
  await cancelClick;
  assert.equal(await e09.locator('#e10-paper').isVisible(),true,'Cancel keeps the earned E10 link');
  assert.equal(await e10.locator('#stage').innerText(),e10BeforeRestart,'Cancel preserves downstream E10 work');
  assert.equal(await e10Frame.evaluate(frame=>frame.contentWindow.location.href),e10Href);
  assert.equal(Number(await e10Frame.getAttribute('data-load-count')),e10Loads,
   'Cancel causes no parent downstream reload');
  assert.deepEqual(await page.evaluate(()=>window.__e09RestartMessages),[],
   'Cancel sends no E09 restart message to the parent');

  const acceptDialogPromise=page.waitForEvent('dialog');
  const acceptClick=e09.locator('#restart').click();
  const acceptDialog=await acceptDialogPromise;
  assert.equal(acceptDialog.message(),expected);
  await acceptDialog.accept();
  await acceptClick;
  await page.waitForFunction(()=>window.__e09RestartMessages?.length===1);
  assert.deepEqual(await page.evaluate(()=>window.__e09RestartMessages),[{sourceKey:'e09'}],
   'Continue sends the restart message from E09');
  await page.waitForFunction(previous=>{
   const frame=document.querySelector('iframe[data-frame-key="e10"]');
   return Number(frame?.dataset.loadCount)>previous&&
    new URL(frame.contentWindow.location.href).pathname.endsWith('/e10-scene/')&&
    !new URL(frame.contentWindow.location.href).hash&&
    frame.contentDocument?.querySelector('#hill-context')?.textContent.includes('No E09 PAPER survey linked');
  },e10Loads);
  assert.equal(await e09.locator('#e08-return').isVisible(),true,'E09 restart retains the upstream E08 context');
  assert.equal(await e09.locator('#e10-paper').isVisible(),false,'E09 restart withdraws its old E10 handoff');
  assert.equal(await e10.locator('#e09-return').isVisible(),false,'E10 no longer consumes stale E09 history');
  assert.equal(await e10.locator('#e11-paper').isVisible(),false,'E10 restart cascade grants no E11 handoff');
  assert.deepEqual(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length})),
   initialStorage,'the confirmation and restart add no persistence');
  assert.deepEqual(errors,[],'the focused Alpha path produces no uncaught page errors');
 }finally{await context.close();}
 const standalone=await browser.newContext();
 try{
  const page=await standalone.newPage();let dialogs=0;
  page.on('dialog',async dialog=>{dialogs++;await dialog.dismiss();});
  await page.goto(base+'/e09-scene/');
  await page.locator('#start').click();
  await page.locator('#restart').click();
  assert.match(await page.locator('#stage').innerText(),/opening/);
  assert.equal(dialogs,0,'standalone E09 still restarts only its own model without an Alpha cascade prompt');
 }finally{await standalone.close();}
 console.log('E09 restart confirmation PASS: Alpha cancel preserves E10; Continue resets E10; standalone remains local');
}finally{await browser.close();}
