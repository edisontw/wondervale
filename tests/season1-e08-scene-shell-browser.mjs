import assert from 'node:assert/strict';import {chromium} from 'playwright';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:4173',browser=await chromium.launch({headless:true});
try{
 for(const viewport of [{width:1366,height:900},{width:568,height:320},{width:667,height:375},{width:390,height:844}]){
  const context=await browser.newContext({viewport});
  try{
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   assert.equal((await page.goto(base+'/e08-scene/'))?.status(),200);
   await page.evaluate(()=>localStorage.setItem('e08-sentinel','keep'));
   const b=key=>page.locator('[data-key="'+key+'"]');
   const hit=async key=>{assert.equal(await b(key).isDisabled(),false,key);await b(key).click();};
   const target=anchor=>page.locator('button[data-anchor="'+anchor+'"]');
   const move=async(anchor,keyboard=false)=>{
    const el=target(anchor);assert.equal(await el.isDisabled(),false,anchor);
    const box=await el.boundingBox();assert.ok(box.width>=44&&box.height>=44,JSON.stringify(box));
    if(keyboard){await el.focus();await page.keyboard.press('Enter');}else await el.click();
    assert.equal(await el.getAttribute('aria-current'),'location');
    assert.equal(await el.isDisabled(),true);
   };
   assert.match(await page.locator('.notice').innerText(),/AUTHORING ONLY/);
   assert.match(await page.locator('.notice').innerText(),/CLOSED/);
   assert.deepEqual(await page.locator('#walk-controls [data-key]').evaluateAll(els=>els.map(el=>el.dataset.key)),
    ['start','walk-base','walk-landing','walk-side'],'the default walking control order is unchanged');
   assert.equal(await b('undo').isDisabled(),true);
   assert.equal(await b('observe').isDisabled(),true);
   assert.equal(await page.locator('#live-viewfinder').getAttribute('data-lit'),'false');
   assert.equal(await page.locator('#live-viewfinder [data-live-mark]').count(),0);
   for(const k of ['start','inspect-brackets','inspect-boundary','inspect-a','lamp-a'])await hit(k);
   assert.match(await page.locator('#lamp-state').innerText(),/Not enough light/);
   assert.equal(await page.locator('#live-viewfinder [data-live-mark]').count(),0);
   assert.equal(await b('observe').isDisabled(),true);
   const compactOneLamp=viewport.width<=700&&viewport.height<=568;
   assert.equal(await page.locator('#one-lamp-recovery').isVisible(),compactOneLamp,
    'the compact one-lamp recovery keeps the reason and existing next action together');
   if(compactOneLamp){
    assert.match(await page.locator('#live-view-note').innerText(),/Turn on both lower MODEL lamps/);
    assert.equal(await b('walk-landing').evaluate(el=>el.parentElement.id),'one-lamp-recovery');
    const bounds=await page.locator('#one-lamp-recovery').evaluate(root=>
     Object.fromEntries(['#lamp-state','#live-view-note','[data-key="walk-landing"]'].map(selector=>{
      const r=root.querySelector(selector).getBoundingClientRect();return[selector,{top:r.top,bottom:r.bottom,viewport:innerHeight}];
     })));
    assert.ok(Object.values(bounds).every(box=>box.top>=0&&box.bottom<=box.viewport),JSON.stringify(bounds));
   }
   assert.equal(await target('base').getAttribute('aria-current'),'location');
   assert.equal(await target('side').isDisabled(),true);
   await move('lower-landing');
   assert.equal(await page.locator('#one-lamp-recovery').isVisible(),false,'recovery closes after the next walk action');
   assert.equal(await b('walk-landing').evaluate(el=>el.parentElement.id),'walk-controls');
   assert.deepEqual(await page.locator('#walk-controls [data-key]').evaluateAll(els=>els.map(el=>el.dataset.key)),
    ['start','walk-base','walk-landing','walk-side'],'the original control order is restored');
   await hit('inspect-b');await hit('lamp-b');await move('base',true);await hit('observe');
   assert.match(await page.locator('#first').innerText(),/base/);
   assert.equal(await page.locator('#live-viewfinder').getAttribute('data-lit'),'true');
   assert.equal(await page.locator('#live-viewfinder [data-live-mark]').count(),3);
   const xs=()=>page.locator('#live-viewfinder [data-live-mark]').evaluateAll(els=>els.map(e=>Number(e.getAttribute('cx'))));
   const aligned=await xs();assert.ok(aligned.every(x=>x===aligned[0]));
   assert.match(await page.locator('#parent').innerText(),/another safe place/);
   assert.equal(await b('compare').isDisabled(),true);
   assert.equal(await target('side').isDisabled(),true);
   await move('lower-landing');await move('side',true);
   const separated=await xs();assert.ok(Math.max(...separated)-Math.min(...separated)>100);
   assert.match(await page.locator('#live-view-note').innerText(),/marks themselves stay fixed/);
   assert.equal(await target('base').isDisabled(),true);
   await move('lower-landing');await move('base');
   assert.deepEqual(await xs(),aligned);
   for(const k of ['walk-landing','walk-side','observe'])await hit(k);
   assert.match(await page.locator('#second').innerText(),/side/);
   assert.equal(await page.locator('#map [data-marker="true"]').count(),3);
   await hit('compare');
   assert.match(await page.locator('#comparison').innerText(),/Same fixed marks/);
   assert.equal(await b('finish').isDisabled(),true);
   await hit('inspect-plate');await hit('finish');
   await hit('undo');
   assert.match(await page.locator('#stage').innerText(),/source-check/);
   assert.equal(await b('finish').isDisabled(),false);
   await hit('finish');
   assert.match(await page.locator('#note').innerText(),/UNKNOWN/);
   assert.match(await page.locator('#hook').innerText(),/NOT UNLOCKED/);
   assert.match(await page.locator('#steps-world-note').innerText(),/real lights NOT restored/);
   assert.equal(await page.locator('#trace-panel').isVisible(),true);
   assert.match(await page.locator('#steps-world-note').innerText(),/BEFORE.*NOW/);
   await hit('trace-first');assert.equal(await page.locator('#trace-map .ray').count(),3);
   assert.match(await page.locator('#trace-detail').innerText(),/FROM HERE/);
   await hit('trace-second');assert.equal(await page.locator('#trace-map .ray').count(),3);
   assert.match(await page.locator('#trace-detail').innerText(),/FROM THERE/);
   await hit('trace-both');assert.equal(await page.locator('#trace-map .ray').count(),6);
   assert.equal(await page.locator('#trace-map [data-fixed-marker]').count(),3);
   assert.equal(await page.locator('#trace-map [data-viewpoint]').count(),2);
   assert.match(await page.locator('#trace-detail').innerText(),/never moved/);
   assert.equal(await page.locator('#shadow-panel').isVisible(),true);
   assert.equal(await page.locator('#shadow-map [data-shadow-mark]').count(),3);
   assert.match(await page.locator('#shadow-result').innerText(),/Keep one model lamp/);
   await page.locator('[data-shadow="record"]').click();
   assert.equal(await page.locator('[data-shadow="compare"]').isDisabled(),true);
   await page.locator('[data-shadow="far"]').click();
   await page.locator('[data-shadow="record"]').click();
   assert.match(await page.locator('#shadow-observations').innerText(),/2\/4/);
   await page.locator('[data-shadow="compare"]').click();
   assert.match(await page.locator('#shadow-result').innerText(),/PAPER COMPARED/);
   assert.match(await page.locator('#shadow-result').innerText(),/marks did not move/);
   await page.locator('[data-shadow="clear"]').click();
   assert.match(await page.locator('#shadow-observations').innerText(),/0\/4/);
   await hit('connector');assert.equal(await page.locator('#connector-revisit').isVisible(),true);
   assert.match(await page.locator('#connector-trace').innerText(),/two PAPER viewpoints/);
   await hit('steps');assert.match(await page.locator('#stage').innerText(),/finished/);
   assert.equal(await page.locator('#trace-map .ray').count(),6);
   assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),['e08-sentinel']);
   const sz=await page.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth}));
   assert.ok(sz.scroll<=sz.w+1,JSON.stringify({viewport,sz}));assert.deepEqual(errors,[]);
   await hit('restart');assert.match(await page.locator('#stage').innerText(),/opening/);
   assert.equal(await b('undo').isDisabled(),true);
   assert.equal(await page.locator('#shadow-panel').isVisible(),false);
   assert.match(await page.locator('#lamp-state').innerText(),/OFF/);
   assert.equal(await target('base').getAttribute('aria-current'),'location');
   assert.equal(await target('side').isDisabled(),true);
  }finally{await context.close();}
 }
 const ctx=await browser.newContext({viewport:{width:568,height:320}});
 try{
  const p=await ctx.newPage();await p.goto(base+'/e08-scene/');
  await p.locator('[data-key="start"]').focus();await p.keyboard.press('Enter');
  await p.locator('[data-key="inspect-brackets"]').focus();await p.keyboard.press('Space');
  assert.match(await p.locator('#inspected').innerText(),/brackets/);
  await p.locator('[data-key="walk-landing"]').focus();await p.keyboard.press('Enter');
  assert.match(await p.locator('#milo').innerText(),/lower landing/);
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.anchor),'side',
   'keyboard use of the named walk action continues at the next reachable safe anchor');
  await p.keyboard.press('Enter');
  assert.match(await p.locator('#milo').innerText(),/side/);
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.anchor),'lower-landing',
   'focus wraps to the remaining reachable safe anchor instead of the page body');
  await p.keyboard.press('Enter');
  assert.match(await p.locator('#milo').innerText(),/lower landing/);
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.anchor),'side');
  await p.locator('[data-key="restart"]').focus();await p.keyboard.press('Enter');
  for(const key of ['start','inspect-brackets','inspect-boundary','inspect-a']){
   await p.locator(`[data-key="${key}"]`).focus();await p.keyboard.press('Enter');
  }
  const lampA=p.locator('[data-key="lamp-a"]');await lampA.focus();await p.keyboard.press('Enter');
  assert.equal(await lampA.evaluate(el=>el===document.activeElement),true,
   'keyboard lamp activation keeps focus on the activated control');
  assert.equal(await p.locator('#one-lamp-recovery').isVisible(),true,
   'compact one-lamp feedback is available without moving keyboard focus');
 }finally{await ctx.close();}
 console.log('E08 isolated scene Chromium PASS: four viewports, keyboard, partial light, two views, callback, restart');
}finally{await browser.close();}
