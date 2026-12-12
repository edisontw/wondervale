// E05 -> read-only E04 PAPER review -> E05. The review requires the same replay-checked handoff.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {sevenSceneUpstream} from './fixtures/season1-e04-e09-paper.mjs';
import {encodeMemoryStationGardenTransfer} from '../authoring-labs/e04-e06-scene-transfer.mjs';

const base=process.env.TEST_BASE_URL||'http://127.0.0.1:4174';
const previewBase=(process.env.TEST_PREVIEW_BASE_URL||base+'/preview').replace(/\/+$/,'');
const previewPath=new URL(previewBase).pathname.replace(/\/+$/,'');
assert.equal(new URL(previewBase).origin,new URL(base).origin,'preview mount must stay same-origin');
assert.equal(previewPath,'/preview','preview package is mounted at /preview');
const upstream=sevenSceneUpstream();
const fragment=encodeMemoryStationGardenTransfer(upstream.e04,upstream.e05,upstream.e06);
assert.ok(fragment,'repository fixture must produce replay-valid E04/E05/E06 history');
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 try{
  const page=await context.newPage(),errors=[],external=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  context.on('request',request=>{
   if(new URL(request.url()).origin!==new URL(base).origin)external.push(request.url());
  });
  await page.goto(base+'/e06-scene/'+fragment,{waitUntil:'domcontentloaded'});
  await page.locator('#e05-return').waitFor({state:'visible'});
  await page.locator('#e05-return').tap();
  await page.waitForFunction(()=>document.querySelector('#e04-return')?.hidden===false);
  const returnTarget=await page.locator('#e04-return').getAttribute('href');
  assert.match(returnTarget,/\.\.\/season-alpha\/e04-paper-review\.html#paper-memory-station-garden=/);
  await page.locator('#e04-return').tap();
  await page.locator('#review').waitFor({state:'visible'});
  assert.match(new URL(page.url()).pathname,/\/season-alpha\/e04-paper-review\.html$/);
  assert.equal(await page.locator('#station-heading').innerText(),'Market coordinator');
  assert.equal(await page.locator('#station-memory').innerText(),'I remember a way to the station.');
  assert.equal(await page.locator('#garden-heading').innerText(),'Garden resident');
  assert.equal(await page.locator('#garden-memory').innerText(),'I remember a way to the garden.');
  assert.match(await page.locator('#e04-summary').innerText(),/Relative order UNKNOWN/);
  assert.match(await page.locator('#photo-state').innerText(),/Undated photo: way sign.*date UNKNOWN/);
  assert.match(await page.locator('#e05-paper').innerText(),/MOCK records.*UNKNOWN.*Map Room/);
  assert.match(await page.locator('#boundary').innerText(),/E04 canonical completion: false.*E05 production unlock: false/);
  assert.equal(await page.locator('input,button').count(),0,'review is read-only');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length})),{local:0,session:0});
  await page.locator('#e05-independent').tap();
  await page.locator('#e04-return').waitFor({state:'visible'});
  assert.match(new URL(page.url()).pathname,/\/e05-scene\/$/);
  assert.match(await page.locator('#guard').innerText(),/Production E05 LOCKED.*E06 NOT UNLOCKED/);
  assert.deepEqual(await page.evaluate(()=>({local:localStorage.length,session:sessionStorage.length})),{local:0,session:0});
  await page.locator('button[data-scene="nav"][data-type="restart"]').tap();
  await page.locator('#e04-return').waitFor({state:'visible'});
  assert.equal(await page.locator('#e06-paper').isVisible(),false);
  await page.locator('#e04-return').tap();
  await page.locator('#review').waitFor({state:'visible'});
  assert.equal(await page.locator('#station-memory').innerText(),'I remember a way to the station.');
  assert.equal(await page.locator('#garden-memory').innerText(),'I remember a way to the garden.');
  await page.locator('#e05-independent').tap();
  await page.locator('#e04-return').waitFor({state:'visible'});
  assert.equal(await page.locator('#e06-paper').isVisible(),false,
   'E05 restart keeps E04 review available and withdraws its E06 handoff');

  // A malformed handoff from the E05 route stays blocked and shows no memory text.
  await page.goto(base+'/season-alpha/e04-paper-review.html#paper-memory-station-garden=invalid');
  await page.locator('#blocked').waitFor({state:'visible'});
  assert.equal(await page.locator('#review').isVisible(),false);
  assert.equal(await page.locator('#station-memory').innerText(),'');
  assert.match(await page.locator('#blocked').innerText(),/not shown as completed/);
  assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);

  // An invalid Alpha-specific source cannot expose the E04 return link or recap.
  await page.goto(base+'/e05-scene/#alpha-e04-e05=not-a-record',{waitUntil:'domcontentloaded'});
  await page.locator('#guard').waitFor({state:'visible'});
  assert.equal(await page.locator('#e04-return').isVisible(),false,
    'E05 does not show the read-only return for an invalid Alpha handoff');
  await page.goto(base+'/season-alpha/e04-paper-review.html#alpha-e04-e05=not-a-record');
  await page.locator('#blocked').waitFor({state:'visible'});
  assert.equal(await page.locator('#review').isVisible(),false);
  assert.equal(await page.locator('#station-memory').innerText(),'');
  assert.match(await page.locator('#blocked').innerText(),/not shown as completed/);
  assert.equal(await page.evaluate(()=>localStorage.length+sessionStorage.length),0);

  const authoring=await context.request.get(base+'/authoring-labs/arc1-memory-station-handoff.html');
  assert.equal(authoring.status(),404,'authoring UI remains absent from this isolated preview');
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
 }finally{await context.close();}

 // A valid fragment opened directly, without navigating from E05, does not reveal memories.
 const direct=await browser.newPage({viewport:{width:390,height:844}});
 await direct.goto(base+'/season-alpha/e04-paper-review.html'+fragment);
 await direct.locator('#blocked').waitFor({state:'visible'});
 assert.equal(await direct.locator('#review').isVisible(),false);
 assert.equal(await direct.locator('#station-memory').innerText(),'');
 await direct.close();

 // The independent package is also served as real files below /preview/.
 const mounted=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const mountedExternal=[];
 try{
  mounted.on('request',request=>{
   if(new URL(request.url()).origin!==new URL(previewBase).origin)mountedExternal.push(request.url());
  });
  const preview=await mounted.newPage();
  await preview.goto(previewBase+'/e06-scene/'+fragment,{waitUntil:'domcontentloaded'});
  await preview.locator('#e05-return').waitFor({state:'visible'});
  await preview.locator('#e05-return').tap();
  await preview.locator('#e04-return').waitFor({state:'visible'});
  await preview.locator('#e04-return').tap();
  await preview.locator('#review').waitFor({state:'visible'});
  assert.equal(new URL(preview.url()).pathname,previewPath+'/season-alpha/e04-paper-review.html');
  assert.equal(new URL(await preview.evaluate(()=>document.referrer)).pathname,previewPath+'/e05-scene/');
  assert.equal(await preview.locator('#station-memory').innerText(),'I remember a way to the station.');
  await preview.goto(previewBase+'/e05-scene/index.html'+fragment,{waitUntil:'domcontentloaded'});
  await preview.locator('#e04-return').waitFor({state:'visible'});
  await preview.locator('#e04-return').tap();
  await preview.locator('#review').waitFor({state:'visible'});
  assert.equal(new URL(await preview.evaluate(()=>document.referrer)).pathname,previewPath+'/e05-scene/index.html');
  await preview.locator('#e05-independent').tap();
  await preview.locator('#e04-return').waitFor({state:'visible'});
  await preview.locator('#e04-return').evaluate((link,href)=>{link.href=href;},
   previewBase+'/season-alpha/e04-paper-review.html#paper-memory-station-garden=invalid');
  await preview.locator('#e04-return').tap();
  await preview.locator('#blocked').waitFor({state:'visible'});
  assert.equal(await preview.locator('#review').isVisible(),false,
   'same-origin E05 referrer does not bypass malformed replay validation under /preview');
  assert.equal(await preview.locator('#station-memory').innerText(),'');
  assert.deepEqual(await preview.evaluate(()=>({local:localStorage.length,session:sessionStorage.length})),{local:0,session:0});
  assert.deepEqual(mountedExternal,[],'browser runtime requests stay on the isolated staging origin');
 }finally{await mounted.close();}
 console.log('E05→read-only E04 PAPER→E05 Chromium PASS; invalid/direct handoffs blocked; no storage or authoring UI');
}finally{await browser.close();}
