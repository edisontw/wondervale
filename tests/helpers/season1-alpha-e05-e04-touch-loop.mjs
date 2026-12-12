import assert from 'node:assert/strict';

const pause=milliseconds=>new Promise(resolve=>setTimeout(resolve,milliseconds));

// Bring an already replay-validated E05 Alpha arrival through the read-only
// E04 recap and back using coordinate-based touch input. No locator tap or
// element.scrollIntoView is used for the route under measurement.
export async function exerciseE05E04TouchLoop(page,{width,height,maxE05Swipes,maxReviewSwipes}){
  const e05=page.frameLocator('iframe[data-frame-key="e05"]');
  const frame=page.locator('iframe[data-frame-key="e05"]');
  const cdp=await page.context().newCDPSession(page);
  await page.evaluate(()=>{window.__e05ReviewTouchClicks=[];});
  const hookClicks=()=>frame.evaluate(element=>{
    element.contentDocument.addEventListener('click',event=>{
      const link=event.target?.closest?.('a[href]');
      if(link?.id==='e04-return'||link?.id==='e05-independent'){
        element.ownerDocument.defaultView.__e05ReviewTouchClicks.push({
          target:link.id,trusted:event.isTrusted,x:event.clientX,y:event.clientY
        });
      }
    },true);
  });
  const snapshot=async selector=>{
    const host=await frame.evaluate(element=>{
      const rect=element.getBoundingClientRect();
      return {x:rect.x,y:rect.y,width:rect.width,height:rect.height,top:rect.top,bottom:rect.bottom};
    });
    const child=await e05.locator(selector).evaluate(element=>{
      const rect=element.getBoundingClientRect();
      return {x:rect.x,y:rect.y,width:rect.width,height:rect.height,top:rect.top,bottom:rect.bottom,
        hidden:element.hidden,innerHeight,scrollY,scrollHeight:document.documentElement.scrollHeight,
        scrollWidth:document.documentElement.scrollWidth};
    });
    const parent=await page.evaluate(()=>({innerHeight,scrollY,scrollHeight:document.documentElement.scrollHeight,
      scrollWidth:document.documentElement.scrollWidth}));
    const screen={x:host.x+1+child.x,y:host.y+1+child.y,width:child.width,height:child.height};
    return {host,child,parent,screen,
      visibleInChild:child.top>=0&&child.bottom<=child.innerHeight,
      visibleOnScreen:screen.y>=0&&screen.y+screen.height<=parent.innerHeight};
  };
  const dispatchTouch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{
    type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1,radiusX:3,radiusY:3,force:1}],pointerType:'touch'
  });
  const gesture=async(container,direction,gap)=>{
    const viewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight}));
    const host=await frame.evaluate(element=>{
      const rect=element.getBoundingClientRect();return {x:rect.x,y:rect.y,width:rect.width,height:rect.height};
    });
    const distance=Math.max(40,gap+24);
    let x,startY,endY;
    if(container==='child'){
      const visibleTop=Math.max(0,host.y+1),visibleBottom=Math.min(viewport.height,host.y+host.height-1);
      x=host.x+3;
      if(direction==='up'){
        startY=Math.max(visibleTop+36,visibleBottom-16);
        endY=Math.max(visibleTop+24,startY-distance);
      }else{
        startY=Math.min(visibleBottom-36,visibleTop+24);
        endY=Math.min(visibleBottom-16,startY+distance);
      }
      const hitTargets=await e05.locator('body').evaluate((body,{x,startY,endY,hostY})=>{
        const hit=y=>{
          const element=document.elementFromPoint(x,y-hostY-1);
          return {safe:!!element&&!element.closest('a,button,summary,input,select,textarea'),
            tag:element?.tagName||'',id:element?.id||''};
        };
        return {start:hit(startY),end:hit(endY)};
      },{x:3,startY,endY,hostY:host.y});
      assert.equal(hitTargets.start.safe,true,'touch scroll begins in non-actionable E05 content');
      assert.equal(hitTargets.end.safe,true,'touch scroll ends in non-actionable E05 content');
    }else{
      x=4;
      if(direction==='up'){
        startY=viewport.height-24;endY=Math.max(45,startY-distance);
      }else{
        startY=45;endY=Math.min(viewport.height-24,startY+distance);
      }
      const hitTargets=await page.evaluate(({x,startY,endY})=>{
        const safe=y=>{
          const element=document.elementFromPoint(x,y);
          return {safe:!!element&&!element.closest('a,button,input,select,textarea,iframe'),
            tag:element?.tagName||'',id:element?.id||''};
        };
        return {start:safe(startY),end:safe(endY)};
      },{x,startY,endY});
      assert.equal(hitTargets.start.safe,true,'launcher scroll begins outside its controls and E05 iframe');
      assert.equal(hitTargets.end.safe,true,'launcher scroll ends outside its controls and E05 iframe');
    }
    await dispatchTouch('touchStart',x,startY);await pause(60);
    await dispatchTouch('touchMove',x,endY);await pause(60);
    await dispatchTouch('touchEnd',x,endY);await pause(220);
  };
  const reveal=async(selector,label)=>{
    const swipes=[];
    for(let index=0;index<12;index++){
      const before=await snapshot(selector);
      if(before.visibleInChild&&before.visibleOnScreen)return {before,swipes};
      let container,direction='up',gap=0;
      if(before.host.bottom>before.parent.innerHeight){
        container='parent';gap=before.host.bottom-before.parent.innerHeight;
      }else if(!before.visibleInChild){
        container='child';direction=before.child.bottom>before.child.innerHeight?'up':'down';
        gap=direction==='up'?before.child.bottom-before.child.innerHeight:-before.child.top;
      }else{
        container='parent';direction=before.screen.y+before.screen.height>before.parent.innerHeight?'up':'down';
        gap=direction==='up'?before.screen.y+before.screen.height-before.parent.innerHeight:-before.screen.y;
      }
      await gesture(container,direction,Math.max(0,gap));
      const after=await snapshot(selector);
      assert.ok(after.child.scrollY!==before.child.scrollY||after.parent.scrollY!==before.parent.scrollY,
        `${label} manual ${container} touch swipe must scroll a page`);
      swipes.push({container,direction,childY:after.child.scrollY,parentY:after.parent.scrollY,screenY:after.screen.y});
    }
    assert.fail(`${label} remained offscreen after 12 coordinate-based touch swipes`);
  };
  const tapVisible=async(selector,label)=>{
    const position=await snapshot(selector);
    assert.ok(position.visibleInChild&&position.visibleOnScreen,`${label} is fully visible before tapping`);
    const line=await e05.locator(selector).evaluate(element=>{
      const rect=Array.from(element.getClientRects()).find(candidate=>candidate.width>0&&candidate.height>0);
      return {x:rect.x,y:rect.y,width:rect.width,height:rect.height};
    });
    const childX=line.x+line.width/2,childY=line.y+line.height/2;
    const target=await e05.locator(selector).evaluate((element,{x,y})=>{
      const hit=document.elementFromPoint(x,y);return hit===element||element.contains(hit);
    },{x:childX,y:childY});
    assert.equal(target,true,`${label} touch point hits its visible link`);
    const screenX=position.host.x+1+childX,screenY=position.host.y+1+childY;
    assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.matches('iframe[data-frame-key="e05"]'),
      {x:screenX,y:screenY}),true,`${label} is in the visible E05 launcher frame`);
    await dispatchTouch('touchStart',screenX,screenY);await pause(60);
    await dispatchTouch('touchEnd',screenX,screenY);await pause(100);
    return {x:screenX,y:screenY};
  };

  await page.setViewportSize({width,height});
  await e05.locator('#e04-return').waitFor({state:'visible'});
  assert.notEqual(await e05.locator('body').evaluate(()=>document.activeElement?.id),
    'e04-return','E05 recap link is not focused automatically on arrival');
  const e05Overflow=await snapshot('#e04-return');
  assert.ok(e05Overflow.child.scrollWidth<=width+1,'E05 has no horizontal overflow');
  assert.ok(e05Overflow.parent.scrollWidth<=width+1,'the Alpha launcher has no horizontal overflow');
  assert.match(await e05.locator('#e04-return').getAttribute('href'),
    /^\.\.\/season-alpha\/e04-paper-review\.html#alpha-e04-e05=/,
    'the visible recap link retains its replay-validated Alpha handoff');
  await hookClicks();
  const e05Start=await snapshot('#e04-return');
  const e05Shown=await reveal('#e04-return','E05 recap link');
  assert.ok(e05Shown.swipes.length<=maxE05Swipes,
    `E05 recap link takes at most ${maxE05Swipes} visible touch swipes at ${width}x${height}`);
  const e05Tap=await tapVisible('#e04-return','E05 recap link');
  await e05.locator('#review').waitFor({state:'visible'});
  assert.match(new URL(await frame.evaluate(element=>element.contentWindow.location.href)).pathname,
    /\/season-alpha\/e04-paper-review\.html$/);
  assert.notEqual(await e05.locator('body').evaluate(()=>document.activeElement?.id),
    'e05-independent','E04 return link is not focused automatically on review entry');
  const review={
    title:await e05.locator('h1').innerText(),
    stationSpeaker:await e05.locator('#station-heading').innerText(),
    stationMemory:await e05.locator('#station-memory').innerText(),
    stationSource:await e05.locator('#station-source').innerText(),
    gardenSpeaker:await e05.locator('#garden-heading').innerText(),
    gardenMemory:await e05.locator('#garden-memory').innerText(),
    gardenSource:await e05.locator('#garden-source').innerText(),
    chronology:await e05.locator('#e04-summary').innerText(),
    photo:await e05.locator('#photo-state').innerText(),
    boundary:await e05.locator('#boundary').innerText()
  };
  assert.equal(review.title,'E04 · Read the two memories again');
  assert.equal(review.stationSpeaker,'Market coordinator');
  assert.equal(review.stationMemory,'I remember a way to the station.');
  assert.equal(review.stationSource,'S01E03-COORDINATOR-009');
  assert.equal(review.gardenSpeaker,'Garden resident');
  assert.equal(review.gardenMemory,'I remember a way to the garden.');
  assert.equal(review.gardenSource,'S01E03-RESIDENT-001');
  assert.match(review.chronology,/Relative order UNKNOWN/);
  assert.match(review.photo,/Undated photo: way sign.*date UNKNOWN/);
  assert.match(review.boundary,/E04 canonical completion: false.*E05 production unlock: false.*Canon events and unlocks: 0/);
  assert.equal(await e05.locator('input,button').count(),0,'E04 recap remains read-only');
  const reviewOverflow=await snapshot('#e05-independent');
  assert.ok(reviewOverflow.child.scrollWidth<=width+1,'E04 recap has no horizontal overflow');
  await hookClicks();
  const reviewStart=await snapshot('#e05-independent');
  const reviewShown=await reveal('#e05-independent','E04 return link');
  assert.ok(reviewShown.swipes.length<=maxReviewSwipes,
    `E04 return link takes at most ${maxReviewSwipes} visible touch swipes at ${width}x${height}`);
  const entryFocus=await e05.locator('body').evaluate(()=>document.activeElement?.tagName);
  assert.equal(entryFocus,'BODY','review does not steal keyboard focus on entry');
  await page.keyboard.press('Tab');
  assert.equal(await e05.locator('body').evaluate(()=>document.activeElement?.id),'e05-independent',
    'E05 return is the first keyboard action in the read-only review');
  const afterFocus=await snapshot('#e05-independent');
  assert.equal(afterFocus.child.scrollY,reviewShown.before.child.scrollY,
    'focusing the already-visible E05 return does not add an automatic scroll');
  const reviewTap=await tapVisible('#e05-independent','E04 return link');
  await e05.locator('#e04-return').waitFor({state:'visible'});
  assert.match(new URL(await frame.evaluate(element=>element.contentWindow.location.href)).pathname,/\/e05-scene\/$/);
  assert.match(new URL(await frame.evaluate(element=>element.contentWindow.location.href)).hash,/^#alpha-e04-e05=/,
    'the read-only return preserves the replay-checked E04 arrival');
  assert.match(await e05.locator('#guard').innerText(),
    /Production E05 LOCKED.*E04 canonical completion absent.*E06 NOT UNLOCKED/);
  assert.equal(await e05.locator('#e06-paper').isVisible(),false);
  const clicks=await page.evaluate(()=>window.__e05ReviewTouchClicks||[]);
  const e05Actions=clicks.filter(event=>event.target==='e04-return'),reviewActions=clicks.filter(event=>event.target==='e05-independent');
  assert.equal(e05Actions.length,1,'one E05 tap creates one recap navigation');
  assert.equal(reviewActions.length,1,'one E04 tap returns once to E05');
  assert.equal(e05Actions[0].trusted,true,'E05 recap tap is a trusted Chromium click');
  assert.equal(reviewActions[0].trusted,true,'E04 return tap is a trusted Chromium click');
  await cdp.detach();
  return {
    viewport:`${width}x${height}`,
    e05:{swipes:e05Shown.swipes.length,from:e05Start.screen.y,to:e05Shown.before.screen.y,tap:e05Tap},
    review:{swipes:reviewShown.swipes.length,from:reviewStart.screen.y,to:reviewShown.before.screen.y,tap:reviewTap},
    trustedClicks:clicks
  };
}

export async function assertE05KeyboardOrder(page){
  const e05=page.frameLocator('iframe[data-frame-key="e05"]');
  const focusedBefore=await e05.locator('body').evaluate(()=>document.activeElement?.id||document.activeElement?.tagName);
  assert.notEqual(focusedBefore,'e04-return','arrival must not steal focus into the recap link');
  await e05.locator('#e04-alpha-recall summary').focus();
  await page.keyboard.press('Tab');
  assert.equal(await e05.locator('body').evaluate(()=>document.activeElement?.id),'e04-return',
    'the recap link follows the E04 arrival summary in keyboard order');
  await page.keyboard.press('Tab');
  const next=await e05.locator('body').evaluate(()=>{
    const element=document.activeElement;
    return {tag:element?.tagName,disabled:element?.disabled===true,insideFoyer:!!element?.closest('#foyer')};
  });
  assert.deepEqual(next,{tag:'BUTTON',disabled:false,insideFoyer:true},
    'keyboard continues from the recap link to a usable E05 action');
  return {focusedBefore,afterSummaryTab:'e04-return',nextAction:next};
}
