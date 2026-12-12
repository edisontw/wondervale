// Returning from E06 and restarting E05 must preserve its replay-checked E04 arrival.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {playAlphaE01ToE04} from './helpers/season1-alpha-e01-e04.mjs';
import {ALPHA_E05_E06_KEY} from '../season-alpha/alpha-chronicle.mjs';
import {decodeStationGardenTransfer} from '../authoring-labs/e05-e06-scene-transfer.mjs';

const base=process.env.WONDERVALE_ALPHA_TEST_URL||'http://127.0.0.1:4174';
const browser=await chromium.launch({headless:true});
try{
  const context=await browser.newContext({viewport:{width:568,height:320},reducedMotion:'reduce'});
  try{
    const page=await context.newPage();
    const {frame,ready:open,errors}=await playAlphaE01ToE04(page,base);
    const e05=frame('e05');
    const act=async(scene,type,extra={})=>{
      let selector=`[data-scene="${scene}"][data-type="${type}"]`;
      for(const [key,value] of Object.entries(extra))selector+=`[data-${key}="${value}"]`;
      if(scene==='station'&&type==='inspect')selector=`[data-board-inspect="${extra.value}"]`;
      if(scene==='station'&&type==='try-copy')selector=`#board-turn[data-orientation="${extra.value}"]`;
      if(scene==='station'&&type==='place-table')selector=`[data-layout-position="${extra.value}"]`;
      const button=e05.locator(selector);
      assert.equal(await button.isDisabled(),false,`${scene}.${type} ${JSON.stringify(extra)}`);
      await button.click();
    };
    const completeStation=async()=>{
      for(const [scene,type,extra] of [
        ['station','start'],['station','walk',{value:'board'}],['station','inspect',{value:'peg-pair'}],
        ['station','inspect',{value:'worn-edge'}],['station','guess',{value:'unsure'}],
        ['station','try-copy',{value:'side-b'}],['station','check'],['station','try-copy',{value:'side-a'}],
        ['station','check'],['station','qualify'],['nav','to-records'],['sources','start'],
        ['sources','walk',{value:'desk-a'}],['sources','inspect',{card:'a'}],['sources','source-check',{card:'a'}],
        ['sources','walk',{value:'desk-b'}],['sources','inspect',{card:'b'}],['sources','source-check',{card:'b'}],
        ['sources','walk',{value:'compare'}],['sources','place',{card:'a',slot:'earlier'}],['sources','test',{card:'a'}],
        ['sources','place',{card:'a',slot:'unknown'}],['sources','test',{card:'a'}],['sources','place',{card:'b',slot:'unknown'}],
        ['sources','test',{card:'b'}],['sources','compare'],['sources','finish'],['nav','to-layout'],
        ['station','walk',{value:'table'}],['station','place-table',{value:'across-walkway'}],
        ['station','place-table',{value:'near-wall'}],['station','confirm'],['station','reflect'],['nav','to-review'],
        ['garden','inspect',{value:'older'}],['garden','inspect',{value:'present'}],['garden','overlay'],['garden','ask-why']
      ])await act(scene,type,extra||{});
    };

    await open(5,'e05');
    assert.equal(await e05.locator('#e04-alpha-arrival').isVisible(),true);
    const storageNotice=await e05.locator('small').filter({hasText:'Keyboard and tap controls are equivalent'}).innerText();
    assert.match(storageNotice,/replay-checked handoff in this browser/i);
    assert.match(storageNotice,/not production progress or an official Chronicle/i);
    assert.doesNotMatch(storageNotice,/No data is stored/i,
      'the Alpha handoff is disclosed without claiming a production save');
    await completeStation();
    await e05.locator('#e06-paper').click();
    await open(6,'e06');
    const readStationRecord=async()=>{
      const text=await page.evaluate(key=>localStorage.getItem(key),ALPHA_E05_E06_KEY);
      assert.ok(text,'E05→E06 replay is recorded for the Alpha Chronicle');
      const saved=JSON.parse(text);
      const transfer=decodeStationGardenTransfer(saved.hash);
      assert.ok(transfer,'recorded Station handoff decodes');
      return transfer;
    };
    const first=await readStationRecord();

    const e06=frame('e06');
    await e06.locator('#e05-return').click();
    await open(5,'e05');
    await e05.locator('[data-scene="nav"][data-type="restart"]').click();
    assert.equal(await e05.locator('#e04-alpha-arrival').isVisible(),true,
      'restarted foyer still shows the verified E04 context');
    const e05Frame=page.locator('iframe[data-frame-key="e05"]');
    const loads=Number(await e05Frame.getAttribute('data-load-count'));
    await Promise.all([
      page.waitForFunction(previous=>Number(document.querySelector('iframe[data-frame-key="e05"]')?.dataset.loadCount||0)>previous,loads),
      e05Frame.evaluate(el=>el.contentWindow.location.reload())
    ]);
    assert.equal(await e05.locator('#e04-alpha-arrival').isVisible(),true,
      'Reload keeps the verified E04 handoff visible at the fresh E05 opening');
    const restartedUrl=await e05Frame.evaluate(el=>el.contentWindow.location.href);
    assert.match(restartedUrl,/#alpha-e04-e05=/,
      'E05 Restart retains only the replay-checked upstream Alpha handoff');
    await completeStation();
    await e05.locator('#e06-paper').click();
    await open(6,'e06');
    const replayed=await readStationRecord();
    assert.deepEqual(replayed.e05.history,first.e05.history,
      'the fresh post-reload Station replay can be earned again under the same validated E04 arrival');
    assert.deepEqual(errors,[]);
    console.log('E05 Alpha Restart/Reload handoff Chromium PASS: return from E06, preserve E04 replay, re-earn E05→E06');
  }finally{await context.close();}
}finally{await browser.close();}
