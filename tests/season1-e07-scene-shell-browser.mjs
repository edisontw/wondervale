import assert from 'node:assert/strict';import {chromium} from 'playwright';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:4173',browser=await chromium.launch({headless:true});
try{
 for(const viewport of [{width:1366,height:900},{width:568,height:320},{width:667,height:375},{width:390,height:844}]){
  const context=await browser.newContext({viewport});
  try{
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   assert.equal((await page.goto(base+'/e07-scene/'))?.status(),200);
   await page.evaluate(()=>localStorage.setItem('e07-sentinel','keep'));
   const b=key=>page.locator('[data-key="'+key+'"]');
   const hit=async key=>{assert.equal(await b(key).isDisabled(),false,key);await b(key).click();};
   assert.match(await page.locator('.notice').innerText(),/AUTHORING ONLY/);
   assert.equal(await page.locator('#board button[data-placement-target]').count(),0);
   assert.equal(await b('test-milo').isDisabled(),true);
   for(const k of ['start','walk-shared','inspect-shared','walk-channel','inspect-channel','walk-workbench','test-milo'])await hit(k);
   assert.match(await page.locator('#first').innerText(),/Milo: PASS/);
   assert.doesNotMatch(await page.locator('#connector-world-note').innerText(),/Finn:.*room for everyone/);
   await hit('test-resident');await hit('test-water');
   assert.match(await page.locator('#first').innerText(),/Traveler: BLOCKED/);
   assert.match(await page.locator('#first').innerText(),/Water: BLOCKED/);
   assert.ok(await page.locator('#board [data-conflict="true"]').count()>0);
   assert.equal(await page.locator('#board button[data-placement-target]').count(),4);
   assert.match(await page.locator('#board button[data-cell="3,2"]').getAttribute('aria-label'),/shared path/);
   assert.match(await page.locator('#board button[data-cell="4,4"]').getAttribute('aria-label'),/water route/);
   for(const cell of ['3,2','4,4','2,1','2,5']){
    const box=await page.locator('#board button[data-cell="'+cell+'"]').boundingBox();
    assert.ok(box.width>=44&&box.height>=44,JSON.stringify({viewport,cell,box}));
   }
   await page.locator('#board button[data-cell="3,2"]').click();
   assert.match(await page.locator('#layout').innerText(),/path-clear-water-blocked/);
   assert.equal(await page.locator('#board [data-conflict="true"]').count(),1);
   for(const k of ['test-milo','test-resident','test-water'])await hit(k);
   assert.match(await page.locator('#now').innerText(),/Water: BLOCKED/);
   assert.equal(await b('compare').isDisabled(),true);
   await page.locator('#board button[data-cell="4,4"]').click();
   assert.match(await page.locator('#layout').innerText(),/channel-clear-path-blocked/);
   assert.equal(await page.locator('#board [data-conflict="true"]').count(),1);
   assert.match(await page.locator('#now').innerText(),/NOT TESTED/);
   await page.locator('#board button[data-cell="2,5"]').click();
   assert.match(await page.locator('#layout').innerText(),/lower-offset/);
   const upper=page.locator('#board button[data-cell="2,1"]');
   await upper.click();
   assert.match(await page.locator('#layout').innerText(),/side-offset/);
   assert.match(await page.locator('#now').innerText(),/NOT TESTED/);
   await hit('place-lower');assert.match(await page.locator('#layout').innerText(),/lower-offset/);
   await hit('place-upper');assert.match(await page.locator('#layout').innerText(),/side-offset/);
   for(const k of ['test-water','test-milo','test-resident'])await hit(k);
   assert.equal(await page.locator('#board [data-conflict="true"]').count(),0);
   await hit('compare');await hit('finish');
   assert.match(await page.locator('#connector-world-note').innerText(),/Finn: My first shortcut worked for Milo/);
   assert.match(await page.locator('#line').innerText(),/who else/);
   assert.equal(await b('walk-base').isDisabled(),true);
   await hit('walk-start');await hit('walk-crossing');
   assert.equal(await b('walk-water').isDisabled(),true);
   await hit('walk-closed');
   assert.match(await page.locator('#route-feedback').innerText(),/CLOSED/);
   assert.equal(await b('other-start').isDisabled(),true);
   await hit('walk-check-crossing');
   await hit('other-start');
   assert.match(await page.locator('#other-traveler').innerText(),/approaches/);
   assert.equal(await page.locator('[data-other-point="approach"]').getAttribute('data-here'),'true');
   await hit('other-step');
   assert.match(await page.locator('#other-traveler').innerText(),/crosses/);
   await hit('other-step');
   assert.match(await page.locator('#other-traveler').innerText(),/Real access and clearance remain UNKNOWN/);
   assert.match(await page.locator('#connector-world-note').innerText(),/Finn: The traveler got through.*check the water/);
   assert.equal(await page.locator('[data-other-point="clear"]').getAttribute('data-here'),'true');
   await hit('other-reset');
   assert.equal(await b('walk-review').isDisabled(),true);
   assert.match(await page.locator('#other-traveler').innerText(),/waiting/);
   assert.equal(await b('other-step').isDisabled(),true);
   await hit('walk-water');
   assert.match(await page.locator('#route-feedback').innerText(),/Water needs a way/);
   assert.equal(await b('walk-base').isDisabled(),true);
   await hit('walk-check-water');await hit('walk-base');
   assert.match(await page.locator('#route-feedback').innerText(),/Steps BASE/);
   assert.equal(await b('walk-review').isDisabled(),false);
   await hit('walk-review');
   assert.match(await page.locator('#route-feedback').innerText(),/PAPER route walk reviewed/);
   assert.match(await page.locator('#route-position').innerText(),/Steps BASE/);
   assert.match(await page.locator('#connector-world-note').innerText(),/walked and checked/);
   assert.equal(await page.locator('#connector-world-note').isVisible(),true);
   assert.match(await page.locator('#connector-world-note').innerText(),/Finn:.*traveler AND the water.*room for everyone/);
   assert.match(await page.locator('#note').innerText(),/PAPER WALK/);
   assert.match(await page.locator('#note').innerText(),/UNKNOWN/);
   assert.match(await page.locator('#hook').innerText(),/OFF/);
   await hit('garden');assert.equal(await page.locator('#garden-revisit').isVisible(),true);
   assert.equal(await page.locator('#route-walk').isVisible(),false);
   await hit('connector');assert.match(await page.locator('#stage').innerText(),/finished/);
   assert.match(await page.locator('#route-feedback').innerText(),/reviewed/);
   assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),['e07-sentinel']);
   const sz=await page.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth}));
   assert.ok(sz.scroll<=sz.w+1,JSON.stringify({viewport,sz}));assert.deepEqual(errors,[]);
   await hit('restart');assert.match(await page.locator('#stage').innerText(),/opening/);
   assert.doesNotMatch(await page.locator('#connector-world-note').innerText(),/Finn:/);
  }finally{await context.close();}
 }
 const ctx=await browser.newContext({viewport:{width:568,height:320}});
 try{const p=await ctx.newPage();await p.goto(base+'/e07-scene/');
  await p.locator('[data-key="start"]').focus();await p.keyboard.press('Enter');
  await p.locator('[data-key="walk-shared"]').focus();await p.keyboard.press('Space');
  assert.match(await p.locator('#milo').innerText(),/shared path/);
  await p.locator('[data-key="inspect-shared"]').focus();await p.keyboard.press('Enter');
  await p.locator('[data-key="walk-channel"]').focus();await p.keyboard.press('Enter');
  await p.locator('[data-key="inspect-channel"]').focus();await p.keyboard.press('Enter');
  for(const k of ['walk-workbench','test-milo','test-resident','test-water']){
   await p.locator('[data-key="'+k+'"]').focus();await p.keyboard.press('Enter');
  }
  const pathTarget=p.locator('#board button[data-cell="3,2"]');
  assert.equal(await pathTarget.isEnabled(),true);
  await pathTarget.focus();await p.keyboard.press('Enter');
  assert.match(await p.locator('#layout').innerText(),/path-clear-water-blocked/);
  assert.equal(await p.evaluate(()=>document.activeElement.closest('#board')!==null),true,
   'keyboard focus remains in the board after an accepted snap re-renders its targets');
  assert.notEqual(await p.evaluate(()=>document.activeElement.dataset.cell),'3,2',
   'focus advances to an available snap after its previous placement is applied');
  await p.keyboard.press('Enter');
  assert.match(await p.locator('#layout').innerText(),/channel-clear-path-blocked/,
   'the next placement can be chosen without rebuilding keyboard focus');
  assert.equal(await p.evaluate(()=>document.activeElement.closest('#board')!==null),true);
 }finally{await ctx.close();}
 console.log('E07 isolated scene Chromium PASS: four viewports, keyboard, wrong-first, revisit, restart');
}finally{await browser.close();}
