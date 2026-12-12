import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import * as E06 from '../e06-scene/scene-model.mjs';
import * as E07 from '../e07-scene/scene-model.mjs';
import {encodeTransfer,decodeTransfer} from '../authoring-labs/e06-e07-scene-transfer.mjs';

const base=process.env.TEST_BASE_URL||'http://127.0.0.1:4179';
const g=(type,value)=>({scene:'garden',action:value===undefined?{type}:{type,value}});
const c=(type,value)=>value===undefined?{scene:'care',type}:{scene:'care',type,value};
function completedGarden(){
 let s=E06.fresh();
 for(const a of [g('start'),g('inspect','present-bed'),g('walk','slope'),g('inspect','slope'),
  g('walk','model-tray'),g('run'),g('weather','rain'),g('run'),g('channel','blocked'),
  g('run'),g('compare'),g('enter'),g('inspect','runoff-trace'),g('walk','public-path'),
  g('inspect','public-path'),g('walk','runoff-channel'),g('place','runoff-channel'),g('check'),
  g('walk','raised-pocket'),g('place','raised-pocket'),g('check'),g('think','keep-path'),
  g('finish'),c('choose','heavy'),c('test'),c('choose','gentle'),c('test'),c('compare')]){
  assert.equal(E06.can(s,a),true,JSON.stringify(a));s=E06.dispatch(s,a);
 }
 return s;
}

const e06=completedGarden();
const e07=E07.dispatch(E07.fresh(),{scene:'story',action:{type:'start'}});
const incoming=encodeTransfer(e06,e07);
assert.ok(incoming);
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:568,height:320}});
 try{
  const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  assert.equal((await page.goto(base+'/e07-scene/'+incoming))?.status(),200);
  await page.evaluate(()=>localStorage.setItem('e07-reload-sentinel','keep'));
  assert.match(await page.locator('#stage').innerText(),/explore/);
  await page.locator('[data-key="restart"]').click();
  assert.match(await page.locator('#stage').innerText(),/opening/);
  const resetHash=await page.evaluate(()=>location.hash);
  const reset=decodeTransfer(resetHash);
  assert.ok(reset,'Restart should replace the stale incoming URL packet');
  assert.equal(E07.view(reset.e07).story.stage,'opening');
  assert.equal(E06.view(reset.e06).lowerGrowthVisible,true);
  await page.reload();
  assert.match(await page.locator('#stage').innerText(),/opening/);
  assert.equal(await page.locator('#e06-world').isVisible(),true);
  assert.equal(await page.evaluate(()=>localStorage.getItem('e07-reload-sentinel')),'keep');
  assert.deepEqual(errors,[]);
 }finally{await context.close();}
 console.log('E07 Restart/Reload Chromium PASS: upstream garden retained, E07 reset survives reload, storage untouched');
}finally{await browser.close();}
