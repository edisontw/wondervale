// Real E05-E11 in-scene handoffs inside the isolated ordered alpha launcher.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {E04_KEY} from '../engine/s01e04-handoff.mjs';
import {playAlphaE01ToE04,E02_SAVE_KEY,E03_SAVE_KEY} from './helpers/season1-alpha-e01-e04.mjs';
import {assertE05KeyboardOrder,exerciseE05E04TouchLoop} from './helpers/season1-alpha-e05-e04-touch-loop.mjs';

const alphaBase=process.env.WONDERVALE_ALPHA_TEST_URL||'http://127.0.0.1:4174';
const otherOrigin=process.env.WONDERVALE_OTHER_ORIGIN||'http://127.0.0.1:4173';
const width=Number(process.env.WONDERVALE_ALPHA_WIDTH||568);
const height=Number(process.env.WONDERVALE_ALPHA_HEIGHT||320);
const viewportTag=`${width}x${height}`;
const playerPackageMode=process.env.WONDERVALE_ALPHA_PLAYER_PACKAGE==='1';
const unexpectedHttpRequests=new Set();
const browser=await chromium.launch({headless:true});

// E02's first replayable checkpoint must fail closed when this browser refuses
// its episode-local save. Keep the test on the actual Alpha entry and inject
// the failure only into the E02 frame's own save key.
async function verifyE02QuotaRecovery(browser){
  const saveKey='wondervale-s01e02-progress-v1';
  const e01Key='wondervale-progress-v1';
  const e03Key='wondervale-s01e03-progress-v1';
  const warning='Saving is unavailable in this browser session. You can continue, but this progress may not survive a reload.';
  const e01Fixture={schemaVersion:1,contentVersion:'s01e01-script-v1',
    ledger:['episode_completed:s01e01','s01e01_town_square_old_marker_revealed','s01e01_old_route_points_toward_riverside'],
    checkpoint:{phase:'completed'},preferences:{audio:false,motion:false,motor:false}};
  const entry=new URL('/season-alpha/',alphaBase).href;
  const errors=[];

  async function player({denyE02Writes=false}={}){
    const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',hasTouch:true,isMobile:true});
    await context.addInitScript(({origin,e01Fixture,denyE02Writes,saveKey})=>{
      if(location.origin===origin){
        try{if(localStorage.getItem('wondervale-progress-v1')===null)
          localStorage.setItem('wondervale-progress-v1',JSON.stringify(e01Fixture));}catch{}
      }
      if(denyE02Writes&&location.pathname==='/e02/'){
        const originalSet=Storage.prototype.setItem;
        window.__e02QuotaProbe={enabled:false,denied:[]};
        Storage.prototype.setItem=function(key,value){
          if(this===localStorage&&key===saveKey&&window.__e02QuotaProbe?.enabled){
            window.__e02QuotaProbe.denied.push({key,errorName:'QuotaExceededError'});
            throw new DOMException('Simulated test-only quota refusal','QuotaExceededError');
          }
          return originalSet.call(this,key,value);
        };
      }
    },{origin:new URL(alphaBase).origin,e01Fixture,denyE02Writes,saveKey});
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(entry,{waitUntil:'networkidle'});
    return {context,page};
  }
  const e02=page=>page.frameLocator('iframe[data-frame-key="e02"]');
  async function openE02(page){
    await page.locator('#scene-steps [data-slot="2"]').tap();
    const frame=e02(page);
    await frame.getByRole('heading',{name:'Find the way that is safe today'}).waitFor();
    return frame;
  }
  async function progress(page){
    return page.evaluate(key=>{
      const saved=JSON.parse(localStorage.getItem(key));
      return {ledger:saved.ledger,checkpoint:saved.checkpoint,contentVersion:saved.contentVersion};
    },e01Key);
  }
  async function reachLastOpeningLine(frame){
    await frame.getByRole('button',{name:'Begin Riverside adventure'}).tap();
    await frame.locator('[data-line]').waitFor();
    for(let index=0;index<12;index++)
      await frame.getByRole('button',{name:'Continue',exact:true}).tap();
    assert.equal(await frame.locator('[data-line]').getAttribute('data-line'),'S01E02-UI-002');
    const prior=await frame.locator('body').evaluate((_,key)=>localStorage.getItem(key),saveKey);
    assert.ok(prior,'the intro has a prior successful E02 checkpoint before the denied write');
    const saved=JSON.parse(prior);
    assert.equal(saved.phase,'intro');
    assert.deepEqual(saved.queue,['S01E02-UI-002']);
    assert.equal(saved.after,'explore');
    return prior;
  }
  async function assertNoE03(page,frame){
    assert.equal(await frame.getByRole('link',{name:'Continue to Market Lane'}).count(),0,
      'the incomplete E02 checkpoint cannot unlock E03');
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),e03Key),null,
      'the incomplete E02 checkpoint creates no E03 save');
  }

  // Isolated normal control: the same real player action saves and reloads.
  const normal=await player();
  try{
    const normalFrame=await openE02(normal.page);
    const normalE01=await progress(normal.page);
    await reachLastOpeningLine(normalFrame);
    await normalFrame.getByRole('button',{name:'Continue',exact:true}).tap();
    const savedExplore=JSON.parse(await normalFrame.locator('body').evaluate((_,key)=>localStorage.getItem(key),saveKey));
    assert.equal(savedExplore.phase,'explore');
    assert.deepEqual(savedExplore.queue,[]);
    await normal.page.reload({waitUntil:'networkidle'});
    const restoredNormal=await openE02(normal.page);
    await restoredNormal.getByRole('button',{name:'Look at old stones'}).waitFor();
    assert.equal(JSON.parse(await restoredNormal.locator('body').evaluate((_,key)=>localStorage.getItem(key),saveKey)).phase,'explore');
    assert.deepEqual(await progress(normal.page),normalE01,'the E01 checkpoint remains unchanged after normal E02 saving');
    await assertNoE03(normal.page,restoredNormal);
  }finally{await normal.context.close();}

  // Refusal path: deny just the E02 phase-transition write, then reload.
  const denied=await player({denyE02Writes:true});
  try{
    const deniedFrame=await openE02(denied.page);
    const deniedE01=await progress(denied.page);
    const prior=await reachLastOpeningLine(deniedFrame);
    await deniedFrame.locator('body').evaluate(()=>{window.__e02QuotaProbe.enabled=true;});
    await deniedFrame.getByRole('button',{name:'Continue',exact:true}).tap();
    await deniedFrame.getByText(warning,{exact:true}).waitFor();
    assert.equal(await deniedFrame.locator('.child.phase-explore').count(),1,
      'the real player remains able to continue in memory after storage refuses the checkpoint');
    await deniedFrame.getByRole('button',{name:'Look at old stones'}).waitFor();
    assert.deepEqual(await deniedFrame.locator('body').evaluate(()=>window.__e02QuotaProbe.denied),
      [{key:saveKey,errorName:'QuotaExceededError'}],
      'the test must prove that the E02 save write itself was denied');
    assert.equal(await deniedFrame.locator('body').evaluate((_,key)=>localStorage.getItem(key),saveKey),prior,
      'the denied write cannot replace the last persisted E02 checkpoint');
    await assertNoE03(denied.page,deniedFrame);

    await deniedFrame.getByRole('button',{name:'Look at old stones'}).tap();
    await deniedFrame.locator('#world[data-view="r1"]').waitFor();
    assert.equal(await deniedFrame.getByText(warning,{exact:true}).count(),1,
      'the warning remains visible while the child continues with unsaved progress');
    assert.ok(await deniedFrame.locator('body').evaluate(()=>window.__e02QuotaProbe.denied.length)>=2,
      'a later player action also meets the test-only E02 write refusal');
    assert.equal(await deniedFrame.locator('body').evaluate((_,key)=>localStorage.getItem(key),saveKey),prior,
      'unsaved evidence exploration leaves the previous E02 checkpoint intact');

    await denied.page.reload({waitUntil:'networkidle'});
    const restoredDenied=await openE02(denied.page);
    assert.equal(await restoredDenied.locator('[data-line]').getAttribute('data-line'),'S01E02-UI-002',
      'reload restores the prior intro checkpoint instead of the unsaved explore/observation');
    assert.equal(await restoredDenied.getByText(warning,{exact:true}).count(),0,
      'the browser-session warning is transient after reload');
    assert.equal(await restoredDenied.locator('body').evaluate((_,key)=>localStorage.getItem(key),saveKey),prior);
    assert.deepEqual(await progress(denied.page),deniedE01,'the independent E01 ledger and checkpoint survive the refusal and reload');
    await assertNoE03(denied.page,restoredDenied);
  }finally{await denied.context.close();}

  assert.deepEqual(errors,[],'E02 storage refusal and reload produce no uncaught page errors');
  console.log(`E02 Alpha quota recovery PASS at 390x844: warning shown, prior intro checkpoint and E01 preserved, unsaved exploration lost on reload, E03 remains locked`);
}

try{
  await verifyE02QuotaRecovery(browser);
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',hasTouch:true});
  try{
    if(playerPackageMode){
      const allowedOrigins=new Set([new URL(alphaBase).origin,new URL(otherOrigin).origin]);
      context.on('request',request=>{
        const url=new URL(request.url());
        if(['http:','https:'].includes(url.protocol)&&!allowedOrigins.has(url.origin))
          unexpectedHttpRequests.add(url.href);
      });
    }
    const outside=await context.newPage();
    assert.equal((await outside.goto(otherOrigin+'/'))?.status(),200);
    const outsideSentinels=[[E02_SAVE_KEY,'isolated-E02'],[E03_SAVE_KEY,'isolated-E03']];
    await outside.evaluate(items=>items.forEach(([key,value])=>localStorage.setItem(key,value)),outsideSentinels);
    const outsideOrigin=await outside.evaluate(()=>location.origin);
    if(playerPackageMode){
      assert.equal(new URL(alphaBase).pathname,'/',
        'player package mode must serve the staged site at its root origin');
      for(const route of [
        '/season-alpha/e04-preview.html',
        '/e04/authoring-ui.html',
        '/authoring-labs/arc1-memory-station-handoff.html',
        '/tests/season1-alpha-continuous-browser.mjs',
        '/.git/config'
      ]){
        const response=await context.request.get(new URL(route,alphaBase).href);
        assert.equal(response.status(),404,`player package must omit ${route}`);
      }
      const launcherResponse=await context.request.get(new URL('/season-alpha/',alphaBase).href);
      assert.equal(launcherResponse.status(),200,'staged launcher route must be present');
      const launcherHtml=await launcherResponse.text();
      assert.match(launcherHtml,/src=["']\.\/main\.mjs["']/,
        'candidate mode uses the normal /season-alpha/ entry route');
      const launcherRuntime=await context.request.get(new URL('/season-alpha/main.mjs',alphaBase).href);
      assert.equal(launcherRuntime.status(),200,'staged launcher runtime must be present');
      const runtimeText=await launcherRuntime.text();
      assert.match(runtimeText,/url:'\.\/e04-paper-player\.html'/,
        'candidate launcher must route slot 4 to the PAPER player');
      assert.doesNotMatch(runtimeText,/url:'\.\/e04-preview\.html'/,
        'candidate launcher must not point at the authoring preview');
    }
    const page=await context.newPage();
    const {frame,ready:open,errors,e02Stored,e03Stored}=await playAlphaE01ToE04(page,alphaBase);
    const hit=async(root,key)=>{
      const action=root.locator(`[data-key="${key}"]`);
      assert.equal(await action.isDisabled(),false,key);
      await action.click();
    };
    const keyboardHit=async(root,key)=>{
      const action=root.locator(`[data-key="${key}"]`);
      assert.equal(await action.isDisabled(),false,key);
      await action.focus();
      await page.keyboard.press('Enter');
    };
    const confirmRestart=async(root,selector,expected)=>{
      const dialogPromise=page.waitForEvent('dialog');
      const clickPromise=root.locator(selector).click();
      const dialog=await dialogPromise;
      assert.equal(dialog.type(),'confirm');
      assert.equal(dialog.message(),expected);
      await dialog.accept();
      await clickPromise;
    };

    const e05=frame('e05');
    await open(5,'e05');
    assert.equal(await e05.locator('#e04-alpha-arrival').isVisible(),true,
      'the E01→E04 child journey enters E05 with its earned story handoff');
    const recall=e05.locator('#e04-alpha-recall');
    assert.equal(await recall.evaluate(el=>el.open),false,'arrival puts the short child dialogue first');
    assert.match(await e05.locator('#e04-alpha-story').innerText(),/Two memories\. We don't know when/);
    await recall.locator('summary').click();
    assert.equal(await recall.evaluate(el=>el.open),true,'full source context is available on demand');
    assert.match(await e05.locator('#e04-alpha-note').innerText(),/Market coordinator:.*Garden resident:.*Version 1.*Version 2.*Not sure yet/);
    await recall.locator('summary').click();
    assert.equal(await recall.evaluate(el=>el.open),false);
    const originalViewport={width,height};
    const e04KeyBefore=await page.evaluate(key=>localStorage.getItem(key),E04_KEY);
    assert.equal(e04KeyBefore,null,'the Alpha handoff carries no E04 production record');
    const storageBeforeReview=await page.evaluate(()=>{
      const snapshot=store=>Object.fromEntries(Array.from({length:store.length},(_,index)=>store.key(index))
        .sort().map(key=>[key,store.getItem(key)]));
      return {local:snapshot(localStorage),session:snapshot(sessionStorage)};
    });
    await page.setViewportSize({width:320,height:568});
    const touchLoop320=await exerciseE05E04TouchLoop(page,{width:320,height:568,maxE05Swipes:3,maxReviewSwipes:3});
    assert.deepEqual(await page.evaluate(()=>{
      const snapshot=store=>Object.fromEntries(Array.from({length:store.length},(_,index)=>store.key(index))
        .sort().map(key=>[key,store.getItem(key)]));
      return {local:snapshot(localStorage),session:snapshot(sessionStorage)};
    }),storageBeforeReview,
      'opening and returning from the E04 recap adds no storage writes');
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),E04_KEY),null,
      'the Alpha recap does not create an E04 production record');
    await page.setViewportSize({width:390,height:844});
    const touchLoop390=await exerciseE05E04TouchLoop(page,{width:390,height:844,maxE05Swipes:1,maxReviewSwipes:1});
    assert.deepEqual(await page.evaluate(()=>{
      const snapshot=store=>Object.fromEntries(Array.from({length:store.length},(_,index)=>store.key(index))
        .sort().map(key=>[key,store.getItem(key)]));
      return {local:snapshot(localStorage),session:snapshot(sessionStorage)};
    }),storageBeforeReview,
      'opening and returning from the E04 recap at 390×844 adds no storage writes');
    const keyboardOrder=await assertE05KeyboardOrder(page);
    console.log(JSON.stringify({e05E04TouchRoundTrips:{at320:touchLoop320,at390:touchLoop390},keyboardOrder}));
    await page.setViewportSize(originalViewport);
    await mkdir('test-results',{recursive:true});
    await page.screenshot({path:`test-results/season1-alpha-e04-e05-earned-${viewportTag}.png`});
    const e05act=async(scene,type,extra={})=>{
      let selector=`[data-scene="${scene}"][data-type="${type}"]`;
      for(const [key,value] of Object.entries(extra))selector+=`[data-${key}="${value}"]`;
      // Play the existing in-scene targets, not just the equivalent action list.
      if(scene==='station'&&type==='inspect')selector=`[data-board-inspect="${extra.value}"]`;
      if(scene==='station'&&type==='try-copy')selector=`#board-turn[data-orientation="${extra.value}"]`;
      if(scene==='station'&&type==='place-table')selector=`[data-layout-position="${extra.value}"]`;
      const action=e05.locator(selector);
      assert.equal(await action.isDisabled(),false,`${scene}.${type} ${JSON.stringify(extra)}`);
      await action.click();
    };
    for(const [scene,type,extra] of [
      ['station','start'],['station','walk',{value:'board'}],['station','inspect',{value:'peg-pair'}],
      ['station','inspect',{value:'worn-edge'}],['station','guess',{value:'unsure'}],
      ['station','try-copy',{value:'side-b'}],['station','check'],
      ['station','try-copy',{value:'side-a'}],['station','check'],['station','qualify'],['nav','to-records'],
      ['sources','start'],['sources','walk',{value:'desk-a'}],['sources','inspect',{card:'a'}],
      ['sources','source-check',{card:'a'}],['sources','walk',{value:'desk-b'}],
      ['sources','inspect',{card:'b'}],['sources','source-check',{card:'b'}],
      ['sources','walk',{value:'compare'}],['sources','place',{card:'a',slot:'earlier'}],
      ['sources','test',{card:'a'}],['sources','place',{card:'a',slot:'unknown'}],['sources','test',{card:'a'}],
      ['sources','place',{card:'b',slot:'unknown'}],['sources','test',{card:'b'}],
      ['sources','compare'],['sources','finish'],['nav','to-layout'],['station','walk',{value:'table'}],
      ['station','place-table',{value:'across-walkway'}],['station','place-table',{value:'near-wall'}],
      ['station','confirm'],['station','reflect'],['nav','to-review'],
      ['garden','inspect',{value:'older'}],['garden','inspect',{value:'present'}],['garden','overlay'],['garden','ask-why']
    ])await e05act(scene,type,extra||{});
    assert.equal(await e05.locator('#e04-alpha-arrival').isVisible(),false,'the arrival recap does not crowd later stages');
    await page.evaluate(()=>window.__e05e06TouchAudit=[]);
    const auditTouchTarget=async(targetFrame,selector,label)=>targetFrame.evaluate(({selector,label})=>{
      for(const type of ['pointerdown','click'])document.addEventListener(type,event=>{
        const target=event.target?.closest?.(selector);
        if(target)window.parent.__e05e06TouchAudit.push({
          label,type,target:target.id||target.textContent.trim(),trusted:event.isTrusted,
          pointerType:event.pointerType||null
        });
      },true);
    },{selector,label});
    const e05Document=page.frames().find(candidate=>candidate.url().includes('/e05-scene/'));
    assert.ok(e05Document,'the Alpha E05 scene frame is available for touch event auditing');
    await auditTouchTarget(e05Document,'#e06-paper','E05→E06 handoff');
    const e05Handoff=e05.locator('#e06-paper');
    const e05HandoffHref=await e05Handoff.getAttribute('href');
    assert.ok(e05HandoffHref,'E05 has earned the replay-checked PAPER handoff');
    await page.setViewportSize({width:320,height:568});
    await e05Handoff.tap();
    await open(6,'e06');
    const e06=frame('e06');
    assert.equal(await page.locator('#scene-position').innerText(),'Scene 6 of 12',
      'the real E05 touch opens E06 in the Alpha scene navigator');
    assert.match(await e06.locator('#e05-context').innerText(),/maker\/date\/original UNKNOWN/);
    assert.equal(await e06.locator('#e05-return').isVisible(),true,
      'the E06 PAPER scene exposes its return-to-E05 path');
    const e06Document=page.frames().find(candidate=>candidate.url().includes('/e06-scene/'));
    assert.ok(e06Document,'the Alpha E06 scene frame is available for touch event auditing');
    await auditTouchTarget(e06Document,'#e05-return','E06 return link');
    const e05ReturnLink=e06.locator('#e05-return');
    const e05ReturnNavigation=e06Document.waitForURL(url=>url.pathname.endsWith('/e05-scene/'));
    await Promise.all([e05ReturnNavigation,e05ReturnLink.tap()]);
    await page.locator('#scene-steps [data-slot="5"]').tap();
    await open(5,'e05');
    assert.equal(await e05.locator('#e06-paper').isVisible(),true,
      'returning through the Alpha navigator preserves the earned E05→E06 progress');
    assert.equal(await e05.locator('#e06-paper').getAttribute('href'),e05HandoffHref,
      'the replay-checked E05 handoff is unchanged after returning from E06');
    assert.match(await e05.locator('#guard').innerText(),/Production E05 LOCKED/,
      'the touch round trip leaves the Production E05 gate locked');
    assert.match(await e05.locator('#guard').innerText(),/E06 NOT UNLOCKED/,
      'the touch round trip does not unlock the E06 production gate');
    await e05.locator('#e06-paper').tap();
    await open(6,'e06');
    assert.equal(await page.locator('#scene-position').innerText(),'Scene 6 of 12',
      'E05 can re-enter E06 through the existing Alpha path after returning');
    assert.match(await frame('e06').locator('#e05-context').innerText(),/maker\/date\/original UNKNOWN/);
    const touchAudit=await page.evaluate(()=>window.__e05e06TouchAudit);
    for(const label of ['E05→E06 handoff','E06 return link']){
      assert.ok(touchAudit.some(event=>event.label===label&&event.type==='pointerdown'&&
        event.trusted&&event.pointerType==='touch'),
        `${label} receives trusted Playwright touch pointer input: ${JSON.stringify(touchAudit)}`);
      assert.ok(touchAudit.some(event=>event.label===label&&event.type==='click'&&event.trusted),
        `${label} completes a trusted touch click: ${JSON.stringify(touchAudit)}`);
    }
    await page.setViewportSize(originalViewport);

    // One live E06 page spans Current Garden and Lower Garden, then hands its tested model to E07.
    for(const key of ['start','bed','slope-walk','slope','tray-walk','run','rain','run','blocked',
      'run','compare','enter','trace','lower-path-walk','lower-path','channel-walk','channel-place',
      'check','pocket-walk','pocket-place','check','think','finish','heavy-care','test-care',
      'gentle-care','test-care','compare-care'])await hit(e06,key);
    const e06Frame=page.locator('iframe[data-frame-key="e06"]');
    const e06Loads=Number(await e06Frame.getAttribute('data-load-count'));
    await page.locator('#scene-steps [data-slot="7"]').click();
    assert.equal(await page.locator('#scene-position').innerText(),'Scene 7 of 12');
    assert.equal(await e06Frame.getAttribute('data-load-count'),String(e06Loads),
      'Current and Lower Garden continue in one live E06 scene');
    assert.equal(await e06.locator('#lower-scene').isVisible(),true);
    await e06.locator('#e07-transfer').click();
    await open(8,'e07');
    const e07=frame('e07');
    assert.match(await e07.locator('#e06-transfer-note').innerText(),/PAPER sprout|Garden/);
    await e07.locator('#e06-world').waitFor({state:'visible'});
    assert.equal(await e07.locator('#e06-world').getAttribute('data-view'),'now');
    assert.match(await e07.locator('.world .place').nth(0).innerText(),/Current Garden[\s\S]*Healthy NOW; not moved/);
    assert.equal(await e07.locator('#e06-garden-tiles [data-site="raised-pocket"]').getAttribute('data-marker'),'true',
      'the Alpha E06 handoff visibly places the replay-earned PAPER marker in the Lower Garden');
    assert.match(await e07.locator('#e06-garden-water').innerText(),/GENTLE.*hypothetical PAPER sprout/);

    // E07's observed path/water conflicts motivate its own E08 connector revisit.
    for(const key of ['start','walk-shared','inspect-shared','walk-channel','inspect-channel',
      'walk-workbench','test-milo','test-resident','test-water','place-water','test-milo',
      'test-resident','test-water','place-upper','test-water','test-milo','test-resident','compare',
      'finish','walk-start','walk-crossing','walk-check-crossing','other-start','other-step','other-step',
      'walk-water','walk-check-water','walk-base','walk-review'])await hit(e07,key);
    await e07.locator('#e08-transfer').click();
    await open(9,'e08');
    assert.match(await frame('e08').locator('#connector-trace').innerText(),/checked the model crossing/);

    // The same replay-earned E08 light/view investigation flows into the closed-hill survey.
    const e08=frame('e08');
    const e08FrameAtReentry=page.locator('iframe[data-frame-key="e08"]');
    await page.setViewportSize({width:320,height:568});
    for(const key of ['start','inspect-brackets','inspect-boundary','inspect-a'])await keyboardHit(e08,key);
    await e08.locator('[data-key="lamp-a"]').tap();
    const recovery=e08.locator('#one-lamp-recovery');
    assert.equal(await recovery.isVisible(),true,'compact one-lamp feedback and next step move together');
    assert.match(await e08.locator('#lamp-state').innerText(),/Lower A: ON · Lower B: OFF · Not enough light/);
    assert.match(await e08.locator('#live-view-note').innerText(),/Turn on both lower MODEL lamps to see A\/B\/C/);
    assert.equal(await e08.locator('[data-key="walk-landing"]').isDisabled(),false);
    assert.equal(await e08.locator('[data-key="walk-landing"]').evaluate(el=>el.parentElement.id),'one-lamp-recovery');
    const recoveryLayout=await recovery.evaluate(root=>Object.fromEntries(['#lamp-state','#live-view-note','[data-key="walk-landing"]'].map(selector=>{
      const r=root.querySelector(selector).getBoundingClientRect();
      return [selector,{top:r.top,bottom:r.bottom,viewportHeight:innerHeight}];
    })));
    assert.ok(Object.values(recoveryLayout).every(box=>box.top>=-1&&box.bottom<=box.viewportHeight+1),
      `the reason and enabled next step fit together in the compact E08 frame: ${JSON.stringify(recoveryLayout)}`);
    const e08LoadCount=await e08FrameAtReentry.getAttribute('data-load-count');
    const savedBeforeReentry=await page.evaluate(()=>({
      local:Object.fromEntries(Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).sort().map(k=>[k,localStorage.getItem(k)])),
      session:Object.fromEntries(Array.from({length:sessionStorage.length},(_,i)=>sessionStorage.key(i)).sort().map(k=>[k,sessionStorage.getItem(k)]))
    }));
    // `open` is the E01→E04 helper's readiness waiter; use the actual parent
    // navigation controls before waiting for the re-entry marker.
    await page.locator('#previous-scene').click();
    await open(8,'e07');
    await page.locator('#next-scene').click();
    await open(9,'e08');
    assert.equal(await e08FrameAtReentry.getAttribute('data-load-count'),e08LoadCount,'returning to E08 keeps its live partial PAPER state');
    assert.equal(await recovery.isVisible(),true,'the compact recovery panel remains available after re-entry');
    assert.match(await e08.locator('#lamp-state').innerText(),/Lower A: ON · Lower B: OFF · Not enough light/);
    assert.match(await e08.locator('#live-view-note').innerText(),/Turn on both lower MODEL lamps to see A\/B\/C/);
    assert.deepEqual(await page.evaluate(()=>({
      local:Object.fromEntries(Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)).sort().map(k=>[k,localStorage.getItem(k)])),
      session:Object.fromEntries(Array.from({length:sessionStorage.length},(_,i)=>sessionStorage.key(i)).sort().map(k=>[k,sessionStorage.getItem(k)]))
    })),savedBeforeReentry,'leaving and reopening E08 does not change earned storage');
    assert.equal(await e08.locator('#e09-transfer').isVisible(),false,'one lamp does not offer the E09 handoff');
    await keyboardHit(e08,'walk-landing');
    assert.equal(await recovery.isVisible(),false,'the recovery panel closes when the child reaches Lower Landing');
    assert.match(await e08.locator('#milo').innerText(),/lower landing/);
    assert.match(await e08.locator('#lamp-state').innerText(),/Lower A: ON.*Lower B: OFF.*Not enough light/);
    await page.setViewportSize(originalViewport);
    for(const key of ['inspect-b','lamp-b','walk-base','observe','walk-landing','walk-side','observe','compare',
      'inspect-plate','finish'])await keyboardHit(e08,key);
    await e08.locator('#e09-transfer').focus();
    await page.keyboard.press('Enter');
    await open(10,'e09');
    const e09=frame('e09');
    const e09Start=e09.locator('#start');
    assert.equal(await page.locator('iframe[data-frame-key="e09"]').evaluate(iframe=>iframe===document.activeElement),true,
      'keyboard E08 handoff moves focus into the visible E09 frame');
    assert.equal(await e09Start.evaluate(button=>button===document.activeElement),true,
      'keyboard E08 handoff focuses E09’s first action');
    const e09StartBounds=await e09Start.evaluate(button=>{
      const rect=button.getBoundingClientRect();
      return {top:rect.top,bottom:rect.bottom,viewportHeight:innerHeight};
    });
    assert.ok(e09StartBounds.top>=0&&e09StartBounds.bottom<=e09StartBounds.viewportHeight,
      `E09’s first action is visible at ${viewportTag}: ${JSON.stringify(e09StartBounds)}`);
    assert.equal(await e09Start.isEnabled(),true,'E09’s first action is available by keyboard');
    await page.keyboard.press('Enter');
    assert.match(await e09.locator('#dialogue').innerText(),/Nia: The old way is CLOSED\. Milo, look from safe ground\./,
      'Enter begins E09’s safe PAPER survey');
    assert.equal(await e09Start.isDisabled(),true,'the first E09 action was performed');
    assert.match(await e09.locator('#lantern-context').innerText(),/SAME marks looked different/);
    assert.match(await e09.locator('#lantern-context').innerText(),/CLOSED hill/);
    for(const key of ['inspect-entry_note','walk-signpost','inspect-boundary_sign',
      'walk-fence_view','walk-upper_closed','inspect-disturbed_ground','walk-signpost',
      'walk-lower_bend','inspect-runoff_marks','walk-overlook','inspect-distant_symbol'])await hit(e09,key);
    await e09.locator('[data-sightline-select="light"]').click();
    await e09.locator('[data-sightline-site="overlook"]').click();
    await e09.locator('[data-sightline-select="view"]').click();
    await e09.locator('[data-sightline-site="fence_view"]').click();
    await e09.locator('#sightline-compare').click();
    assert.match(await e09.locator('#sightline-feedback').innerText(),/do not yet match/);
    await e09.locator('[data-sightline-select="light"]').click();
    await e09.locator('[data-sightline-site="fence_view"]').click();
    await e09.locator('[data-sightline-select="view"]').click();
    await e09.locator('[data-sightline-site="overlook"]').click();
    await e09.locator('#sightline-compare').click();
    await hit(e09,'mark-steps_base:signpost');
    await hit(e09,'mark-signpost:lower_bend');
    await hit(e09,'mark-lower_bend:overlook');
    await hit(e09,'check-route');
    await hit(e09,'compare-symbol');
    await hit(e09,'review');
    await hit(e09,'finish-preview');

    // Returning and re-entering uses E09's updated fragment; E10 receives the corrected evidence.
    const beforeReturn=Number(await page.locator('iframe[data-frame-key="e08"]').getAttribute('data-load-count'));
    await e09.locator('#e08-return').click();
    await open(9,'e08');
    await page.waitForFunction(count=>Number(document.querySelector('iframe[data-frame-key="e08"]')?.dataset.loadCount)>count,beforeReturn);
    assert.match(await frame('e08').locator('#e09-callback').innerText(),/Nia: Milo.*revised PAPER questions.*CLOSED/);
    await frame('e08').locator('#e09-transfer').click();
    await open(10,'e09');
    await frame('e09').locator('#e10-paper').click();
    await open(11,'e10');
    const e10=frame('e10');
    assert.match(await e10.locator('#hill-context').innerText(),/Milo inspected 5 fictional clues/);
    const refreshNote=e10.locator('#e10-refresh-note');
    assert.equal(await refreshNote.innerText(),
      'Your E10 work is not saved. Choose “Restart story” to start E10 again; your E09 clues stay. If you refresh the whole game, it starts at Scene 1. The E09 clues will be gone, but earlier saves stay.');
    assert.equal(await refreshNote.isVisible(),true,'E10 explains its refresh behavior before the first action');
    if(width===390&&height===844){
      const measureEntry=async()=>{
        await e10.locator('[data-action="start"]').scrollIntoViewIfNeeded();
        return e10.locator('body').evaluate(()=>{
        const box=element=>{
          const r=element.getBoundingClientRect();
          return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width,height:r.height};
        };
        return {viewport:{width:innerWidth,height:innerHeight},
          documentWidth:document.documentElement.scrollWidth,
          note:box(document.querySelector('#e10-refresh-note')),
          start:box(document.querySelector('[data-action="start"]'))};
        });
      };
      const phoneEntry=await measureEntry();
      assert.ok(phoneEntry.note.top>=0&&phoneEntry.note.bottom<=phoneEntry.viewport.height,
        `refresh note is visible beside the first E10 action at 390×844: ${JSON.stringify(phoneEntry)}`);
      assert.ok(phoneEntry.start.top>=0&&phoneEntry.start.bottom<=phoneEntry.viewport.height,
        `the first E10 action remains visible with the note at 390×844: ${JSON.stringify(phoneEntry)}`);
      assert.ok(phoneEntry.note.bottom<=phoneEntry.start.top+1,
        `the refresh note precedes the first E10 control without overlap: ${JSON.stringify(phoneEntry)}`);
      await page.setViewportSize({width:1366,height:900});
      const desktopEntry=await measureEntry();
      assert.ok(desktopEntry.documentWidth<=desktopEntry.viewport.width+1,
        `E10 has no desktop horizontal overflow: ${JSON.stringify(desktopEntry)}`);
      assert.ok(desktopEntry.note.top>=0&&desktopEntry.note.bottom<=desktopEntry.viewport.height&&
        desktopEntry.start.top>=0&&desktopEntry.start.bottom<=desktopEntry.viewport.height,
        `refresh note and first action remain visible at desktop size: ${JSON.stringify(desktopEntry)}`);
      assert.ok(desktopEntry.note.bottom<=desktopEntry.start.top+1,
        `desktop refresh note precedes the first E10 control without overlap: ${JSON.stringify(desktopEntry)}`);
      await page.setViewportSize({width,height});
    }
    const e10Actions=[
      ['start'],['compare-symbol'],['walk','stone_edge'],['inspect','surface'],['suggest','surface:passing'],
      ['revise','surface:passing:resting'],['walk','quiet_corner'],['hear','quiet'],['place','quiet:shared'],
      ['walk','meeting_edge'],['hear','activity'],['place','activity:shared'],['test-one-slot'],
      ['place','quiet:left'],['place','activity:right'],['walk','notice_wall'],['inspect','holes'],
      ['suggest','holes:display'],['check-source'],['review-tradeoff'],['review'],['finish-paper']
    ];
    const playE10=async()=>{
      for(const [type,value] of e10Actions){
        const action=e10.locator(`[data-action="${type}"]${value?`[data-value="${value}"]`:''}`);
        await action.click();
      }
    };
    const incomingE09Context=await e10.locator('#hill-context').innerText();
    const storageBeforeE10Restart=await page.evaluate(()=>({
      local:Object.fromEntries(Array.from({length:localStorage.length},(_,index)=>localStorage.key(index))
        .sort().map(key=>[key,localStorage.getItem(key)])),
      session:Object.fromEntries(Array.from({length:sessionStorage.length},(_,index)=>sessionStorage.key(index))
        .sort().map(key=>[key,sessionStorage.getItem(key)]))
    }));
    await e10.locator('[data-action="start"]').click();
    await e10.locator('[data-action="compare-symbol"]').click();
    await e10.locator('#restart').click();
    assert.match(await e10.locator('#stage').innerText(),/opening/,
      'Restart story clears the unfinished E10 work');
    assert.equal(await e10.locator('#e09-return').isVisible(),true,
      'Restart story keeps the linked E09 clues available');
    assert.equal(await e10.locator('#hill-context').innerText(),incomingE09Context,
      'Restart story keeps the replay-validated E09 context');
    assert.equal(await e10.locator('#e11-paper').isVisible(),false,
      'Restart story does not leave an E11 handoff');
    assert.deepEqual(await page.evaluate(()=>({
      local:Object.fromEntries(Array.from({length:localStorage.length},(_,index)=>localStorage.key(index))
        .sort().map(key=>[key,localStorage.getItem(key)])),
      session:Object.fromEntries(Array.from({length:sessionStorage.length},(_,index)=>sessionStorage.key(index))
        .sort().map(key=>[key,sessionStorage.getItem(key)]))
    })),storageBeforeE10Restart,'Restart story adds no save or unlock writes');
    await playE10();
    assert.match(await e10.locator('#paper-comparison').innerText(),/FIRST|NOW/);
    const e10Frame=page.locator('iframe[data-frame-key="e10"]');
    const e10UrlBeforeReload=await e10Frame.evaluate(iframe=>iframe.contentWindow.location.href);
    const storageBeforeE10Reload=await page.evaluate(()=>{
      const snapshot=store=>Object.fromEntries(Array.from({length:store.length},(_,index)=>store.key(index))
        .sort().map(key=>[key,store.getItem(key)]));
      return {local:snapshot(localStorage),session:snapshot(sessionStorage)};
    });
    const e10LoadsBeforeReload=Number(await e10Frame.getAttribute('data-load-count'));
    await e10Frame.evaluate(iframe=>iframe.contentWindow.location.reload());
    await page.waitForFunction(count=>Number(document.querySelector('iframe[data-frame-key="e10"]').dataset.loadCount)>count,
      e10LoadsBeforeReload);
    assert.equal(await e10Frame.evaluate(iframe=>iframe.contentWindow.location.href),e10UrlBeforeReload,
      'refresh keeps the earned upstream E09 URL record');
    assert.match(await e10.locator('#stage').innerText(),/opening/,
      'refresh clears only E10’s in-memory PAPER work');
    assert.equal(await refreshNote.isVisible(),true,'the refresh explanation remains visible after Reload');
    assert.equal(await e10.locator('#e09-return').isVisible(),true,
      'the child can still return to the earned E09 clues');
    assert.equal(await e10.locator('#e11-paper').isVisible(),false,
      'refresh does not restore or imply an E11 handoff');
    assert.equal(await e10.locator('#hill-context').innerText(),incomingE09Context,
      'the replay-validated E09 evidence remains in E10 after refresh');
    assert.deepEqual(await page.evaluate(()=>{
      const snapshot=store=>Object.fromEntries(Array.from({length:store.length},(_,index)=>store.key(index))
        .sort().map(key=>[key,store.getItem(key)]));
      return {local:snapshot(localStorage),session:snapshot(sessionStorage)};
    }),storageBeforeE10Reload,'E10 refresh changes no E09 or formal progress storage');
    await playE10();
    assert.match(await e10.locator('#paper-comparison').innerText(),/FIRST|NOW/,
      'the child can replay E10 after refresh using the retained E09 context');
    assert.equal(await e10.locator('#e11-paper').isVisible(),true,
      'recompleting E10 re-enables its existing PAPER handoff');
    const e11Handoff=e10.locator('#e11-paper');
    const e10Doc=page.frames().find(child=>child.url().includes('/e10-scene/'));
    assert.ok(e10Doc,'the E10 Alpha frame is available for its child handoff');
    await e10Doc.evaluate(()=>{
      document.addEventListener('click',event=>{
        if(event.target?.closest?.('#e11-paper'))
          window.__alphaE10E11KeyboardClick={trusted:event.isTrusted,detail:event.detail};
      },true);
    });
    await e11Handoff.focus();
    await page.keyboard.press('Enter');
    await open(12,'e11');
    const e11=frame('e11');
    assert.deepEqual(await e10Doc.evaluate(()=>window.__alphaE10E11KeyboardClick),
      {trusted:true,detail:0},'E10→E11 handoff is a trusted keyboard activation');
    const e11Begin=e11.locator('#begin');
    await e11Begin.waitFor({state:'visible'});
    assert.equal(await e11Begin.evaluate(element=>element===document.activeElement),true,
      'keyboard E10→E11 handoff focuses the first E11 action');
    assert.ok(await e11Begin.evaluate(element=>element.matches(':focus-visible')),
      'the first E11 action has visible keyboard focus');
    const beginBounds=await e11Begin.boundingBox();
    const beginFrameBounds=await page.locator('iframe[data-frame-key="e11"]').boundingBox();
    assert.ok(beginBounds&&beginFrameBounds&&beginBounds.x>=0&&beginBounds.y>=0&&
      beginBounds.x+beginBounds.width<=width&&beginBounds.y+beginBounds.height<=height,
      `the focused E11 action is visible at ${viewportTag}: ${JSON.stringify({beginBounds,beginFrameBounds})}`);
    const alphaParentSkip=e11.locator('#alpha-parent-nav-skip');
    assert.equal(await alphaParentSkip.count(),1,'the E11 Alpha wrapper adds a parent-navigation skip');
    assert.equal(await alphaParentSkip.evaluate(el=>el===document.activeElement),false,
      'the skip does not take focus when the child E11 scene opens');
    assert.match(await e11.locator('#e10-linked-context').innerText(),/observed 2 fictional traces/);
    assert.match(await e11.locator('#e10-linked-notes').innerText(),/SIMULATED NEEDS/);
    assert.match(await e11.locator('#loop-status').innerText(),/Historic hill remains CLOSED/);

    await e11.getByRole('button',{name:'Begin the PAPER trial',exact:true}).click();
    await e11.getByRole('button',{name:'Place access strip (two middle cells)',exact:true}).click();
    await e11.getByRole('button',{name:'Place quiet seat',exact:true}).click();
    await e11.getByRole('button',{name:'Cell 0,1',exact:true}).click();
    await e11.getByRole('button',{name:'Place activity area',exact:true}).click();
    await e11.getByRole('button',{name:'Cell 0,2',exact:true}).click();
    await e11.getByRole('button',{name:'Test Quiet reader',exact:true}).click();
    await e11.getByRole('button',{name:'Test Activity group',exact:true}).click();
    assert.match(await e11.locator('#test-results').innerText(),/Quiet reader: RETRY/);
    await e11.getByRole('button',{name:'Save tested trial',exact:true}).click();
    await e11.getByRole('button',{name:'Place activity area',exact:true}).click();
    await e11.getByRole('button',{name:'Cell 2,1',exact:true}).click();
    await e11.getByRole('button',{name:'Test Quiet reader',exact:true}).click();
    await e11.getByRole('button',{name:'Test Activity group',exact:true}).click();
    assert.match(await e11.locator('#test-results').innerText(),/Quiet reader: PASS/);
    await e11.getByRole('button',{name:'Save tested trial',exact:true}).click();
    await e11.getByRole('button',{name:'Compare FIRST and NOW',exact:true}).click();
    assert.match(await e11.locator('#comparison').innerText(),/trial-1 → NOW trial-2/);
    const rationalePrompt=e11.locator('#citation-rationale-prompt');
    const jumpToLoop=e11.getByRole('button',{name:/Jump to the closing check.*跳到收尾檢查/});
    assert.equal(await rationalePrompt.isVisible(),false,
      'the E11 child cue stays hidden until the real player chooses an earlier clue');
    assert.equal(await jumpToLoop.isVisible(),false,
      'the optional jump stays hidden until an earlier clue is selected');
    const reviewFinale=e11.getByRole('button',{name:'Review NONCANONICAL finale',exact:true});
    assert.equal(await reviewFinale.isDisabled(),true,
      'the E11 finale still waits for its separate current-loop check');
    const alphaStorageBeforeE11Cue=await page.evaluate(()=>
      Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)]));
    const e11FrameElement=page.locator('iframe[data-frame-key="e11"]');
    await page.setViewportSize({width:320,height:568});
    const compactLayout=await page.evaluate(()=>{
      const frame=document.querySelector('iframe[data-frame-key="e11"]');
      return {parentWidth:innerWidth,parentHeight:innerHeight,parentScrollWidth:document.documentElement.scrollWidth,
        childWidth:frame.contentWindow.innerWidth,childScrollWidth:frame.contentDocument.documentElement.scrollWidth};
    });
    assert.equal(compactLayout.parentWidth,320);
    assert.equal(compactLayout.parentHeight,568);
    assert.ok(compactLayout.parentScrollWidth<=compactLayout.parentWidth+1,JSON.stringify(compactLayout));
    assert.ok(compactLayout.childScrollWidth<=compactLayout.childWidth+1,JSON.stringify(compactLayout));
    const focusE11ByKeyboard=async(target,label,direction='Tab',limit=180)=>{
      let presses=0;
      while(presses<limit&&!(await target.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')))){
        await page.keyboard.press(direction);presses++;
      }
      assert.equal(await target.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,
        `keyboard reaches ${label} with visible focus in ${presses} ${direction} presses`);
      const bounds=await target.boundingBox(),frameBounds=await e11FrameElement.boundingBox();
      const viewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight}));
      assert.ok(bounds&&frameBounds&&bounds.x>=frameBounds.x&&bounds.y>=frameBounds.y&&
        bounds.x+bounds.width<=frameBounds.x+frameBounds.width&&
        bounds.y+bounds.height<=frameBounds.y+frameBounds.height&&
        bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=viewport.width&&bounds.y+bounds.height<=viewport.height,
        `${label} focus remains visible in the ${viewport.width}x${viewport.height} player view: ${JSON.stringify({bounds,frameBounds,viewport})}`);
      const focusInset=await target.evaluate(el=>{
        const style=getComputedStyle(el);
        return Math.max(0,parseFloat(style.outlineOffset)||0)+(parseFloat(style.outlineWidth)||0);
      });
      const focusRing={x:bounds.x-focusInset,y:bounds.y-focusInset,
        right:bounds.x+bounds.width+focusInset,bottom:bounds.y+bounds.height+focusInset};
      assert.ok(focusRing.x>=frameBounds.x&&focusRing.y>=frameBounds.y&&
        focusRing.right<=frameBounds.x+frameBounds.width&&focusRing.bottom<=frameBounds.y+frameBounds.height&&
        focusRing.x>=0&&focusRing.y>=0&&focusRing.right<=viewport.width&&focusRing.bottom<=viewport.height,
        `${label} focus outline remains visible in the ${viewport.width}x${viewport.height} player view: ${JSON.stringify({focusRing,focusInset,frameBounds,viewport})}`);
      return presses;
    };
    const frameKeyboardFocus=async()=>e11FrameElement.evaluate(frame=>{
      const active=frame.contentDocument.activeElement,r=active.getBoundingClientRect(),fr=frame.getBoundingClientRect();
      return {label:(active.getAttribute('aria-label')||active.innerText||active.textContent||'').replace(/\s+/g,' ').trim(),
        focusVisible:active.matches(':focus-visible'),
        topRect:{left:fr.left+r.left,top:fr.top+r.top,right:fr.left+r.right,bottom:fr.top+r.bottom},
        frameRect:{left:fr.left,top:fr.top,right:fr.right,bottom:fr.bottom}};
    });
    const assertVisibleFrameFocus=async(focus,label)=>{
      const viewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight}));
      assert.ok(focus.focusVisible&&
        focus.topRect.left>=focus.frameRect.left&&focus.topRect.top>=focus.frameRect.top&&
        focus.topRect.right<=focus.frameRect.right&&focus.topRect.bottom<=focus.frameRect.bottom&&
        focus.topRect.left>=0&&focus.topRect.top>=0&&focus.topRect.right<=viewport.width&&focus.topRect.bottom<=viewport.height,
        `${label} keeps visible keyboard focus in the ${viewport.width}x${viewport.height} iframe view: ${JSON.stringify(focus)}`);
    };
    await e11.locator('#citation-controls').evaluate(host=>{
      const doc=host.ownerDocument,win=doc.defaultView;win.__e11CueKeyboardEvents=[];
      doc.addEventListener('click',event=>{
        const target=event.target.closest('#citation-controls button');
        if(target)win.__e11CueKeyboardEvents.push({label:target.innerText.trim(),trusted:event.isTrusted,detail:event.detail});
      },true);
    });
    const firstClue=e11.getByRole('button',{name:'Recall E09 closed hill',exact:true});
    const alternateClue=e11.getByRole('button',{name:'Recall E10 needs',exact:true});
    const firstClueTabs=await focusE11ByKeyboard(firstClue,'E09 closed hill clue');
    await page.keyboard.press('Enter');
    assert.equal(await rationalePrompt.isVisible(),true,
      'the child-selected earlier clue reveals the optional rationale cue');
    assert.equal(await rationalePrompt.getAttribute('data-line'),'S01E11-UI-001');
    assert.equal(await rationalePrompt.innerText(),
      'How did your clue help us change the plan? You can say, “We changed it because…”');
    const firstClueFocus=await frameKeyboardFocus();
    assert.equal(firstClueFocus.label,'Recall E10 needs');
    await assertVisibleFrameFocus(firstClueFocus,'after the rationale cue appears');
    const cueLayout=await rationalePrompt.evaluate(el=>{
      const r=el.getBoundingClientRect(),style=getComputedStyle(el);
      return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height,
        fontSize:parseFloat(style.fontSize),clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,
        viewportWidth:innerWidth,viewportHeight:innerHeight,documentWidth:document.documentElement.scrollWidth,
        safeTop:r.top,safeBottom:innerHeight-r.bottom,
        fullyVisible:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight};
    });
    assert.equal(cueLayout.viewportWidth,compactLayout.childWidth);
    assert.ok(cueLayout.fontSize>=16&&cueLayout.scrollWidth<=cueLayout.clientWidth+1,JSON.stringify(cueLayout));
    assert.ok(cueLayout.fullyVisible&&cueLayout.safeTop>=8&&cueLayout.safeBottom>=8&&
      cueLayout.documentWidth<=cueLayout.viewportWidth+1,
      `the newly shown rationale cue has an 8px scroll reserve in the 320px iframe viewport: ${JSON.stringify(cueLayout)}`);
    const cueBox=await rationalePrompt.boundingBox(),cueFrameBox=await e11FrameElement.boundingBox();
    assert.ok(cueBox&&cueFrameBox&&cueBox.x>=cueFrameBox.x&&cueBox.y>=cueFrameBox.y&&
      cueBox.x+cueBox.width<=cueFrameBox.x+cueFrameBox.width&&
      cueBox.y+cueBox.height<=cueFrameBox.y+cueFrameBox.height,
      `the prompt remains inside its visible E11 frame: ${JSON.stringify({cueBox,cueFrameBox})}`);
    await page.screenshot({path:'/tmp/wondervale-e11-clue-cue-keyboard-320x568.png'});
    const returnClueTabs=await focusE11ByKeyboard(
      e11.getByRole('button',{name:'Recall E07 shared use',exact:true}),
      'earlier clue after the cue', 'Shift+Tab');
    const alternateClueTabs=await focusE11ByKeyboard(alternateClue,'alternate E10 clue');
    await rationalePrompt.evaluate(el=>{el.style.fontFamily='monospace';el.style.fontSize='16px';});
    await page.keyboard.press('Enter');
    assert.match(await e11.locator('#citation').innerText(),/E10 needs/,
      'the child can change the selected clue using only the keyboard');
    assert.equal(await rationalePrompt.isVisible(),true);
    const compactChangedClueFocus=await frameKeyboardFocus();
    await assertVisibleFrameFocus(compactChangedClueFocus,'after changing the selected clue');
    const changedCueLayout=await rationalePrompt.evaluate(el=>{
      const r=el.getBoundingClientRect(),style=getComputedStyle(el);return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,
        height:r.height,fontSize:parseFloat(style.fontSize),fontFamily:style.fontFamily,
        safeTop:r.top,safeBottom:innerHeight-r.bottom,clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,
        documentWidth:document.documentElement.scrollWidth,
        viewportWidth:innerWidth,viewportHeight:innerHeight,
        fullyVisible:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight};
    });
    assert.ok(changedCueLayout.height>=105&&changedCueLayout.fontSize>=16&&changedCueLayout.fontFamily.includes('monospace')&&
      changedCueLayout.safeTop>=8&&changedCueLayout.safeBottom>=8&&
      changedCueLayout.scrollWidth<=changedCueLayout.clientWidth+1&&
      changedCueLayout.documentWidth<=changedCueLayout.viewportWidth+1&&changedCueLayout.fullyVisible,
      `changing the clue keeps a synthetic wrapped cue fully visible with an 8px reserve: ${JSON.stringify(changedCueLayout)}`);
    await page.screenshot({path:'/tmp/wondervale-e11-clue-changed-keyboard-320x568.png'});
    assert.equal(await reviewFinale.isDisabled(),true,
      'choosing the clue does not bypass the existing loop requirement');
    assert.equal(await jumpToLoop.isVisible(),true,'the optional bilingual navigation appears after clue selection');
    assert.equal(await jumpToLoop.locator('[lang="en"]').getAttribute('lang'),'en');
    assert.equal(await jumpToLoop.locator('[lang="zh-Hant"]').getAttribute('lang'),'zh-Hant');
    assert.equal(await jumpToLoop.evaluate(el=>el===document.activeElement),false,
      'showing the optional jump does not steal focus from clue re-selection');
    const compactJumpTabs=await focusE11ByKeyboard(jumpToLoop,'optional closing-check jump');
    const jumpLayout=await jumpToLoop.evaluate(el=>{
      const r=el.getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height,
        safeTop:r.top,safeBottom:innerHeight-r.bottom,viewportHeight:innerHeight,
        fullyVisible:r.top>=0&&r.bottom<=innerHeight};
    });
    assert.ok(jumpLayout.fullyVisible&&jumpLayout.safeTop>=8&&jumpLayout.safeBottom>=8,
      `the keyboard shortcut has an 8px visible scroll reserve in the 320px iframe: ${JSON.stringify(jumpLayout)}`);
    assert.ok(compactJumpTabs<=4,`the jump takes at most four Tabs after clue re-selection, got ${compactJumpTabs}`);
    await page.keyboard.press('Enter');
    const firstLoopAction=e11.getByRole('button',{name:'Add link: square ↔ market',exact:true});
    assert.equal(await firstLoopAction.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,
      'activating the optional jump focuses the first real loop link with visible focus');
    await assertVisibleFrameFocus(await frameKeyboardFocus(),'on the first loop link after the jump');
    assert.match(await e11.locator('#loop-status').innerText(),/Chosen links: none\. Connected current cycle: not established/);
    assert.equal(await reviewFinale.isDisabled(),true,'the optional jump leaves the existing Review gate closed');
    assert.match(await e11.locator('#chronicle').innerText(),/canonical events: 0; unlocks: 0/);
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)])),
      alphaStorageBeforeE11Cue,'the narrow-view jump writes no browser progress');
    const compactClueEvents=await e11.locator('#citation-controls').evaluate(host=>host.ownerDocument.defaultView.__e11CueKeyboardEvents);

    // Reflow the same earned, completed E11 setup at a wide viewport. The
    // existing comparison and both tested users remain in memory.
    await page.setViewportSize({width:1366,height:900});
    const wideLayout=await page.evaluate(()=>{
      const frame=document.querySelector('iframe[data-frame-key="e11"]');
      return {parentWidth:innerWidth,parentHeight:innerHeight,parentScrollWidth:document.documentElement.scrollWidth,
        childWidth:frame.contentWindow.innerWidth,childHeight:frame.contentWindow.innerHeight,
        childScrollWidth:frame.contentDocument.documentElement.scrollWidth};
    });
    assert.equal(wideLayout.parentWidth,1366);assert.equal(wideLayout.parentHeight,900);
    assert.ok(wideLayout.parentScrollWidth<=wideLayout.parentWidth+1&&wideLayout.childScrollWidth<=wideLayout.childWidth+1,
      JSON.stringify(wideLayout));
    assert.equal(await jumpToLoop.isVisible(),true,'the selected clue keeps the optional jump visible in the wide view');
    await e11.locator('#citation-controls').evaluate(host=>{
      host.ownerDocument.defaultView.__e11CueKeyboardEvents=[];
    });
    await firstClue.click();
    assert.match(await e11.locator('#citation').innerText(),/E09 closed hill/);
    assert.equal(await jumpToLoop.isVisible(),true,'reselecting a clue keeps the optional jump visible in the wide view');
    assert.equal(await jumpToLoop.evaluate(el=>el===document.activeElement),false,
      'wide-view clue selection does not steal focus to the jump');
    const wideJumpTabs=await focusE11ByKeyboard(jumpToLoop,'optional closing-check jump after wide-view pointer selection');
    assert.ok(wideJumpTabs<=4,`the wide-view jump takes at most four Tabs after clue selection, got ${wideJumpTabs}`);
    const wideCueLayout=await rationalePrompt.evaluate(el=>{
      const r=el.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,
        viewportWidth:innerWidth,viewportHeight:innerHeight,documentWidth:document.documentElement.scrollWidth,
        fullyVisible:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight};
    });
    assert.equal(wideCueLayout.fullyVisible,true,JSON.stringify(wideCueLayout));
    assert.ok(wideCueLayout.documentWidth<=wideCueLayout.viewportWidth+1,JSON.stringify(wideCueLayout));
    const wideJumpFocus=await frameKeyboardFocus();
    assert.equal(wideJumpFocus.label.includes('Recall '),false,
      'wide-view keyboard navigation ends on the explicit jump rather than a clue or hidden target');
    await page.keyboard.press('Enter');
    assert.equal(await firstLoopAction.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true,
      'the wide-view jump focuses the first real loop link with visible focus');
    await assertVisibleFrameFocus(await frameKeyboardFocus(),'on the first loop link after the wide-view jump');
    assert.match(await e11.locator('#loop-status').innerText(),/Chosen links: none\. Connected current cycle: not established/);
    assert.equal(await reviewFinale.isDisabled(),true,'the wide-view optional jump does not satisfy the loop or Review gate');
    assert.match(await e11.locator('#chronicle').innerText(),/canonical events: 0; unlocks: 0/);
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)])),
      alphaStorageBeforeE11Cue,'the wide-view jump writes no browser progress');
    const wideClueEvents=await e11.locator('#citation-controls').evaluate(host=>host.ownerDocument.defaultView.__e11CueKeyboardEvents);
    const keyboardActivations=[];
    for(const link of ['Add link: square ↔ market','Add link: market ↔ unnamed place',
      'Add link: unnamed place ↔ square']){
      const action=e11.getByRole('button',{name:link,exact:true});
      keyboardActivations.push({label:link,tabs:await focusE11ByKeyboard(action,link)});
      await page.keyboard.press('Enter');
      const focus=await frameKeyboardFocus();await assertVisibleFrameFocus(focus,'after '+link);
    }
    const checkLoop=e11.getByRole('button',{name:'Check the current loop',exact:true});
    keyboardActivations.push({label:'Check the current loop',tabs:await focusE11ByKeyboard(checkLoop,'current-loop check')});
    await page.keyboard.press('Enter');
    assert.match(await e11.locator('#loop-status').innerText(),/YES — FICTIONAL ONLY/);
    keyboardActivations.push({label:'Review NONCANONICAL finale',
      tabs:await focusE11ByKeyboard(reviewFinale,'separate E11 closing control')});
    await page.keyboard.press('Enter');
    const alphaPanel=page.locator('[aria-label="Read-only Season 1 Alpha Chronicle"]');
    await alphaPanel.waitFor({state:'visible'});
    const wideChronicleHeading=alphaPanel.locator('#alpha-chronicle-heading');
    assert.equal(await wideChronicleHeading.evaluate(el=>el===document.activeElement&&el.hasAttribute('data-alpha-keyboard-focus')),true,
      'keyboard Review transfers visible focus to the separate parent Chronicle in the wide view');
    const wideChronicleHeadingBox=await wideChronicleHeading.boundingBox();
    assert.ok(wideChronicleHeadingBox&&wideChronicleHeadingBox.x>=0&&wideChronicleHeadingBox.y>=0&&
      wideChronicleHeadingBox.x+wideChronicleHeadingBox.width<=1366&&wideChronicleHeadingBox.y+wideChronicleHeadingBox.height<=900,
      `the focused parent Chronicle heading fits the wide viewport: ${JSON.stringify(wideChronicleHeadingBox)}`);
    assert.deepEqual(compactClueEvents.map(({label,trusted,detail})=>({label,trusted,detail})),[
      {label:'Recall E09 closed hill',trusted:true,detail:0},
      {label:'Recall E10 needs',trusted:true,detail:0}
    ],'both compact-view clue choices were activated by trusted Enter keypresses');
    assert.deepEqual(wideClueEvents.map(({label,trusted,detail})=>({label,trusted,detail})),[
      {label:'Recall E09 closed hill',trusted:true,detail:1}
    ],'the wide-view clue selection used a trusted pointer action before the keyboard jump');
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)])),
      alphaStorageBeforeE11Cue,'E11 keyboard clue and review actions do not alter browser progress storage');
    const wideWidthAfterReview=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));
    assert.ok(wideWidthAfterReview.document<=wideWidthAfterReview.viewport+1,JSON.stringify(wideWidthAfterReview));
    console.log(`E11 clue jump keyboard PASS: 320x568 CSS px clue/jump Tabs ${firstClueTabs}/${returnClueTabs}/${alternateClueTabs}/${compactJumpTabs}; 1366x900 CSS px pointer→jump Tabs ${wideJumpTabs}; loop/review Tab counts ${keyboardActivations.map(item=>item.tabs).join('/')}`);
    await page.setViewportSize({width,height});
    assert.match(await e11.locator('#hook').innerText(),
      /What real evidence and permissions are still missing\?/,
      'the approved missing-evidence question remains in the E11 finale');
    const chronicleHeading=alphaPanel.locator('#alpha-chronicle-heading');
    // The test restores its original viewport after the 320x568 keyboard case.
    await chronicleHeading.scrollIntoViewIfNeeded();
    assert.equal(await chronicleHeading.evaluate(el=>el===document.activeElement),true,
      'the keyboard review moves focus to the newly shown parent Chronicle heading');
    const headingFocusStyle=await chronicleHeading.evaluate(el=>({
      keyboardIndicator:el.hasAttribute('data-alpha-keyboard-focus'),
      outlineStyle:getComputedStyle(el).outlineStyle,outlineWidth:parseFloat(getComputedStyle(el).outlineWidth)
    }));
    assert.equal(headingFocusStyle.keyboardIndicator,true,
      'the trusted keyboard review marks the new parent heading for visible focus');
    assert.equal(headingFocusStyle.outlineStyle,'solid');
    assert.ok(headingFocusStyle.outlineWidth>=3,JSON.stringify(headingFocusStyle));
    const chronicleHeadingBounds=await chronicleHeading.evaluate(el=>{
      const rect=el.getBoundingClientRect();
      return {left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom};
    });
    assert.ok(chronicleHeadingBounds.left>=0&&chronicleHeadingBounds.top>=0&&
      chronicleHeadingBounds.right<=width&&chronicleHeadingBounds.bottom<=height,
      `the focused Chronicle heading is visible at ${viewportTag}: ${JSON.stringify(chronicleHeadingBounds)}`);
    assert.equal(await alphaParentSkip.evaluate(el=>el===document.activeElement),false,
      'the parent-navigation skip does not take focus as a side effect of the review');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.locator('#previous-scene').evaluate(el=>el===document.activeElement),true,
      'Shift+Tab from the Chronicle reaches the parent Previous scene control');
    assert.ok(await page.locator('#previous-scene').evaluate(el=>el.matches(':focus-visible')),
      'Previous scene receives visible reverse keyboard focus');
    assert.equal(await chronicleHeading.evaluate(el=>el.hasAttribute('data-alpha-keyboard-focus')),false,
      'the explicit keyboard outline clears after reverse navigation');
    assert.equal(await page.locator('#scene-position').innerText(),'Scene 12 of 12',
      'reverse navigation does not activate Previous scene');
    assert.match(await alphaPanel.innerText(),/E02\/E03 prerequisites replay-checked/);
    assert.equal(await alphaPanel.locator('#alpha-chronicle-persistence').innerText(),
      'This E11 PAPER result is not saved when you close this page.');
    const alphaEntries=await page.locator('#alpha-chronicle-entries li').allInnerTexts();
    assert.deepEqual(alphaEntries.map(entry=>entry.split(':')[0]),[
      'E02–E03','E04','E05','E06 Current','E06 Lower','E07','E08','E09','E10','E11'
    ],'E11 shows the replay-validated Season 1 Alpha Chronicle across the played scenes');
    assert.match(await e11.locator('#chronicle').innerText(),/canonical events: 0; unlocks: 0/);
    assert.match(alphaEntries.at(-1),/layout cells placed: 4; model review: recorded/);
    assert.match(alphaEntries.at(-1),
      /FIRST trial-1: quiet reader RETRY, activity group PASS; NOW trial-2: quiet reader PASS, activity group PASS; comparison recorded/);
    const chronicleLayout=await alphaPanel.evaluate(element=>{
      const panel=element.getBoundingClientRect();
      const luminance=color=>{
        const [r,g,b]=color.match(/[\d.]+/g).slice(0,3).map(n=>{n=Number(n)/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2;});
        return .2126*r+.7152*g+.0722*b;
      };
      const small=getComputedStyle(element.querySelector('.small'));
      const background=getComputedStyle(element).backgroundColor;
      const textLuminance=luminance(small.color),backgroundLuminance=luminance(background);
      const entries=[...element.querySelectorAll('li')].map(item=>({
        fontSize:parseFloat(getComputedStyle(item).fontSize),
        right:item.getBoundingClientRect().right
      }));
      return {clientWidth:element.clientWidth,scrollWidth:element.scrollWidth,panelRight:panel.right,
        smallFont:parseFloat(small.fontSize),
        smallContrast:(Math.max(textLuminance,backgroundLuminance)+.05)/(Math.min(textLuminance,backgroundLuminance)+.05),entries};
    });
    assert.ok(chronicleLayout.scrollWidth<=chronicleLayout.clientWidth+1,
      `Alpha Chronicle has no horizontal overflow at ${viewportTag}`);
    assert.ok(chronicleLayout.entries.every(entry=>entry.right<=chronicleLayout.panelRight+1),
      `all Chronicle rows remain within the panel at ${viewportTag}`);
    if(width<=700){
      assert.ok(chronicleLayout.entries.every(entry=>entry.fontSize>=16),
        `mobile Chronicle rows stay at readable 16px at ${viewportTag}`);
      assert.ok(chronicleLayout.smallFont>=14.4,
        `mobile Chronicle source note stays at readable 14.4px at ${viewportTag}`);
    }
    assert.ok(chronicleLayout.smallContrast>=4.5,
      `Alpha Chronicle disclaimer text meets 4.5:1 contrast at ${viewportTag}: ${chronicleLayout.smallContrast}`);
    assert.equal(await e11.locator('#revisit').isVisible(),true,
      'the child-earned FIRST and NOW boards are visible after the corrected review');
    for(const [stage,id] of [['first','#revisit-first'],['now','#revisit-now']]){
      await e11.locator(id).evaluate(element=>
        element.scrollIntoView({block:'start',behavior:'instant'}));
      await page.screenshot({path:`test-results/season1-alpha-e11-${stage}-board-${viewportTag}.png`});
    }
    await alphaPanel.evaluate(element=>
      element.scrollIntoView({block:'start',behavior:'instant'}));
    await page.screenshot({path:`test-results/season1-alpha-e11-alpha-chronicle-${viewportTag}.png`});
    await page.screenshot({path:`test-results/season1-alpha-e11-alpha-chronicle-full-${viewportTag}.png`,fullPage:true});

    // Focused 320x700 CSS viewport proxy, representing 640px at 200%, for
    // child-to-parent keyboard and touch navigation. This is not browser zoom.
    await page.setViewportSize({width:320,height:700});
    const mobileChronicle=await alphaPanel.evaluate(element=>({
      viewportWidth:innerWidth,documentWidth:document.documentElement.scrollWidth,
      panelWidth:element.clientWidth,panelScrollWidth:element.scrollWidth,
      headingFont:parseFloat(getComputedStyle(element.querySelector('h2')).fontSize),
      sourceFont:parseFloat(getComputedStyle(element.querySelector('#alpha-chronicle-source')).fontSize),
      entryFont:parseFloat(getComputedStyle(element.querySelector('li')).fontSize),
      noteFont:parseFloat(getComputedStyle(element.querySelector('.small')).fontSize)
    }));
    assert.equal(mobileChronicle.viewportWidth,320);
    assert.ok(mobileChronicle.documentWidth<=320,JSON.stringify(mobileChronicle));
    assert.ok(mobileChronicle.panelScrollWidth<=mobileChronicle.panelWidth+1,JSON.stringify(mobileChronicle));
    assert.ok(mobileChronicle.headingFont>=16&&mobileChronicle.sourceFont>=16&&
      mobileChronicle.entryFont>=16&&mobileChronicle.noteFont>=14.4,JSON.stringify(mobileChronicle));
    const targetWidths=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));
    assert.ok(targetWidths.document<=targetWidths.viewport+1,JSON.stringify(targetWidths));
    const e11Frame=page.locator('iframe[data-frame-key="e11"]');
    const childWidths=await e11Frame.evaluate(element=>({
      viewport:element.contentWindow.innerWidth,
      document:element.contentDocument.documentElement.scrollWidth
    }));
    assert.ok(childWidths.document<=childWidths.viewport+1,JSON.stringify(childWidths));
    const finalChronicleEntry=alphaPanel.locator('#alpha-chronicle-entries li').last();
    assert.match(await finalChronicleEntry.innerText(),/^E11:.*layout cells placed: 4; model review: recorded/);
    assert.match(await finalChronicleEntry.innerText(),
      /FIRST trial-1: quiet reader RETRY, activity group PASS; NOW trial-2: quiet reader PASS, activity group PASS/);
    for(const [label,target] of [
      ['Alpha Chronicle heading',alphaPanel.locator('h2')],
      ['E11 child-facing Chronicle entry',finalChronicleEntry]
    ]){
      await target.scrollIntoViewIfNeeded();
      const rect=await target.boundingBox();
      assert.ok(rect&&rect.width>0&&rect.height>0&&rect.x>=0&&rect.x+rect.width<=320&&
        rect.y>=0&&rect.y+rect.height<=700,
        `${label} stays reachable in the 320px CSS viewport: ${JSON.stringify(rect)}`);
    }
    await page.screenshot({path:'test-results/season1-alpha-e11-alpha-chronicle-320x700-proxy.png',fullPage:true});

    const alphaKeysBeforeSkip=await page.evaluate(()=>Object.keys(localStorage).sort());
    const productionValuesBeforeSkip=await outside.evaluate(()=>Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)]));
    // Enter E11 through the parent scene list, then Tab into the child's
    // first focusable control. The skip is visible but never auto-focused.
    await page.locator('#scene-steps [data-slot="12"]').focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    assert.equal(await alphaParentSkip.evaluate(el=>el===document.activeElement),true,
      'one Tab from the parent scene list enters E11 on its Alpha parent-navigation skip');
    assert.ok(await alphaParentSkip.evaluate(el=>el.matches(':focus-visible')),
      'the focused skip is visibly outlined');
    const skipRect=await alphaParentSkip.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,
        viewportWidth:innerWidth,viewportHeight:innerHeight,
        visible:r.width>0&&r.height>0&&r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight};
    });
    assert.ok(skipRect.visible,'the focused child skip is visible: '+JSON.stringify(skipRect));
    const skipFrameRect=await e11Frame.evaluate(element=>{
      const r=element.getBoundingClientRect();
      return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,
        viewportWidth:innerWidth,viewportHeight:innerHeight,
        visible:r.right>0&&r.bottom>0&&r.left<innerWidth&&r.top<innerHeight};
    });
    assert.ok(skipFrameRect.visible,'the focused child skip remains in the parent viewport: '+JSON.stringify(skipFrameRect));
    await page.screenshot({path:'test-results/season1-alpha-e11-skip-focused-320x700-proxy.png'});
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#previous-scene').evaluate(el=>el===document.activeElement),true,
      'activating the child skip moves focus to the parent Previous scene control');
    const previousOutline=await page.locator('#previous-scene').evaluate(el=>({
      style:getComputedStyle(el).outlineStyle,width:parseFloat(getComputedStyle(el).outlineWidth)
    }));
    assert.equal(previousOutline.style,'solid');
    assert.ok(previousOutline.width>=3,JSON.stringify(previousOutline));
    const previousRect=await page.locator('#previous-scene').evaluate(el=>{
      const r=el.getBoundingClientRect();
      return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,
        viewportWidth:innerWidth,viewportHeight:innerHeight,scrollY,
        visible:r.width>0&&r.height>0&&r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight};
    });
    assert.ok(previousRect.visible,
      'Previous scene stays visible when the child skip transfers focus: '+JSON.stringify(previousRect));
    await page.screenshot({path:'test-results/season1-alpha-e11-previous-focused-320x700-proxy.png'});
    assert.equal(await page.locator('#scene-position').innerText(),'Scene 12 of 12',
      'the skip moves focus without changing the current E11 scene');
    await page.keyboard.press('Enter');
    await alphaPanel.waitFor({state:'hidden'});
    assert.equal(await page.locator('#scene-position').innerText(),'Scene 11 of 12');
    assert.equal(await frame('e10').locator('#alpha-parent-nav-skip').count(),0,
      'the E11 skip is absent from other Alpha episodes');
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('#next-scene').evaluate(el=>el===document.activeElement),true);
    assert.ok(await page.locator('#next-scene').evaluate(el=>el.matches(':focus-visible')));
    await page.keyboard.press('Enter');
    await alphaPanel.waitFor({state:'visible'});
    assert.equal(await page.locator('#scene-position').innerText(),'Scene 12 of 12');
    assert.equal(await alphaParentSkip.evaluate(el=>el===document.activeElement),false,
      'returning to E11 does not steal focus from parent scene navigation');
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).sort()),alphaKeysBeforeSkip,
      'keyboard navigation adds no Alpha save keys');
    assert.deepEqual(await outside.evaluate(()=>Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)])),
      productionValuesBeforeSkip,'keyboard navigation leaves the production preview origin untouched');
    assert.match(await e11.locator('#chronicle').innerText(),/canonical events: 0; unlocks: 0/);

    const touchTarget=page.locator('#scene-steps [data-slot="11"]');
    await touchTarget.evaluate(button=>button.addEventListener('pointerdown',event=>{
      button.dataset.alphaAuditPointer=event.pointerType;
    },{once:true}));
    await touchTarget.tap();
    assert.equal(await touchTarget.getAttribute('data-alpha-audit-pointer'),'touch');
    await alphaPanel.waitFor({state:'hidden'});
    await page.locator('#scene-steps [data-slot="12"]').tap();
    await alphaPanel.waitFor({state:'visible'});
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).sort()),alphaKeysBeforeSkip,
      'touch navigation adds no Alpha save keys');
    assert.deepEqual(await outside.evaluate(()=>Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)])),
      productionValuesBeforeSkip,'touch navigation leaves the production preview origin untouched');
    assert.match(await e11.locator('#chronicle').innerText(),/canonical events: 0; unlocks: 0/);
    await page.setViewportSize({width,height});

    // Two individually valid E04 replays must not be interchangeable once
    // the Station has been earned. Rebuild the alternative without the two
    // wrong placements in a detached copy of the live storage.
    const continuity=await page.evaluate(async()=>{
      const {buildAlphaChronicle,ALPHA_E05_E06_KEY}=await import('/season-alpha/alpha-chronicle.mjs');
      const {publishE04AlphaHandoff,validateE04AlphaHandoff,ALPHA_HANDOFF_KEY}=await import('/season-alpha/e04-e05-handoff.mjs');
      const {DRAFT_KEY,replayChronology}=await import('/engine/s01e04-chronology.mjs');
      const {E04_ALPHA_PACK}=await import('/season-alpha/e04-script-model.mjs');
      // Exercise alternative histories in a detached copy, not the live
      // origin: hidden E04 observes storage events and correctly invalidates
      // its handoff when another document changes the draft.
      const snapshot=new Map(Object.keys(localStorage).map(key=>[key,localStorage.getItem(key)]));
      const storage={
        getItem:key=>snapshot.get(key)??null,
        setItem:(key,value)=>snapshot.set(key,String(value)),
        removeItem:key=>snapshot.delete(key)
      };
      const station=storage.getItem(ALPHA_E05_E06_KEY);
      const originalDraft=storage.getItem(DRAFT_KEY);
      const originalHandoff=storage.getItem(ALPHA_HANDOFF_KEY);
      const frame=document.querySelector('iframe[data-frame-key="e11"]');
      const returnLink=frame.contentDocument.getElementById('e10-return');
      const hash=returnLink&&!returnLink.hidden?new URL(returnLink.href).hash:null;
      const build=()=>buildAlphaChronicle(storage,station,hash);
      const before=!!build();
      const history=JSON.parse(originalDraft).history.filter(action=>
        !(action.type==='place'&&((action.id==='station-route-copy'&&action.slot==='later')||
          (action.id==='garden-route-update'&&action.slot==='earlier'))));
      const alternative=replayChronology(history,E04_ALPHA_PACK,'draft_preview');
      if(!alternative)return {before,alternative:false};
      storage.setItem(DRAFT_KEY,JSON.stringify(alternative));
      const href=publishE04AlphaHandoff(alternative,storage);
      const valid=!!href&&!!validateE04AlphaHandoff(href.slice(href.indexOf('#')),storage);
      return {before,alternative:valid&&originalHandoff!==storage.getItem(ALPHA_HANDOFF_KEY),
        rejected:build()===null};
    });
    assert.deepEqual(continuity,{before:true,alternative:true,rejected:true},
      'a different valid E04 replay cannot reuse the previously earned Station visit and finale');
    // Reload with the child-earned reviewed replay, not an invented completion.
    // The same iframe element now owns a different document. Undo/re-review
    // must update the parent ledger without navigating the parent or changing storage.
    const finaleFrame=page.locator('iframe[data-frame-key="e11"]');
    const finaleLoads=Number(await finaleFrame.getAttribute('data-load-count'));
    await finaleFrame.evaluate(element=>{
      const child=element.contentWindow;
      const returnLink=element.contentDocument.getElementById('e10-return');
      child.location.replace(child.location.pathname+child.location.search+new URL(returnLink.href).hash);
      child.location.reload();
    });
    await page.waitForFunction(count=>Number(document.querySelector('iframe[data-frame-key="e11"]').dataset.loadCount)>count,finaleLoads);
    await alphaPanel.waitFor({state:'visible'});
    assert.deepEqual(await page.locator('#alpha-chronicle-entries li').allInnerTexts(),alphaEntries);
    await e11.locator('#undo-paper').click();
    await alphaPanel.waitFor({state:'hidden'});
    await e11.getByRole('button',{name:'Review NONCANONICAL finale',exact:true}).click();
    await alphaPanel.waitFor({state:'visible'});
    assert.deepEqual(await page.locator('#alpha-chronicle-entries li').allInnerTexts(),alphaEntries,
      'reloaded E11 document drives the parent Chronicle on undo and re-review');
    await page.locator('#scene-steps [data-slot="11"]').click();
    assert.equal(await alphaPanel.isVisible(),false,'leaving E11 hides its Chronicle');
    await page.locator('#scene-steps [data-slot="12"]').click();
    await alphaPanel.waitFor({state:'visible'});
    assert.deepEqual(await page.locator('#alpha-chronicle-entries li').allInnerTexts(),alphaEntries,
      'revisiting the still-live E11 document restores the reducer-derived Chronicle');
    const earnedE11Url=await finaleFrame.evaluate(element=>element.contentWindow.location.href);
    await e11.locator('#restart').click();
    await alphaPanel.waitFor({state:'hidden'});
    assert.equal(await e11.locator('#e10-return').isVisible(),true,
      'the E10 replay link remains available after E11 reset');
    const resetGate=await page.evaluate(async()=>{
      const {buildAlphaChronicle,ALPHA_E05_E06_KEY}=await import('/season-alpha/alpha-chronicle.mjs');
      const frame=document.querySelector('iframe[data-frame-key="e11"]');
      const link=frame.contentDocument.getElementById('e10-return');
      return buildAlphaChronicle(localStorage,localStorage.getItem(ALPHA_E05_E06_KEY),
        link&&!link.hidden?new URL(link.href).hash:null)===null;
    });
    assert.equal(resetGate,true,'reset reducer history withdraws the parent Chronicle');
    const e11LoadsBeforeReplayRestore=Number(await page.locator('iframe[data-frame-key="e11"]').getAttribute('data-load-count'));
    await finaleFrame.evaluate((element,earnedUrl)=>{
      const child=element.contentWindow;
      child.location.replace(earnedUrl);
      child.location.reload();
    },earnedE11Url);
    await page.waitForFunction(count=>Number(document.querySelector('iframe[data-frame-key="e11"]').dataset.loadCount)>count,e11LoadsBeforeReplayRestore);
    await alphaPanel.waitFor({state:'visible'});
    await e11.locator('#e10-return').click();
    await open(11,'e10');
    const returnedE10=frame('e10');
    const e11LoadsBeforeE10Reset=Number(await page.locator('iframe[data-frame-key="e11"]').getAttribute('data-load-count'));
    await returnedE10.locator('#restart').click();
    await page.waitForFunction(count=>Number(document.querySelector('iframe[data-frame-key="e11"]').dataset.loadCount)>count,e11LoadsBeforeE10Reset);
    await page.locator('#scene-steps [data-slot="12"]').click();
    await alphaPanel.waitFor({state:'hidden'});
    assert.equal(await e11.locator('#e10-return').isVisible(),false,
      'E10 restart withdraws the stale downstream E11 return record');
    const e08Frame=page.locator('iframe[data-frame-key="e08"]');
    const e09Frame=page.locator('iframe[data-frame-key="e09"]');
    await page.locator('#scene-steps [data-slot="9"]').click();
    const earnedE08Url=await e08Frame.evaluate(element=>element.contentWindow.location.href);
    const earnedE09Url=await e09Frame.evaluate(element=>element.contentWindow.location.href);
    assert.match(await e08.locator('#e09-callback').innerText(),/Nia: Milo, your revised PAPER questions/);
    const e08DownstreamCounts=await page.evaluate(()=>Object.fromEntries(['e09','e10','e11'].map(key=>[
      key,Number(document.querySelector(`iframe[data-frame-key="${key}"]`).dataset.loadCount)
    ])));
    await confirmRestart(e08,'[data-key="restart"]',
      'Restart E08? This clears E08 and any later PAPER work (E09–E11). Earlier scenes stay.');
    await page.waitForFunction(counts=>Object.entries(counts).every(([key,count])=>
      Number(document.querySelector(`iframe[data-frame-key="${key}"]`).dataset.loadCount)>count),e08DownstreamCounts);
    assert.match(await e08.locator('#stage').innerText(),/opening/,'E08 restart resets its own PAPER story');
    assert.doesNotMatch(await e08.locator('#e09-callback').innerText(),/Nia: Milo, your revised PAPER questions/,
      'E08 restart clears its own returned E09 context');
    const e08LoadAfterRestart=Number(await e08Frame.getAttribute('data-load-count'));
    await e08Frame.evaluate((element,earnedUrl)=>{
      element.contentWindow.location.replace(earnedUrl);
      element.contentWindow.location.reload();
    },earnedE08Url);
    await page.waitForFunction(count=>Number(document.querySelector('iframe[data-frame-key="e08"]').dataset.loadCount)>count,e08LoadAfterRestart);
    assert.match(await e08.locator('#e09-callback').innerText(),/Nia: Milo, your revised PAPER questions/,
      'restoring the previously earned E08 replay recreates the E09 callback before upstream reset');
    await page.locator('#scene-steps [data-slot="10"]').click();
    const e09LoadsAfterE08Reset=Number(await e09Frame.getAttribute('data-load-count'));
    await e09Frame.evaluate((element,earnedUrl)=>{
      element.contentWindow.location.replace(earnedUrl);
      element.contentWindow.location.reload();
    },earnedE09Url);
    await page.waitForFunction(count=>Number(document.querySelector('iframe[data-frame-key="e09"]').dataset.loadCount)>count,e09LoadsAfterE08Reset);
    assert.equal(await e09.locator('#e10-paper').isVisible(),true,
      'restoring the earned E09 replay recreates its child-tested E10 handoff');
    const e09DownstreamCounts=await page.evaluate(()=>Object.fromEntries(['e10','e11'].map(key=>[
      key,Number(document.querySelector(`iframe[data-frame-key="${key}"]`).dataset.loadCount)
    ])));
    await confirmRestart(e09,'#restart',
      'Restart E09? This clears E09 and any later PAPER work (E10–E11). Earlier scenes stay.');
    await page.waitForFunction(counts=>Object.entries(counts).every(([key,count])=>
      Number(document.querySelector(`iframe[data-frame-key="${key}"]`).dataset.loadCount)>count),e09DownstreamCounts);
    assert.match(await e09.locator('#stage').innerText(),/opening/,'E09 restart resets its own PAPER survey');
    assert.equal(await e09.locator('#e08-return').isVisible(),true,
      'E09 restart retains its upstream E08 context');
    assert.equal(await e09.locator('#e10-paper').isVisible(),false,
      'E09 restart withdraws the dependent E10 handoff');
    const e09LoadsAfterRestart=Number(await e09Frame.getAttribute('data-load-count'));
    await e09Frame.evaluate(element=>element.contentWindow.location.reload());
    await page.waitForFunction(count=>Number(document.querySelector('iframe[data-frame-key="e09"]').dataset.loadCount)>count,e09LoadsAfterRestart);
    assert.match(await e09.locator('#stage').innerText(),/opening/,
      'the E09 restart entry remains replay-consistent after iframe reload');
    assert.equal(await e09.locator('#e08-return').isVisible(),true);
    assert.equal(await e09.locator('#e10-paper').isVisible(),false);
    await page.locator('#scene-steps [data-slot="8"]').click();
    assert.equal(await e07.locator('#e06-world').isVisible(),true,
      'the E06 Lower Garden visualization survives Alpha scene switching');
    assert.equal(await e07.locator('#e06-garden-tiles [data-site="raised-pocket"]').getAttribute('data-marker'),'true');
    assert.match(await e08.locator('#e09-callback').innerText(),/Nia: Milo, your revised PAPER questions/,
      'setup: the returned E09 replay is still visible through the downstream E08 scene');
    const downstreamLoadCounts=await page.evaluate(()=>Object.fromEntries(['e08','e09','e10','e11'].map(key=>[
      key,Number(document.querySelector(`iframe[data-frame-key="${key}"]`).dataset.loadCount)
    ])));
    await e07.locator('[data-key="restart"]').click();
    await page.waitForFunction(counts=>Object.entries(counts).every(([key,count])=>
      Number(document.querySelector(`iframe[data-frame-key="${key}"]`).dataset.loadCount)>count),downstreamLoadCounts);
    assert.match(await e07.locator('#stage').innerText(),/opening/,
      'E07 restart resets its own PAPER story');
    assert.match(await e07.locator('#e06-transfer-note').innerText(),/E06 hypothetical PAPER sprout/,
      'E07 restart preserves the upstream E06 handoff context');
    assert.equal(await e07.locator('#e06-world').isVisible(),true,
      'E07 restart preserves the replay-derived E06 garden world visualization');
    assert.match(await e07.locator('.world .place').nth(0).innerText(),/Current Garden[\s\S]*Healthy NOW; not moved/);
    assert.equal(await e07.locator('#e06-garden-tiles [data-site="raised-pocket"]').getAttribute('data-marker'),'true');
    await page.locator('#scene-steps [data-slot="9"]').click();
    assert.doesNotMatch(await e08.locator('#e09-callback').innerText(),/Nia: Milo, your revised PAPER questions/,
      'E07 restart withdraws stale downstream E09 replay in the Alpha shell');
    const alphaKeys=await page.evaluate(()=>Object.keys(localStorage).sort());
    assert.deepEqual(alphaKeys,[
      'wondervale-alpha-s01e04-e05-replay-v1','wondervale-progress-v1',
      'wondervale-alpha-s01e05-e06-replay-v1',
      'wondervale-s01e02-progress-v1','wondervale-s01e03-progress-v1',
      'wondervale-s01e04-authoring-preview-v1'
    ].sort(),'only the isolated Alpha origin contains the four replayed episodes and handoff');
    assert.equal(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).phase,'wondervale-s01e04-authoring-preview-v1'),'completed');
    assert.deepEqual(await outside.evaluate(keys=>keys.map(key=>localStorage.getItem(key)),
      [E02_SAVE_KEY,E03_SAVE_KEY]),outsideSentinels.map(([,value])=>value),
      'the production-preview origin keeps its independent save sentinels');
    assert.notEqual(await page.evaluate(()=>location.origin),outsideOrigin);
    assert.deepEqual(errors,[],'full E01-E11 alpha journey page errors');
    if(playerPackageMode)
      assert.deepEqual([...unexpectedHttpRequests],[],
        'player package browser requests stayed on the staged and isolated sentinel origins');
    const pageWidth=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));
    assert.ok(pageWidth.document<=pageWidth.viewport+1,`Alpha page has no horizontal overflow at ${viewportTag}`);
    console.log(`Season 1 Alpha Chromium PASS at ${viewportTag}: one child-played E01→E11 journey, E04 replay-earned Station handoff, E06 session continuity, corrected world evidence, E11 FIRST/NOW, isolated browser storage, readable Chronicle`);
  }finally{await context.close();}
}finally{await browser.close();}
