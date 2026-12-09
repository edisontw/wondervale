import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const base=process.env.TEST_BASE_URL||'http://127.0.0.1:4173';
const browser=await chromium.launch({headless:true});
const openingCases=[];
try{
 for(const viewport of [{width:1366,height:900,name:'desktop'},{width:568,height:320,name:'compact'}]){
  const openingContext=await browser.newContext({viewport:{width:viewport.width,height:viewport.height}});
  try{
   const openingPage=await openingContext.newPage();
   assert.equal((await openingPage.goto(base+'/e07-scene/',{waitUntil:'load'}))?.status(),200);
   const opening=await openingPage.evaluate(()=>{
    const rect=selector=>{
     const r=document.querySelector(selector).getBoundingClientRect();
     return {top:Math.round(r.top),bottom:Math.round(r.bottom),
      visible:r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth};
    };
    return {text:document.querySelector('#line').textContent,
     home:document.querySelector('#dialogue').parentElement===document.querySelector('main')&&
      document.querySelector('#dialogue').previousElementSibling?.id==='stage',
     inlineHidden:document.querySelector('#dialogue-inline').hidden,
     dialogue:rect('#dialogue'),start:rect('[data-key="start"]')};
   });
   assert.equal(opening.text,'I made a short PAPER connector! Milo, can you test it?');
   assert.equal(opening.home,true,viewport.name+' keeps the opening dialogue at its original location');
   assert.equal(opening.inlineHidden,true,viewport.name+' does not show the test-feedback slot early');
   if(viewport.name==='desktop'){
    assert.equal(opening.dialogue.visible,true,JSON.stringify({viewport,opening}));
    assert.equal(opening.start.visible,true,JSON.stringify({viewport,opening}));
    openingCases.push({viewport:viewport.name,opening});
   }else{
    for(let attempt=0;attempt<40;attempt++){
     if(await openingPage.evaluate(()=>document.activeElement?.dataset?.key)==='start')break;
     await openingPage.keyboard.press('Tab');
    }
    assert.equal(await openingPage.evaluate(()=>document.activeElement?.dataset?.key),'start');
    const start=await openingPage.locator('[data-key="start"]');
    assert.equal(await start.evaluate(el=>el.matches(':focus-visible')),true);
    const keyboardEntry=await openingPage.evaluate(()=>{
     const intro=document.querySelector('#dialogue').getBoundingClientRect();
     const action=document.querySelector('[data-key="start"]').getBoundingClientRect();
     return {intro:{top:Math.round(intro.top),bottom:Math.round(intro.bottom),
       visible:intro.bottom>0&&intro.top<innerHeight},
      action:{top:Math.round(action.top),bottom:Math.round(action.bottom),
       visible:action.bottom>0&&action.top<innerHeight}};
    });
    assert.equal(keyboardEntry.action.visible,true,JSON.stringify({viewport,keyboardEntry}));
    openingCases.push({viewport:viewport.name,opening,keyboardEntry});
   }
  }finally{await openingContext.close();}
 }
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
 await activate('start');
 assert.equal(await page.locator('#speaker').innerText(),'Nia');
 assert.equal(await page.locator('#line').innerText(),'Look at the shared path and the water trace before we try Finn’s idea.');
 assert.deepEqual(await page.locator('#dialogue').evaluate(el=>({
  home:el.parentElement===document.querySelector('main')&&el.previousElementSibling?.id==='stage',
  inlineHidden:document.querySelector('#dialogue-inline').hidden})),{home:true,inlineHidden:true});
 for(const key of ['walk-shared','inspect-shared','walk-channel','inspect-channel',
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
   inline:line.closest('#dialogue-inline')!==null,dialogueCount:document.querySelectorAll('#dialogue').length,
   liveAnnouncementCount:document.querySelectorAll('[aria-live="polite"]').length,
   messageOccurrences:document.body.innerText.split(line.innerText).length-1,
   rect:{top:Math.round(rect.top),bottom:Math.round(rect.bottom)},scrollY,viewportHeight:innerHeight};
 });
 assert.equal(blocked.speaker,'Finn');
 assert.equal(blocked.text,'Water meets the connector. It needs a way.');
 assert.equal(blocked.visible,true,JSON.stringify(blocked));
 assert.equal(blocked.inline,true);assert.equal(blocked.dialogueCount,1);
 assert.equal(blocked.liveAnnouncementCount,1);assert.equal(blocked.messageOccurrences,1);
 assert.match(await page.locator('#now').innerText(),/Traveler: PASS.*Water: BLOCKED/,
  'the first revision clears the traveler path but blocks water');
 assert.match(await page.locator('#now').innerText(),/Water: BLOCKED/);

 assert.equal(await page.locator('[data-key="place-upper"]').innerText(),'Move piece: upper detour');
 await activate('place-upper');
 assert.match(await page.locator('#layout').innerText(),/side-offset/);
 const restoredDialogue=await page.locator('#dialogue').evaluate(el=>({
  home:el.parentElement===document.querySelector('main')&&el.previousElementSibling?.id==='stage',
  inlineHidden:document.querySelector('#dialogue-inline').hidden}));
 assert.deepEqual(restoredDialogue,{home:true,inlineHidden:true});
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
 console.log('E07 keyboard wrong-first recovery PASS: '+JSON.stringify({openingCases,blocked,
  first:await page.locator('#first').innerText(),now:await page.locator('#now').innerText()}));
 }finally{await context.close();}

 const alphaContext=await browser.newContext({viewport:{width:568,height:320},reducedMotion:'reduce'});
 try{
  const alphaPage=await alphaContext.newPage(),alphaErrors=[],externalRequests=[];
  alphaPage.on('pageerror',error=>alphaErrors.push(error.message));
  alphaPage.on('request',request=>{
   if(new URL(request.url()).origin!==new URL(base).origin)externalRequests.push(request.url());
  });
  assert.equal((await alphaPage.goto(base+'/season-alpha/',{waitUntil:'networkidle'}))?.status(),200,
   'the packaged Alpha launcher entry is available');
  const activeAlpha=()=>alphaPage.evaluate(()=>{
   const frame=document.querySelector('iframe[data-frame-key="e07"]');
   const outer=document.activeElement,inner=outer===frame?frame.contentDocument?.activeElement:null;
   return {slot:outer.dataset?.slot||null,key:inner?.dataset?.key||null,
    focusVisible:(inner||outer).matches(':focus-visible')};
  });
  for(let attempt=0;attempt<8;attempt++)await alphaPage.keyboard.press('Tab');
  assert.deepEqual(await activeAlpha(),{slot:'8',key:null,focusVisible:true},
   'native Tab gives E07 slot 8 visible focus from the Alpha launcher');
  await alphaPage.keyboard.press('Enter');
  const alphaE07=alphaPage.frameLocator('iframe[data-frame-key="e07"]');
  await alphaE07.locator('[data-key="start"]').waitFor({state:'visible'});
  const tabToAlphaE07=async key=>{
   for(let attempt=0;attempt<100;attempt++){
    const state=await activeAlpha();
    if(state.key===key)return state;
    await alphaPage.keyboard.press('Tab');
   }
   assert.fail('Alpha keyboard Tab could not reach E07 '+key+': '+JSON.stringify(await activeAlpha()));
  };
  const activateAlphaE07=async key=>{
   const state=await tabToAlphaE07(key);
   assert.equal(state.focusVisible,true,key+' has visible keyboard focus in Alpha E07');
   const action=alphaE07.locator('[data-key="'+key+'"]');
   assert.equal(await action.isEnabled(),true,key+' is enabled in Alpha E07');
   await alphaPage.keyboard.press('Enter');
  };
  await activateAlphaE07('start');
  const firstLearningRoute=[
   ['walk-shared',/I walk to the shared path/],
   ['inspect-shared',/Someone else uses this path/],
   ['walk-channel',/I walk to the channel/],
   ['inspect-channel',/Water needs a way too/],
   ['walk-workbench',/I walk to the workbench/],
   ['test-milo',/It works for me/],
   ['test-resident',/The other traveler must stop\. The path is blocked\./],
   ['test-water',/Water meets the connector\. It needs a way\./]
  ];
  for(const [key,expected] of firstLearningRoute){
   await activateAlphaE07(key);
   assert.match(await alphaE07.locator('#line').innerText(),expected,
    key+' keeps the keyboard story feedback in order');
  }
  const firstWaterFeedback=await alphaE07.locator('#dialogue').evaluate(dialogue=>{
   const rect=dialogue.getBoundingClientRect();
   return {text:dialogue.innerText.trim(),live:dialogue.getAttribute('aria-live'),
    inline:document.querySelector('#dialogue-inline').contains(dialogue),
    visible:rect.width>0&&rect.height>0&&rect.bottom>0&&rect.top<innerHeight&&rect.right>0&&rect.left<innerWidth,
    rect:{left:Math.round(rect.left),right:Math.round(rect.right),top:Math.round(rect.top),bottom:Math.round(rect.bottom)},
    viewport:{width:innerWidth,height:innerHeight},scrollY};
  });
  assert.equal(firstWaterFeedback.text,'Finn: Water meets the connector. It needs a way.');
  assert.equal(firstWaterFeedback.live,'polite','the feedback remains announced as it moves');
  assert.equal(firstWaterFeedback.inline,true,'the first water failure moves beside its tests and next choices');
  assert.equal(firstWaterFeedback.visible,true,JSON.stringify(firstWaterFeedback));
  const nextChoice=await tabToAlphaE07('place-path');
  assert.equal(nextChoice.focusVisible,true,'the named next choice receives visible keyboard focus');
  const choice=await alphaE07.locator('[data-key="place-path"]').evaluate(el=>{
   const r=el.getBoundingClientRect();
   return {name:el.innerText.trim(),disabled:el.disabled,focusVisible:el.matches(':focus-visible'),
    visible:r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth,
    rect:{left:Math.round(r.left),right:Math.round(r.right),top:Math.round(r.top),bottom:Math.round(r.bottom)}};
  });
  assert.equal(choice.disabled,false);assert.equal(choice.focusVisible,true);assert.equal(choice.visible,true,JSON.stringify(choice));
  assert.deepEqual(await alphaPage.evaluate(()=>Object.keys(localStorage)),[],
   'this E07 Alpha preview adds no persistent progress');
  assert.match(await alphaE07.locator('#stage').innerText(),/production LOCKED/);
  assert.deepEqual(alphaErrors,[]);assert.deepEqual(externalRequests,[]);
  console.log('E07 Alpha keyboard feedback PASS: '+JSON.stringify({viewport:{width:568,height:320},
   feedback:firstWaterFeedback,nextChoice:choice,storageKeys:[],externalRequests,errors:alphaErrors}));
 }finally{await alphaContext.close();}
}finally{await browser.close();}
