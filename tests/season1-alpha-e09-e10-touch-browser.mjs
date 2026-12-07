// Alpha E09 final touch action, visible E10 handoff and first E10 touch action.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import * as E09 from '../e09-scene/scene-model.mjs';
import {sevenSceneUpstream} from './fixtures/season1-e04-e09-paper.mjs';
import {encodeHillTransfer} from '../authoring-labs/e08-e09-scene-transfer.mjs';

const base=process.env.WONDERVALE_ALPHA_TEST_URL||'http://127.0.0.1:4174';
const viewport={width:390,height:844};
const upstream=sevenSceneUpstream();
const e09BeforeFinish=E09.replay(upstream.e09.history.slice(0,-1));
assert.ok(e09BeforeFinish,'the fixture ends immediately before the final E09 action');
assert.equal(upstream.e09.history.at(-1)?.action?.type,'finish-preview');
const fragment=encodeHillTransfer(upstream.e08,e09BeforeFinish,upstream.e07,upstream.e06);
assert.ok(fragment,'the upstream PAPER checkpoint passes strict replay');
const insideViewport=box=>box&&box.x>=0&&box.y>=0&&
  box.x+box.width<=viewport.width&&box.y+box.height<=viewport.height;

const browser=await chromium.launch({headless:true});
try{
  const context=await browser.newContext({
    viewport,isMobile:true,hasTouch:true,deviceScaleFactor:1,reducedMotion:'reduce'
  });
  try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    assert.equal((await page.goto(base+'/season-alpha/'))?.status(),200);
    await page.waitForSelector('iframe[data-frame-key="e01"][data-loaded="true"]');
    const storageBefore=await page.evaluate(()=>Object.keys(localStorage).sort());

    await page.locator('#scene-steps [data-slot="10"]').tap();
    const e09Frame=page.locator('iframe[data-frame-key="e09"]');
    await page.waitForFunction(()=>{
      const frame=document.querySelector('iframe[data-frame-key="e09"]');
      return frame&&!frame.hidden&&frame.dataset.loaded==='true';
    });
    const priorLoads=Number(await e09Frame.getAttribute('data-load-count'));
    await page.evaluate(({url})=>{
      document.querySelector('iframe[data-frame-key="e09"]').src=url;
    },{url:base+'/e09-scene/?alpha-fixture=pre-finish'+fragment});
    await page.waitForFunction(count=>Number(
      document.querySelector('iframe[data-frame-key="e09"]')?.dataset.loadCount)>count,priorLoads);
    const e09=page.frameLocator('iframe[data-frame-key="e09"]');
    const e09Doc=page.frames().find(frame=>frame.url().includes('/e09-scene/'));
    assert.ok(e09Doc,'the E09 Alpha iframe loaded the prepared PAPER checkpoint');
    assert.equal(await e09.locator('#e10-paper').isVisible(),false,
      'the E10 link remains hidden until E09 is finished');

    await e09Doc.evaluate(()=>{
      window.__alphaTouchLog=[];
      for(const type of ['touchstart','touchend','pointerdown','pointerup','click'])
        document.addEventListener(type,event=>{
          const target=event.target?.closest?.('#finish-controls button,#e10-paper');
          if(target)window.__alphaTouchLog.push({
            type,trusted:event.isTrusted,pointerType:event.pointerType||null,detail:event.detail,
            target:target.id||target.textContent.trim().replace(/\s+/g,' ').slice(0,80)
          });
        },true);
    });
    const finish=e09.getByRole('button',{name:'Finish model survey',exact:true});
    assert.equal(await finish.isVisible(),true);
    assert.equal(await finish.isEnabled(),true);
    await finish.scrollIntoViewIfNeeded();
    assert.ok(insideViewport(await finish.boundingBox()),
      'the final E09 action is visible at 390×844');
    await finish.tap();
    assert.match(await e09.locator('#hook').innerText(),/E10 remains NOT UNLOCKED/);

    const e10Link=e09.locator('#e10-paper');
    assert.equal(await e10Link.isVisible(),true,
      'the earned E10 handoff link appears after the final E09 action');
    const linkBounds=await e10Link.boundingBox();
    assert.ok(insideViewport(linkBounds),
      'the E10 handoff link is already on-screen after the final E09 action: '+JSON.stringify(linkBounds));
    await e10Link.tap();
    await page.waitForFunction(()=>{
      const frame=document.querySelector('iframe[data-frame-key="e10"]');
      return frame&&!frame.hidden&&frame.dataset.loaded==='true';
    });
    assert.equal(await page.locator('#scene-position').innerText(),'Scene 11 of 12');
    assert.equal(await e09Frame.evaluate(frame=>frame.hidden),true);

    const e10Frame=page.locator('iframe[data-frame-key="e10"]');
    const e10=page.frameLocator('iframe[data-frame-key="e10"]');
    const e10Doc=page.frames().find(frame=>frame.url().includes('/e10-scene/'));
    assert.ok(e10Doc,'the Alpha handoff opened E10 in its scene frame');
    assert.match(await e10.locator('#hill-context').innerText(),/Milo inspected 5 fictional clues/);
    assert.match(await e10.locator('#hill-context').innerText(),/CLOSED/);
    assert.equal(await e10.locator('#e09-return').isVisible(),true);
    assert.equal(await e10.locator('#e11-paper').isVisible(),false,
      'the E09 handoff does not prematurely unlock E11');

    await e10Doc.evaluate(()=>{
      window.__firstE10Touch=[];
      document.addEventListener('pointerdown',event=>{
        if(event.target?.closest?.('#hill-first'))
          window.__firstE10Touch.push({type:'pointerdown',trusted:event.isTrusted,pointerType:event.pointerType});
      },true);
      document.addEventListener('click',event=>{
        if(event.target?.closest?.('#hill-first'))
          window.__firstE10Touch.push({type:'click',trusted:event.isTrusted,detail:event.detail});
      },true);
    });
    assert.equal(await e10.locator('#hill-world-panel').isVisible(),true,
      'the replayed E09 FIRST/NOW model is the first E10 panel');
    const firstControl=e10.locator('#hill-first');
    assert.equal(await firstControl.isVisible(),true,'the first visible E10 control is available');
    assert.equal(await firstControl.isEnabled(),true,'the first E10 control is enabled');
    await firstControl.scrollIntoViewIfNeeded();
    const firstBounds=await firstControl.boundingBox();
    assert.ok(insideViewport(firstBounds),
      'the first visible E10 control is on-screen: '+JSON.stringify(firstBounds));
    assert.equal(await firstControl.getAttribute('aria-pressed'),'false');
    await firstControl.tap();
    assert.equal(await firstControl.getAttribute('aria-pressed'),'true',
      'touching the first visible E10 control switches to FIRST');

    const e09Events=await e09Doc.evaluate(()=>window.__alphaTouchLog);
    assert.ok(e09Events.some(event=>event.type==='pointerdown'&&event.trusted&&
      event.pointerType==='touch'&&event.target==='Finish model survey'),
    'Finish model survey received trusted touch input');
    assert.ok(e09Events.some(event=>event.type==='click'&&event.trusted&&
      event.target==='e10-paper'),'the E10 handoff link received a trusted touch click');
    const firstE10Events=await e10Doc.evaluate(()=>window.__firstE10Touch);
    assert.ok(firstE10Events.some(event=>event.type==='pointerdown'&&event.trusted&&
      event.pointerType==='touch'),'the first E10 control received trusted touch input');
    assert.ok(firstE10Events.some(event=>event.type==='click'&&event.trusted),
      'the first E10 control produced a trusted click');
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).sort()),storageBefore,
      'this Alpha touch seam writes no browser storage');
    assert.deepEqual(errors,[]);
    console.log('Alpha E09→E10 portrait touch PASS:',JSON.stringify({
      viewport,linkBounds,firstControlBounds:firstBounds,
      replayedEvidence:true,firstControlPressed:await firstControl.getAttribute('aria-pressed'),
      localStorageKeys:await page.evaluate(()=>Object.keys(localStorage).sort())
    }));
  }finally{await context.close();}
}finally{await browser.close();}
