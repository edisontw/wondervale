// A trusted keyboard activation of E09's earned Alpha handoff enters E10 ready to act.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import * as E09 from '../e09-scene/scene-model.mjs';
import {sevenSceneUpstream} from './fixtures/season1-e04-e09-paper.mjs';
import {encodeHillTransfer} from '../authoring-labs/e08-e09-scene-transfer.mjs';

const base=process.env.WONDERVALE_ALPHA_TEST_URL||'http://127.0.0.1:4174';
const viewport={width:568,height:320};
const upstream=sevenSceneUpstream();
const fragment=encodeHillTransfer(upstream.e08,upstream.e09,upstream.e07,upstream.e06);
assert.ok(fragment&&E09.replay(upstream.e09.history),
  'the late E09 Alpha setup comes from strictly replayed PAPER evidence');

const browser=await chromium.launch({headless:true});
try{
  const context=await browser.newContext({viewport,hasTouch:true,reducedMotion:'reduce'});
  try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    assert.equal((await page.goto(base+'/season-alpha/'))?.status(),200);
    await page.waitForSelector('iframe[data-frame-key="e01"][data-loaded="true"]');
    const storageBefore=await page.evaluate(()=>Object.keys(localStorage).sort());

    // Enter E09 with the keyboard; replace its visit with the strict late-PAPER fixture.
    for(let i=0;i<10;i++)await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(()=>document.activeElement?.dataset?.slot),'10');
    await page.keyboard.press('Enter');
    const e09Frame=page.locator('iframe[data-frame-key="e09"]');
    await page.waitForFunction(()=>{
      const frame=document.querySelector('iframe[data-frame-key="e09"]');
      return frame&&!frame.hidden&&frame.dataset.loaded==='true';
    });
    const priorLoads=Number(await e09Frame.getAttribute('data-load-count'));
    await page.evaluate(url=>{
      document.querySelector('iframe[data-frame-key="e09"]').src=url;
    },base+'/e09-scene/?alpha-fixture=keyboard-handoff'+fragment);
    await page.waitForFunction(count=>Number(
      document.querySelector('iframe[data-frame-key="e09"]')?.dataset.loadCount)>count,priorLoads);

    const e09doc=page.frames().find(frame=>frame.url().includes('/e09-scene/'));
    assert.ok(e09doc,'the Alpha E09 frame is loaded');
    const handoff=e09doc.locator('#e10-paper');
    assert.equal(await handoff.isVisible(),true,'strict E09 replay earns the E10 handoff');
    await e09doc.evaluate(()=>{
      window.__keyboardHandoff=[];
      document.addEventListener('click',event=>{
        if(event.target?.closest?.('#e10-paper'))
          window.__keyboardHandoff.push({trusted:event.isTrusted,detail:event.detail});
      },true);
    });
    // Focus sets up the link as the active keyboard target; Enter is the player activation.
    await handoff.focus();
    assert.equal(await handoff.evaluate(link=>link===document.activeElement),true);
    await page.keyboard.press('Enter');

    await page.waitForFunction(()=>{
      const frame=document.querySelector('iframe[data-frame-key="e10"]');
      return frame&&!frame.hidden&&frame.dataset.loaded==='true'&&
        frame.contentDocument?.querySelector('h1')?.textContent.includes('E10');
    });
    const e10Frame=page.locator('iframe[data-frame-key="e10"]');
    const e10doc=page.frames().find(frame=>frame.url().includes('/e10-scene/'));
    assert.ok(e10doc,'the keyboard handoff opens E10 in the Alpha scene frame');
    assert.equal(await page.locator('#scene-position').innerText(),'Scene 11 of 12');
    assert.match(await e10doc.locator('#hill-context').innerText(),/Milo inspected 5 fictional clues/);
    assert.match(await e10doc.locator('#hill-context').innerText(),/CLOSED/);
    assert.equal(await e10doc.locator('#e11-paper').isVisible(),false,
      'E09 evidence does not unlock E11');

    const firstAction=e10doc.locator('#hill-first');
    assert.equal(await firstAction.evaluate(button=>button===document.activeElement),true,
      'the keyboard E09→E10 handoff focuses E10’s first real action');
    assert.equal(await firstAction.evaluate(button=>button.matches(':focus-visible')),true,
      'the first E10 action displays keyboard focus');
    const childBounds=await firstAction.evaluate(button=>{
      const r=button.getBoundingClientRect();
      return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,
        viewportWidth:innerWidth,viewportHeight:innerHeight,scrollY,
        visible:r.width>0&&r.height>0&&r.left>=0&&r.top>=0&&
          r.right<=innerWidth&&r.bottom<=innerHeight};
    });
    assert.equal(childBounds.visible,true,
      'native keyboard focus brings the E10 action into its child viewport: '+JSON.stringify(childBounds));
    const parentBounds=await e10Frame.evaluate(frame=>{
      const r=frame.getBoundingClientRect();
      return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,
        viewportWidth:innerWidth,viewportHeight:innerHeight,scrollY,
        visible:r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&
          r.left<innerWidth&&r.top<innerHeight};
    });
    assert.equal(parentBounds.visible,true,
      'the focused E10 frame remains on-screen in the Alpha parent: '+JSON.stringify(parentBounds));
    const screenBounds={
      left:parentBounds.left+childBounds.left,
      top:parentBounds.top+childBounds.top,
      right:parentBounds.left+childBounds.right,
      bottom:parentBounds.top+childBounds.bottom,
      viewportWidth:parentBounds.viewportWidth,viewportHeight:parentBounds.viewportHeight
    };
    screenBounds.visible=screenBounds.left>=0&&screenBounds.top>=0&&
      screenBounds.right<=screenBounds.viewportWidth&&screenBounds.bottom<=screenBounds.viewportHeight;
    assert.equal(screenBounds.visible,true,
      'the focused E10 action is visible in the 568×320 parent viewport: '+JSON.stringify(screenBounds));

    await page.keyboard.press('Enter');
    assert.equal(await firstAction.getAttribute('aria-pressed'),'true',
      'Enter performs the first available E10 action');
    assert.match(await e10doc.locator('#hill-world-result').innerText(),/FIRST: Blank PAPER sketch/);
    assert.equal(await e10doc.locator('#e11-paper').isVisible(),false);
    assert.deepEqual(await e09doc.evaluate(()=>window.__keyboardHandoff),
      [{trusted:true,detail:0}],'the E09 link receives a trusted keyboard activation');
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).sort()),storageBefore,
      'this keyboard handoff adds no Alpha storage keys');
    assert.deepEqual(errors,[]);
    console.log('Alpha E09→E10 keyboard PASS:',JSON.stringify({
      viewport,keyboardHandoff:await e09doc.evaluate(()=>window.__keyboardHandoff),
      focusedAction:'hill-first',childBounds,parentBounds,screenBounds,localStorageKeys:storageBefore
    }));
  }finally{await context.close();}
}finally{await browser.close();}
