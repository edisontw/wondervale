// E10 and E11 are two separate, reversible authoring-only PAPER scenes.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch({headless:true});
try{
 for(const viewport of [{width:1366,height:900},{width:568,height:320},{width:390,height:844}]){
  const ctx=await browser.newContext({viewport,reducedMotion:'reduce'});
  try{
   const page=await ctx.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base+'/e10-scene/');
   await page.evaluate(()=>localStorage.setItem('e10-e11-sentinel','keep'));
   assert.equal(await page.locator('#e11-paper').isVisible(),false);
   const b=(type,value)=>page.locator('[data-action="'+type+'"]'+(value?'[data-value="'+value+'"]':''));
   const hit=(type,value)=>b(type,value).click();
   await hit('start');await hit('compare-symbol');await hit('walk','stone_edge');
   await hit('inspect','surface');await hit('suggest','surface:passing');
   await hit('revise','surface:passing:resting');await hit('walk','quiet_corner');
   await hit('hear','quiet');await hit('place','quiet:shared');await hit('walk','meeting_edge');
   await hit('hear','activity');await hit('place','activity:shared');await hit('test-one-slot');
   await hit('place','quiet:left');await hit('place','activity:right');
   await hit('walk','notice_wall');await hit('inspect','holes');await hit('suggest','holes:display');
   await hit('check-source');await hit('review-tradeoff');await hit('review');await hit('finish-paper');
   assert.equal(await page.locator('#e11-paper').isVisible(),true);
   assert.match(await page.locator('#hook').innerText(),/E11 NOT UNLOCKED/);
   // Milo first overlaps two invented cutouts, then moves one and compares again.
   await page.locator('[data-use-prop="seat"][data-use-anchor="stone_edge"]').click();
   await page.locator('[data-use-prop="notice"][data-use-anchor="stone_edge"]').click();
   await page.locator('#use-stage-compare').click();
   assert.equal(await page.locator('#use-staging').getAttribute('data-conflict'),'true');
   await page.locator('[data-use-prop="notice"][data-use-anchor="notice_wall"]').click();
   await page.locator('#use-stage-compare').click();
   assert.equal(await page.locator('#use-staging').getAttribute('data-revised'),'true');
   await page.locator('#e11-paper').click();
   assert.match(page.url(),/\/e11-scene\/#paper-loop=/);
   await page.waitForFunction(()=>document.querySelector('#e10-linked-context')?.textContent?.includes('observed 2 fictional traces'));
   assert.match(await page.locator('#e10-linked-context').innerText(),/observed 2 fictional traces/);
   assert.match(await page.locator('#e10-linked-notes').textContent(),/SIMULATED NEEDS/);
   assert.match(await page.locator('#e10-linked-notes').textContent(),/UNKNOWN/);
   assert.equal(await page.locator('#grid .quiet').count(),0,'E10 cannot pre-place E11 pieces');
   assert.equal(await page.getByRole('button',{name:'Quiet and activity spots'}).isVisible(),true);
   assert.match(await page.locator('#return-model-line').innerText(),/Nia: You made two spots.*Finn:/);
   const press=async name=>page.getByRole('button',{name,exact:true}).click();
   await press('Begin the PAPER trial');
   assert.equal(await page.locator('#e10-use-world').isVisible(),true);
   assert.match(await page.locator('#e10-use-first').innerText(),/Seat cutout at stone edge.*Notice cutout at stone edge/);
   assert.match(await page.locator('#e10-use-now').innerText(),/Notice cutout at notice wall/);
   assert.match(await page.locator('#e10-use-result').innerText(),/UNKNOWN/);
   assert.equal(await page.locator('#e10-needs-world').isVisible(),true);
   assert.equal(await page.locator('#e10-needs-first .needs-slot').count(),3);
   assert.equal(await page.locator('#e10-needs-first .needs-slot[data-conflict="true"]').count(),1);
   assert.equal(await page.locator('#e10-needs-now .needs-slot[data-conflict="true"]').count(),0);
   assert.match(await page.locator('#e10-needs-first').innerText(),/Quiet reader \+ Activity group/);
   assert.match(await page.locator('#e10-needs-now').innerText(),/Quiet reader/);
   assert.match(await page.locator('#e10-needs-now').innerText(),/Activity group/);
   assert.match(await page.locator('#e10-needs-result').innerText(),/North Hill CLOSED/);
   await press('Place access strip (two middle cells)');
   await press('Place quiet seat');await press('Cell 0,1');
   await press('Place activity area');await press('Cell 0,2');
   await press('Test Quiet reader');await press('Test Activity group');
   await press('Save tested trial');
   await press('Place activity area');await press('Cell 2,1');
   await press('Test Quiet reader');await press('Test Activity group');
   await press('Save tested trial');await press('Compare FIRST and NOW');
   assert.match(await page.locator('#revisit-first-result').innerText(),/RETRY/);
   assert.match(await page.locator('#revisit-now-result').innerText(),/PASS/);
   await page.locator('#e10-return').click();
   assert.match(page.url(),/\/e10-scene\/#paper-loop=/);
   await page.waitForFunction(()=>document.querySelector('#stage')?.textContent?.includes('finished'));
   assert.match(await page.locator('#stage').innerText(),/finished/);
   assert.equal(await page.locator('#paper-comparison').isVisible(),true);
   assert.equal(await page.locator('#e11-need-recheck').isVisible(),true);
   await page.locator('#recheck-reader').click();
   await page.locator('[data-recheck-slot="shared"]').click();
   assert.equal(await page.locator('#e11-need-recheck').getAttribute('data-matched'),'false');
   await page.locator('[data-recheck-slot="left"]').click();
   assert.equal(await page.locator('#e11-need-recheck').getAttribute('data-matched'),'true');
   await page.locator('#recheck-group').click();
   await page.locator('[data-recheck-slot="right"]').click();
   assert.equal(await page.locator('#e11-need-recheck').getAttribute('data-matched'),'true');
   assert.match(await page.locator('#recheck-result').innerText(),/PAPER models only/);

   assert.equal(await page.locator('#use-staging').getAttribute('data-revised'),'true',
    'E10 return retains only replayed child revision');
   await page.locator('#e11-paper').click();
   await page.waitForFunction(()=>document.querySelector('#comparison')?.textContent?.includes('trial-1 → NOW trial-2'));
   assert.match(await page.locator('#comparison').innerText(),/trial-1 → NOW trial-2/);
   assert.equal(await page.locator('#revisit').isVisible(),true);
   assert.match(await page.locator('#e10-linked-notes').textContent(),/SEEN/);
   assert.match(await page.locator('.notice').innerText(),/North Hill/);
   assert.match(await page.locator('#chronicle').innerText(),/canonical events: 0; unlocks: 0/);
   assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),['e10-e11-sentinel']);
   const widths=await page.evaluate(()=>({screen:innerWidth,scroll:document.documentElement.scrollWidth}));
   assert.ok(widths.scroll<=widths.screen+1,JSON.stringify({viewport,widths}));
   assert.deepEqual(errors,[]);
   await page.locator('#restart').click();
   assert.equal(await page.locator('#revisit').isVisible(),false);
   assert.equal(await page.locator('#return-models').isVisible(),true,'E11 restart keeps the verified E10 model');
   const resetPacket=await page.evaluate(()=>JSON.parse(decodeURIComponent(location.hash.slice('#paper-loop='.length))));
   assert.equal(resetPacket.e11.length,0,'E11 reset removes its stale FIRST/NOW history from the entry URL');
   assert.ok(resetPacket.e10.length>0,'E11 reset retains the replay-verified E10 model');
   await page.reload();
   await page.waitForFunction(()=>document.querySelector('#e10-linked-context')?.textContent?.includes('observed 2 fictional traces'));
   assert.equal(await page.locator('#revisit').isVisible(),false,'E11 FIRST/NOW comparison stays reset after Reload');
   assert.equal(await page.locator('#return-models').isVisible(),true,'Reload preserves only the earned E10 context');
   await page.locator('#e10-return').click();
   await page.waitForFunction(()=>document.querySelector('#stage')?.textContent?.includes('finished'));
   assert.match(await page.locator('#stage').innerText(),/finished/);
   await page.locator('#e11-paper').click();
   assert.equal(await page.locator('#revisit').isVisible(),false,'E11 reset clears E11 only');
   // The E11 module renders after navigation; #revisit is hidden both before and after
   // hydration, so its visibility is not a valid readiness signal for this assertion.
   await page.waitForFunction(()=>document.querySelector('#e10-use-world')?.hasAttribute('hidden')===false);
   assert.equal(await page.locator('#e10-use-world').getAttribute('hidden'),null,
    'E11 restart retains the earned E10 note even before its model opens');
   const returnedToFinalE10=page.waitForURL(url=>url.pathname.endsWith('/e10-scene/'));
   await Promise.all([returnedToFinalE10,page.locator('#e10-return').click()]);
   await page.waitForFunction(()=>document.querySelector('#stage')?.textContent?.includes('finished'));
   assert.equal(await page.locator('#e11-paper').isVisible(),true,
    'the reset check has returned to the earned E10 page before restarting it');
   await page.locator('#restart').click();
   await page.waitForFunction(()=>location.hash===''&&
    document.querySelector('#e11-paper')?.hidden===true&&
    document.querySelector('#stage')?.textContent?.includes('opening'));
   assert.equal(await page.locator('#e11-paper').isVisible(),false,'E10 reset withdraws E11 link');
   assert.equal(new URL(page.url()).hash,'','direct E10 reset clears the stale E11 loop packet');
   await page.reload();
   await page.waitForFunction(()=>document.querySelector('#stage')?.textContent?.includes('opening'));
   assert.equal(await page.locator('#e11-paper').isVisible(),false,
    'E11 remains withdrawn after E10 reset and reload');
   await page.goto(base+'/e11-scene/');
   await page.waitForFunction(()=>document.querySelector('#begin')?.hidden===false &&
    document.querySelector('#e10-linked-context')?.textContent?.includes('Direct E11 authoring'));
   assert.equal(await page.locator('#return-models').isVisible(),false,
    'E10 reset leaves no earlier model or companion line on a fresh E11 entry');
   assert.equal(await page.locator('#e10-needs-world').isVisible(),false,
    'direct E11 must not invent an E10 needs world');
   assert.equal(await page.locator('#e10-use-world').isVisible(),false,
    'direct E11 cannot invent a revised E10 use trial');
  }finally{await ctx.close();}
 }
 console.log('E10-E11 independent PAPER transfer Chromium PASS: 3 viewports, earned entry, FIRST/NOW, return, resets, closed rights and no storage writes');
}finally{await browser.close();}
