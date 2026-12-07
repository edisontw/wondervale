import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.TEST_BASE_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:{width:568,height:320},reducedMotion:'reduce'});
try{
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 assert.equal((await page.goto(base+'/e07-scene/',{waitUntil:'load'}))?.status(),200);
 const focusedKey=()=>page.evaluate(()=>document.activeElement?.dataset?.key||
  (document.activeElement===document.body?'body':'other'));
 const tabTo=async(key)=>{
  for(let attempt=0;attempt<80;attempt++){
   if(await focusedKey()===key)return;
   await page.keyboard.press('Tab');
  }
  assert.fail('Tab could not reach '+key+'; current focus is '+await focusedKey());
 };
 const activate=async(key)=>{
  await tabTo(key);
  const button=page.locator('[data-key="'+key+'"]');
  assert.equal(await button.isVisible(),true,key+' is visible');
  assert.equal(await button.isEnabled(),true,key+' is enabled');
  assert.equal(await button.evaluate(el=>el.matches(':focus-visible')),true,key+' has visible keyboard focus');
  await page.keyboard.press('Enter');
 };
 for(const key of ['start','walk-shared','inspect-shared','walk-channel','inspect-channel',
  'walk-workbench','test-milo','test-resident','test-water'])await activate(key);
 const first=await page.locator('#first').innerText();
 assert.match(first,/Milo: PASS/);assert.match(first,/Traveler: BLOCKED/);assert.match(first,/Water: BLOCKED/);

 await activate('place-water');
 assert.match(await page.locator('#layout').innerText(),/path-clear-water-blocked/);
 await activate('test-resident');
 await activate('test-water');
 const blocked=await page.evaluate(()=>{
  const line=document.querySelector('#line'),rect=line.getBoundingClientRect();
  return {speaker:document.querySelector('#speaker').textContent,text:line.textContent,
   visible:rect.width>0&&rect.height>0&&rect.bottom>0&&rect.top<innerHeight,
   rect:{top:Math.round(rect.top),bottom:Math.round(rect.bottom)},scrollY,viewportHeight:innerHeight};
 });
 assert.equal(blocked.speaker,'Finn');
 assert.equal(blocked.text,'Water meets the connector. It needs a way.');
 assert.equal(blocked.visible,true,JSON.stringify(blocked));
 assert.match(await page.locator('#now').innerText(),/Traveler: PASS.*Water: BLOCKED/,
  'the first revision clears the traveler path but blocks water');
 assert.match(await page.locator('#now').innerText(),/Water: BLOCKED/);

 assert.equal(await page.locator('[data-key="place-upper"]').innerText(),'Move piece: upper detour');
 await activate('place-upper');
 assert.match(await page.locator('#layout').innerText(),/side-offset/);
 for(const key of ['test-milo','test-resident','test-water'])await activate(key);
 assert.match(await page.locator('#first').innerText(),/Traveler: BLOCKED.*Water: BLOCKED/,
  'the original FIRST evidence remains in context');
 assert.match(await page.locator('#now').innerText(),/Milo: PASS.*Traveler: PASS.*Water: PASS/,
  'the corrected placement passes all three uses');
 const safety=await page.evaluate(()=>({stage:document.querySelector('#stage').innerText,
  localStorage:Object.keys(localStorage),width:document.documentElement.scrollWidth,viewport:innerWidth}));
 assert.match(safety.stage,/production LOCKED/);assert.deepEqual(safety.localStorage,[]);
 assert.ok(safety.width<=safety.viewport+1,JSON.stringify(safety));
 assert.deepEqual(errors,[]);
 console.log('E07 keyboard wrong-first recovery PASS: '+JSON.stringify({blocked,
  first:await page.locator('#first').innerText(),now:await page.locator('#now').innerText()}));
}finally{await context.close();await browser.close();}
