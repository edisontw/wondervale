// Isolated E10 PAPER story browser journey, not production release or approved source.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch({headless:true});
try{
 for(const size of [{width:1366,height:900},{width:568,height:320},{width:667,height:375},{width:390,height:844}]){
  const ctx=await browser.newContext({viewport:size,reducedMotion:'reduce'});
  try{
   const page=await ctx.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const response=await page.goto(base+'/e10-scene/');
   assert.equal(response?.status(),200);
   const b=(type,value)=>page.locator('[data-action="'+type+'"]'+(value?'[data-value="'+value+'"]':''));
   const hit=(type,value)=>b(type,value).click();
   const place=value=>page.locator('button[data-anchor="'+value+'"]');
   const walkTo=async(value,key)=>{
    const target=place(value);assert.equal(await target.isDisabled(),false,value);
    const box=await target.boundingBox();assert.ok(box.width>=44&&box.height>=44,JSON.stringify(box));
    if(key){await target.focus();await page.keyboard.press(key);}else await target.click();
    assert.equal(await target.getAttribute('aria-current'),'location');
    assert.equal(await target.isDisabled(),true);
   };
   assert.match(await page.locator('.notice').innerText(),/FICTIONAL COURTYARD/);
   await page.evaluate(()=>localStorage.setItem('e10-paper-sentinel','keep'));
   assert.equal(await b('walk','stone_edge').isDisabled(),true);
   assert.equal(await b('finish-paper').isDisabled(),true);
   assert.equal(await page.locator('#paper-comparison').isVisible(),false);
   await hit('start');
   assert.equal(await b('walk','meeting_edge').isDisabled(),true);
   assert.equal(await place('entry').getAttribute('aria-current'),'location');
   assert.equal(await place('stone_edge').isDisabled(),false);
   assert.equal(await place('notice_wall').isDisabled(),false);
   assert.equal(await place('quiet_corner').isDisabled(),true);
   await walkTo('notice_wall');await walkTo('entry');
   await hit('compare-symbol');
   await walkTo('stone_edge');await hit('inspect','surface');
   assert.equal(await page.locator('#story-reaction').getAttribute('data-beat'),'first-trace');
   assert.equal(await page.locator('#story-reaction-speaker').innerText(),'Nia');
   assert.match(await page.locator('#story-reaction-line').innerText(),/I see a trace/);
   await hit('suggest','surface:passing');
   await hit('revise','surface:passing:resting');
   assert.match(await page.locator('#maybe').innerText(),/resting \(MAYBE\)/);
   await walkTo('quiet_corner');await hit('hear','quiet');
   await hit('place','quiet:shared');
   assert.equal(await page.locator('#live-needs-board [data-slot="shared"][data-occupied="true"]').count(),1);
   await walkTo('meeting_edge');await hit('hear','activity');
   assert.equal(await page.locator('#story-reaction').getAttribute('data-beat'),'two-voices');
   assert.equal(await page.locator('#story-reaction-speaker').innerText(),'Finn');
   assert.match(await page.locator('#story-reaction-line').innerText(),/We need room for both/);
   await hit('place','activity:shared');
   assert.equal(await page.locator('#live-needs-board [data-conflict="true"]').count(),1);
   assert.match(await page.locator('#parent-needs').innerText(),/Whose need/);
   assert.equal(await b('review-tradeoff').isDisabled(),true);
   await hit('test-one-slot');
   assert.equal(await page.locator('#story-reaction').getAttribute('data-beat'),'one-slot-trial');
   assert.match(await page.locator('#story-reaction-line').innerText(),/I planned for one/);
   assert.match(await page.locator('#feedback').innerText(),/one shared spot/i);
   await hit('place','quiet:left');await hit('place','activity:right');
   assert.equal(await page.locator('#live-needs-board [data-conflict="true"]').count(),0);
   assert.equal(await page.locator('#live-needs-board [data-occupied="true"]').count(),2);
   assert.match(await page.locator('#needs').innerText(),/left/);
   await hit('walk','notice_wall');await hit('inspect','holes');
   assert.match(await page.locator('#parent-evidence').innerText(),/more than one use/);
   await hit('suggest','holes:display');
   assert.equal(await page.locator('#use-staging').isVisible(),true);
   await page.locator('[data-use-prop="seat"][data-use-anchor="stone_edge"]').click();
   await page.locator('[data-use-prop="notice"][data-use-anchor="stone_edge"]').click();
   await page.locator('#use-stage-compare').click();
   assert.equal(await page.locator('#use-staging').getAttribute('data-conflict'),'true');
   assert.equal(await page.locator('#use-stage-reaction').getAttribute('data-beat'),'overlap');
   assert.match(await page.locator('#use-stage-reaction').innerText(),/Finn:.*on top of each other/);
   assert.equal(await page.locator('#use-stage-board [data-overlap="true"]').count(),1);
   await page.locator('[data-use-prop="notice"][data-use-anchor="notice_wall"]').click();
   assert.equal(await page.locator('#use-staging').getAttribute('data-revised'),'false');
   assert.equal(await page.locator('#use-stage-reaction').getAttribute('data-beat'),'trying-again');
   await page.locator('#use-stage-compare').click();
   assert.equal(await page.locator('#use-staging').getAttribute('data-revised'),'true');
   assert.equal(await page.locator('#use-stage-reaction').getAttribute('data-beat'),'revised');
   assert.match(await page.locator('#use-stage-reaction').innerText(),/not proven history/);
   assert.match(await page.locator('#use-stage-chronicle').innerText(),/SEEN traces unchanged.*UNKNOWN/);
   await page.locator('#use-stage-reset').click();
   assert.equal(await page.locator('#use-staging').getAttribute('data-revised'),'false');
   assert.equal(await page.locator('#use-stage-reaction').getAttribute('data-beat'),'waiting');
   assert.equal(await page.locator('#use-stage-board [data-overlap="true"]').count(),0);
   await hit('check-source');
   assert.match(await page.locator('#line').innerText(),/UNKNOWN/);
   await hit('review-tradeoff');await hit('review');await hit('finish-paper');
   assert.equal(await page.locator('#story-reaction').getAttribute('data-beat'),'unfinished-answer');
   assert.match(await page.locator('#story-reaction-evidence').innerText(),/No approved history/);
   assert.match(await page.locator('#stage').innerText(),/finished/);
   assert.equal(await page.locator('#paper-comparison').isVisible(),true);
   assert.match(await page.locator('#comparison-summary').innerText(),/NOW: Milo moved/);
   assert.equal(await page.locator('#comparison-board [data-occupied="true"]').count(),2);
   assert.equal(await page.locator('#comparison-evidence [data-trace]').count(),2);
   await page.locator('#compare-first').click();
   assert.equal(await page.locator('#compare-first').getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('#comparison-board [data-conflict="true"]').count(),1);
   assert.match(await page.locator('#comparison-summary').innerText(),/FIRST: Milo tested/);
   await page.locator('#compare-now').click();
   assert.equal(await page.locator('#comparison-board [data-conflict="true"]').count(),0);
   const hook=await page.locator('#hook').innerText();
   assert.match(hook,/UNKNOWN/);assert.match(hook,/E11 NOT UNLOCKED/);
   assert.equal(/\bCommon\b/.test(hook),false);
   assert.equal(await b('walk','entry').isDisabled(),true);
   assert.equal(await page.locator('#e09-callback').isDisabled(),false);
   await page.locator('#e09-callback').click();
   assert.equal(await page.locator('#e09-notes').isVisible(),true);
   assert.equal(await page.locator('#e10-work').isVisible(),false);
   assert.equal(await page.locator('#paper-comparison').isVisible(),false);
   await page.locator('#e10-back').click();
   assert.equal(await page.locator('#e10-work').isVisible(),true);
   assert.equal(await page.locator('#paper-comparison').isVisible(),true);
   assert.match(await page.locator('#stage').innerText(),/finished/);
   assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),['e10-paper-sentinel']);
   const g=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,
    buttons:[...document.querySelectorAll('button:not(:disabled)')].filter(x=>x.getClientRects().length>0).map(x=>({w:x.getBoundingClientRect().width,h:x.getBoundingClientRect().height}))}));
   assert.ok(g.scroll<=g.width+1,JSON.stringify({size,g}));
   for(const x of g.buttons)assert.ok(x.w>=43.5&&x.h>=43.5,JSON.stringify(x));
   await page.locator('#restart').click();
   assert.equal(await page.locator('#live-needs-board [data-occupied="true"]').count(),0);
   assert.equal(await page.locator('#story-reaction').getAttribute('data-beat'),'arrival');
   assert.match(await page.locator('#stage').innerText(),/opening/);
   assert.equal(await page.locator('#paper-comparison').isVisible(),false);
   assert.equal(await page.locator('#use-staging').isVisible(),false);
   await page.reload();
   assert.match(await page.locator('#stage').innerText(),/opening/);
   assert.deepEqual(errors,[]);
  }finally{await ctx.close();}
 }
 const ctx=await browser.newContext({viewport:{width:568,height:320}});
 try{
  const page=await ctx.newPage();await page.goto(base+'/e10-scene/');
  const key=async(type,value,k)=>{
   const b=page.locator('[data-action="'+type+'"]'+(value?'[data-value="'+value+'"]':''));
   await b.focus();await page.keyboard.press(k);
  };
  await key('start',null,'Enter');
  await key('compare-symbol',null,'Space');
  assert.match(await page.locator('#line').innerText(),/does not prove a name/);
  await page.locator('button[data-anchor="notice_wall"]').focus();await page.keyboard.press('Enter');
  assert.equal(await page.locator('button[data-anchor="notice_wall"]').getAttribute('aria-current'),'location');
  assert.equal(await page.locator('button[data-anchor="quiet_corner"]').isDisabled(),true);
  assert.equal(await page.evaluate(()=>document.activeElement.matches('button[data-anchor]:not(:disabled)')),true,
   'keyboard direct walking focuses a reachable anchor after the current one becomes disabled');
  const nextAnchor=await page.evaluate(()=>document.activeElement.dataset.anchor);
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('button[data-anchor="'+nextAnchor+'"]').getAttribute('aria-current'),'location',
   'the next keyboard walk reaches the focused safe anchor');
  await page.locator('#restart').click();
  await key('start',null,'Enter');
  await key('walk','stone_edge','Enter');
  assert.match(await page.locator('#stage').innerText(),/stone edge/);
  assert.equal(await page.evaluate(()=>document.activeElement.matches('button[data-action="walk"]:not(:disabled)')),true,
   'named keyboard walking keeps the next reachable story action focused');
  const nextWalk=await page.evaluate(()=>document.activeElement.dataset.value);
  await page.keyboard.press('Enter');
  assert.match(await page.locator('#stage').innerText(),new RegExp(nextWalk.replaceAll('_',' ')),
   'the next named keyboard walk advances Milo and updates the story response');
 }finally{await ctx.close();}
 console.log('E10 independent scene Chromium PASS: four viewports, keyboard, read-only E09 callback, restart, no storage');
}finally{await browser.close();}
