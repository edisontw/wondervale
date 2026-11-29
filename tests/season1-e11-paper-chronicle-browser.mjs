import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import * as E11 from '../engine/s01e11-authoring-prototype.mjs';
import {decodeLoopTransfer,encodeLoopTransfer} from '../authoring-labs/e10-e11-scene-transfer.mjs';
import {paperLoopFixture} from './fixtures/season1-e03-e11-paper.mjs';

const base=process.env.TEST_BASE_URL||'http://127.0.0.1:4173';
const decoded=decodeLoopTransfer(paperLoopFixture());
assert.ok(decoded,'full E04-E10 PAPER fixture replays before browser launch');
let e11=E11.fresh();
for(const action of [
 {type:'place',tokenId:'access',cells:['1,1','1,2']},
 {type:'place',tokenId:'quiet',cells:['0,1']},
 {type:'place',tokenId:'activity',cells:['0,2']},
 {type:'test-user',userId:'quiet_reader'},
 {type:'test-user',userId:'activity_group'},
 {type:'snapshot-trial'},
 {type:'place',tokenId:'activity',cells:['2,1']},
 {type:'test-user',userId:'quiet_reader'},
 {type:'test-user',userId:'activity_group'},
 {type:'snapshot-trial'},
 {type:'compare-trials',first:'trial-1',second:'trial-2'}
])e11=E11.dispatch(e11,action);
const fragment=encodeLoopTransfer(decoded.e10,e11,decoded.upstream);
assert.ok(fragment,'FIRST/NOW entry is encoded only after strict replay');

const browser=await chromium.launch({headless:true});
try{
 for(const viewport of [
  {width:1366,height:900},
  {width:568,height:320},
  {width:390,height:844}
 ]){
  const context=await browser.newContext({viewport,reducedMotion:'reduce'});
  try{
   const page=await context.newPage(),errors=[];
   page.on('pageerror',error=>errors.push(error.message));
   await page.goto(base+'/e11-scene/'+fragment);
   await page.waitForFunction(()=>document.querySelectorAll('#paper-chronicle li').length===9);
   const finalEntry=await page.locator('#paper-chronicle li').last().innerText();
   assert.match(finalEntry,/FIRST trial-1: quiet reader RETRY, activity group PASS/);
   assert.match(finalEntry,/NOW trial-2: quiet reader PASS, activity group PASS/);
   assert.match(finalEntry,/comparison recorded/);
   assert.match(await page.locator('#comparison').innerText(),/FIRST trial-1 → NOW trial-2/);
   assert.match(await page.locator('#e10-linked-context').innerText(),/observed 2 fictional traces/);
   assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
   const widths=await page.evaluate(()=>({screen:innerWidth,scroll:document.documentElement.scrollWidth}));
   assert.ok(widths.scroll<=widths.screen+1,JSON.stringify({viewport,widths}));
   assert.deepEqual(errors,[]);
  }finally{await context.close();}
 }
 console.log('E11 Alpha PAPER Chronicle Chromium PASS: 3 viewports, full replayed E04–E11 chain, FIRST/NOW outcomes, no storage or unlocks');
}finally{await browser.close();}
