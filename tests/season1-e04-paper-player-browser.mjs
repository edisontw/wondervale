// E04 Alpha/PAPER player route: genuine UI actions and the existing E05 validator.
// E02/E03 fixtures below are test-only gate prerequisites, never E04 action evidence.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {canonicalCheckpoints} from './fixtures/season1-e03-canonical.mjs';
import {e04Handoff,E02_KEY,E03_KEY,E04_KEY} from '../engine/s01e04-handoff.mjs';
import {DRAFT_KEY} from '../engine/s01e04-chronology.mjs';
import {ALPHA_HANDOFF_KEY,validateE04AlphaHandoff} from '../season-alpha/e04-e05-handoff.mjs';

const base=(process.env.TEST_BASE_URL||'http://127.0.0.1:4174').replace(/\/+$/,'');
const previewBase=(process.env.TEST_PREVIEW_BASE_URL||base+'/preview').replace(/\/+$/,'');
assert.equal(new URL(previewBase).origin,new URL(base).origin,'staged preview must stay same-origin');
assert.equal(new URL(previewBase).pathname,'/preview','test the staged subpath mount used by CI');
const {e02,e03}=canonicalCheckpoints();
const e02Text=JSON.stringify(e02),e03Text=JSON.stringify(e03);
assert.equal(e04Handoff(e02,e03).ready,true,'fixtures provide only current replay-checked E02/E03 preconditions');
const prerequisites={e02Key:E02_KEY,e03Key:E03_KEY,e02Text,e03Text};
const browser=await chromium.launch({headless:true});
const failures=[],external=[];
let touchCount=0;

async function seed(context,overrides={}){
  await context.addInitScript(({e02Key,e03Key,e02Text,e03Text,draftKey,draftText})=>{
    localStorage.setItem(e02Key,e02Text);
    localStorage.setItem(e03Key,e03Text);
    if(draftText!==undefined)localStorage.setItem(draftKey,draftText);
  },{...prerequisites,...overrides,draftKey:DRAFT_KEY});
}
function monitor(context,page){
  page.on('pageerror',error=>failures.push(error.message));
  page.on('console',message=>{if(message.type()==='error')failures.push(message.text());});
  context.on('request',request=>{
    if(new URL(request.url()).origin!==new URL(base).origin)external.push(request.url());
  });
}
async function tap(page,locator){
  await locator.waitFor({state:'visible'});
  assert.equal(await locator.isDisabled(),false,'visible action is enabled');
  const box=await locator.boundingBox();
  assert.ok(box&&box.height>=44,`touch target is at least 44px high: ${await locator.innerText()}`);
  await locator.tap();touchCount++;
}
async function readyPage(width,height){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true});
  await seed(context);
  const page=await context.newPage();monitor(context,page);
  await page.goto(previewBase+'/season-alpha/e04-paper-player.html',{waitUntil:'domcontentloaded'});
  await page.locator('#app').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,
    `no horizontal overflow at ${width}x${height}`);
  return {context,page};
}
async function playE04ToE05(width,height){
  const {context,page}=await readyPage(width,height);
  try{
    assert.equal(await page.getByRole('heading',{name:'E04 · Everyone Remembers It Differently'}).isVisible(),true);
    assert.match(await page.locator('main').innerText(),/fictional script model, not historical evidence/);

    await tap(page,page.locator('button[data-action="inspect-memory"][data-which="station"]'));
    assert.equal(await page.locator('#memory-quote-station').innerText(),'I remember a way to the station.');
    assert.equal(await page.locator('#memory-quote-station + small').innerText(),'S01E03-COORDINATOR-009');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'memory-quote-station');
    await tap(page,page.locator('button[data-action="inspect-memory"][data-which="garden"]'));
    assert.equal(await page.locator('#memory-quote-garden').innerText(),'I remember a way to the garden.');
    assert.equal(await page.locator('#memory-quote-garden + small').innerText(),'S01E03-RESIDENT-001');

    for(const id of ['station-route-copy','garden-route-update','undated-way-photo'])
      await tap(page,page.locator(`button[data-action="inspect-card"][data-id="${id}"]`));
    assert.equal(await page.evaluate(()=>document.activeElement.dataset.focusKey),
      'place:undated-way-photo:earlier','card inspection leaves focus on a usable time choice');
    await tap(page,page.locator('button[data-action="inspect-clue"][data-id="version-mark"]'));
    assert.match(await page.locator('#clue-copy').innerText(),/These marks order the papers; they do not date either memory/);

    await tap(page,page.locator('button[data-action="place"][data-id="station-route-copy"][data-slot="later"]'));
    await tap(page,page.locator('button[data-action="place"][data-id="garden-route-update"][data-slot="earlier"]'));
    await tap(page,page.locator('button[data-action="place"][data-id="undated-way-photo"][data-slot="earlier"]'));
    assert.match(await page.locator('#review-feedback').innerText(),/draft timeline still needs review.*Compare the clues and your choices/);
    assert.equal(await page.locator('#explain').isDisabled(),true,'unsupported first order cannot advance');

    await tap(page,page.locator('button[data-action="place"][data-id="station-route-copy"][data-slot="earlier"]'));
    await tap(page,page.locator('button[data-action="place"][data-id="garden-route-update"][data-slot="later"]'));
    const photoChoice=page.locator('button[data-action="place"][data-id="undated-way-photo"][data-slot="uncertain"]');
    await tap(page,photoChoice);
    assert.equal(await photoChoice.getAttribute('aria-pressed'),'true','the undated photo remains Not sure yet');
    assert.equal(await page.locator('#explain').isDisabled(),false);

    await tap(page,page.locator('#explain'));
    await tap(page,page.locator('#chronicle'));
    assert.match(await page.locator('#chronicle-panel').innerText(),/Earlier and later show source order, not confirmed calendar dates/);
    assert.match(await page.locator('#chronicle-panel').innerText(),/Not sure yet:[\s\S]*Undated photo: way sign/);
    assert.match(await page.locator('#chronicle-panel').innerText(),/Neither memory has a verified date/);
    await tap(page,page.locator('#finish'));

    await page.locator('#e05-handoff').waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>document.activeElement.id),'e05-handoff',
      'completion moves focus to the visible next step');
    assert.match(await page.locator('#handoff-status').innerText(),/accepted this noncanonical E05 PAPER handoff/);
    assert.match(await page.locator('#boundary').innerText(),/E04 canonical events: 0.*E04 production completion: false.*E04_KEY set: false/);
    const local=await page.evaluate(({e02Key,e03Key,draftKey,alphaKey,e04Key})=>({
      keys:Object.keys(localStorage).sort(),
      e02:localStorage.getItem(e02Key),e03:localStorage.getItem(e03Key),
      draft:JSON.parse(localStorage.getItem(draftKey)),handoff:JSON.parse(localStorage.getItem(alphaKey)),
      entries:Object.fromEntries(Object.keys(localStorage).map(key=>[key,localStorage.getItem(key)])),
      e04:localStorage.getItem(e04Key)
    }),{e02Key:E02_KEY,e03Key:E03_KEY,draftKey:DRAFT_KEY,alphaKey:ALPHA_HANDOFF_KEY,e04Key:E04_KEY});
    assert.deepEqual(local.keys,[E02_KEY,E03_KEY,DRAFT_KEY,ALPHA_HANDOFF_KEY].sort(),
      'only existing prerequisite, draft and Alpha handoff keys are present');
    assert.equal(local.e02,e02Text);assert.equal(local.e03,e03Text,'upstream saves stay byte-identical');
    assert.equal(local.e04,null,'no E04 canonical progress key');
    assert.equal(local.handoff.mode,'noncanonical_alpha_paper');
    assert.equal(local.handoff.history.at(-1).type,'finish');
    assert.equal(Object.hasOwn(local.handoff,'unlocks'),false);
    assert.equal(local.draft.phase,'completed');
    const href=await page.locator('#e05-handoff').getAttribute('href');
    const replay=validateE04AlphaHandoff(new URL(href,page.url()).hash,{
      getItem:key=>local.entries[key]??null,setItem:()=>{}
    });
    assert.equal(replay?.mode,'noncanonical_alpha_paper');
    assert.deepEqual(replay?.chronicle.canonicalEvents,[]);
    assert.deepEqual(replay?.chronicle.uncertain,['undated-way-photo']);

    await tap(page,page.locator('#e05-handoff'));
    await page.waitForURL(/\/e05-scene\/#alpha-e04-e05=/);
    assert.equal(await page.locator('#e04-alpha-arrival').isVisible(),true,
      'the real E05 page accepts and displays the E04 handoff');
    assert.match(await page.locator('#guard').innerText(),/Production E05 LOCKED.*E04 canonical completion absent.*E06 NOT UNLOCKED/);
    await tap(page,page.locator('#e04-alpha-recall summary'));
    const e05Recall=await page.locator('#e04-alpha-note').innerText();
    assert.match(e05Recall,/Market coordinator:.*I remember a way to the station.*undated memory/);
    assert.match(e05Recall,/Garden resident:.*I remember a way to the garden.*undated memory/);
    assert.match(e05Recall,/photo stays Not sure yet/);
    assert.match(e05Recall,/do not date either memory/);
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).sort()),local.keys,
      'E05 arrival adds no persistence keys');
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),E04_KEY),null);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,
      `E05 arrival has no horizontal overflow at ${width}x${height}`);
    assert.deepEqual(failures,[]);
  }finally{await context.close();}
}

try{
  // Standalone open plus a forged-looking E04 draft cannot bypass the E02/E03 gate.
  {
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const page=await context.newPage();monitor(context,page);
    await context.addInitScript(({draftKey})=>localStorage.setItem(draftKey,JSON.stringify({phase:'completed',history:[{type:'finish'}]})),{draftKey:DRAFT_KEY});
    await page.goto(base+'/season-alpha/e04-paper-player.html',{waitUntil:'domcontentloaded'});
    await page.locator('#blocked').waitFor({state:'visible'});
    assert.equal(await page.locator('#app').isVisible(),false);
    assert.equal(await page.locator('button[data-action="inspect-memory"]').count(),0);
    assert.equal(await page.locator('#e05-handoff').isVisible(),false);
    assert.match(await page.locator('#blocked').innerText(),/Finish Riverside and Market Lane/);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),ALPHA_HANDOFF_KEY),null);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),E04_KEY),null);
    await context.close();
  }

  // A tampered E03 checkpoint fails the existing replay gate before any source is shown.
  {
    const forgedE03=structuredClone(e03);forgedE03.ledger.push('forged-event');
    assert.equal(e04Handoff(e02,forgedE03).ready,false);
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await seed(context,{e03Text:JSON.stringify(forgedE03)});
    const page=await context.newPage();monitor(context,page);
    await page.goto(base+'/season-alpha/e04-paper-player.html',{waitUntil:'domcontentloaded'});
    await page.locator('#blocked').waitFor({state:'visible'});
    assert.equal(await page.locator('#app').isVisible(),false);
    assert.equal(await page.locator('button[data-action="inspect-memory"]').count(),0);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),ALPHA_HANDOFF_KEY),null);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),E04_KEY),null);
    await context.close();
  }

  // Removing a valid upstream checkpoint after opening pauses before Finish can publish.
  {
    const {context,page}=await readyPage(390,844);
    try{
      for(const which of ['station','garden'])
        await tap(page,page.locator(`button[data-action="inspect-memory"][data-which="${which}"]`));
      for(const id of ['station-route-copy','garden-route-update','undated-way-photo'])
        await tap(page,page.locator(`button[data-action="inspect-card"][data-id="${id}"]`));
      await tap(page,page.locator('button[data-action="inspect-clue"][data-id="version-mark"]'));
      for(const [id,slot] of [['station-route-copy','earlier'],['garden-route-update','later'],['undated-way-photo','uncertain']])
        await tap(page,page.locator(`button[data-action="place"][data-id="${id}"][data-slot="${slot}"]`));
      await tap(page,page.locator('#explain'));await tap(page,page.locator('#chronicle'));
      await page.evaluate(key=>localStorage.removeItem(key),E03_KEY);
      await tap(page,page.locator('#finish'));
      assert.match(await page.locator('#status').innerText(),/checkpoint changed.*Return to Riverside and Market Lane/);
      assert.equal(await page.locator('#e05-handoff').isVisible(),false,'expired upstream checkpoint cannot advance to E05');
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),ALPHA_HANDOFF_KEY),null);
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),E04_KEY),null);
    }finally{await context.close();}
  }

  // Real touch journey at portrait and short-landscape phone viewports, including the E05 click-through.
  await playE04ToE05(390,844);
  await playE04ToE05(568,320);

  // A copied/malformed E05 URL without its current replay state stays rejected.
  {
    const context=await browser.newContext({viewport:{width:390,height:844}});
    const page=await context.newPage();monitor(context,page);
    await page.goto(previewBase+'/e05-scene/#alpha-e04-e05=not-a-record',{waitUntil:'domcontentloaded'});
    await page.locator('#guard').waitFor({state:'visible'});
    assert.equal(await page.locator('#e04-alpha-arrival').isVisible(),false);
    assert.equal(await page.evaluate(()=>localStorage.length),0);
    await context.close();
  }

  const probe=await browser.newContext();
  try{
    const authoring=await probe.request.get(base+'/authoring-labs/arc1-memory-station-handoff.html');
    assert.equal(authoring.status(),404,'authoring UI is absent from the staged package');
    const workbench=await probe.request.get(base+'/season-alpha/e04-preview.html');
    assert.equal(workbench.status(),404,'authoring workbench is not part of the staged package');
    const launcher=await probe.request.get(base+'/season-alpha/index.html');
    assert.equal(launcher.status(),404,'the Alpha launcher is not part of the isolated stage');
  }finally{await probe.close();}
  assert.deepEqual(external,[],'the browser used only the staging localhost origin');
  assert.deepEqual(failures,[],'no page or console errors');
  console.log(`PASS E04 Alpha/PAPER staged Chromium ${browser.version()}: ${touchCount} touch taps at 390x844 and 568x320; valid E02/E03 prerequisites; wrong-then-revised paper order; undated photo retained; existing E05 validator accepted; forged/expired/direct contexts blocked; authoring route absent; Canon/unlock unchanged`);
}finally{await browser.close();}
