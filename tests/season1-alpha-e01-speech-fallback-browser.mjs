// E01 stays readable and keyboard/touch operable when browser speech is unavailable.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const alphaBase=process.env.WONDERVALE_ALPHA_TEST_URL||'http://127.0.0.1:4174';
const viewports=[
  {width:390,height:844,label:'390x844 portrait'},
  {width:568,height:320,label:'568x320 short landscape'}
];
const browser=await chromium.launch({headless:true});

async function isFocused(locator){
  return locator.evaluate(element=>element===document.activeElement).catch(()=>false);
}

async function tabTo(page,locator,maxTabs=80){
  for(let i=0;i<maxTabs;i++){
    await page.keyboard.press('Tab');
    if(await isFocused(locator))return i+1;
  }
  return -1;
}

async function localBox(locator){
  return locator.evaluate(element=>{
    const rect=element.getBoundingClientRect();
    return {x:rect.x,y:rect.y,width:rect.width,height:rect.height,viewportHeight:innerHeight};
  });
}

async function visibleCopy(frame,context){
  const result=await frame.locator('body').evaluate(()=>{
    const box=selector=>{
      const element=document.querySelector(selector);
      if(!element)return null;
      const rect=element.getBoundingClientRect();
      return {top:rect.top,bottom:rect.bottom,clientHeight:element.clientHeight,scrollHeight:element.scrollHeight};
    };
    return {
      viewportHeight:innerHeight,
      message:box('.caption-message'),
      prompt:box('.caption .text'),
      status:box('.caption [role="status"]')
    };
  });
  const {message,prompt,status,viewportHeight}=result;
  assert.ok(message&&prompt,`${context}: E01 story message is missing`);
  assert.ok(message.scrollHeight<=message.clientHeight+2,
    `${context}: story/fallback text is clipped in the caption (${JSON.stringify(result)})`);
  assert.ok(prompt.top>=message.top-1&&prompt.bottom<=message.bottom+1,
    `${context}: story prompt falls outside its visible message (${JSON.stringify(result)})`);
  if(status){
    assert.ok(status.top>=message.top-1&&status.bottom<=message.bottom+1,
      `${context}: speech fallback falls outside its visible message (${JSON.stringify(result)})`);
  }
  assert.ok(message.top>=0&&message.bottom<=viewportHeight+1,
    `${context}: message is outside the E01 viewport (${JSON.stringify(result)})`);
  return result;
}

try{
  for(const viewport of viewports){
    for(const mode of ['touch','keyboard']){
      const label=`${viewport.label} ${mode}`;
      const context=await browser.newContext({
        viewport:{width:viewport.width,height:viewport.height},
        hasTouch:mode==='touch',
        isMobile:mode==='touch',
        reducedMotion:'reduce'
      });
      await context.addInitScript(()=>{
        Object.defineProperty(window,'speechSynthesis',{configurable:true,value:undefined});
      });
      try{
        const page=await context.newPage(),errors=[];
        page.on('pageerror',error=>errors.push(error.message));
        assert.equal((await page.goto(`${alphaBase}/season-alpha/`,{waitUntil:'networkidle'}))?.status(),200);
        assert.match(await page.locator('.boundary-note').innerText(),/Noncanonical alpha/);
        const frame=page.frameLocator('iframe[data-frame-key="e01"]');
        const begin=frame.getByRole('button',{name:'Begin',exact:true});
        await begin.waitFor({state:'visible'});
        const alphaRoot=frame.locator('html.alpha-preview');
        await alphaRoot.waitFor({state:'attached'});
        assert.equal(await alphaRoot.evaluate(element=>element.classList.contains('alpha-preview')),true,
          `${label}: Alpha-only responsive layout is explicitly scoped to the preview`);
        assert.equal(await frame.locator('body').evaluate(()=>typeof speechSynthesis),'undefined',`${label}: speech API override`);
        if(mode==='touch')await begin.tap();
        else{
          assert.notEqual(await tabTo(page,begin),-1,`${label}: Begin is reachable by Tab`);
          await page.keyboard.press('Enter');
        }

        const prompt=frame.locator('.caption .text');
        await prompt.waitFor({state:'visible'});
        const firstPrompt=(await prompt.innerText()).trim();
        assert.equal(firstPrompt,'The fountain splashes in Town Square.',`${label}: first E01 prompt`);
        const listen=frame.getByRole('button',{name:'Play voice'});
        if(mode==='touch')await listen.tap();
        else{
          assert.notEqual(await tabTo(page,listen,20),-1,`${label}: Listen is reachable by Tab`);
          await page.keyboard.press('Enter');
        }
        const fallback=frame.getByRole('status');
        await fallback.waitFor({state:'visible'});
        assert.equal((await fallback.innerText()).trim(),'Audio unavailable. Read the words shown above.');
        assert.equal((await prompt.innerText()).trim(),firstPrompt,`${label}: Listen preserves the story prompt`);
        await visibleCopy(frame,`${label} speech fallback`);
        for(const name of ['Continue','Play voice']){
          const button=frame.getByRole('button',{name,exact:name==='Continue'});
          const box=await localBox(button);
          assert.ok(box&&box.height>=43.5&&box.y>=0&&box.y+box.height<=box.viewportHeight+1,
            `${label}: ${name} remains a visible, usable action (${JSON.stringify(box)})`);
        }

        const continueButton=frame.getByRole('button',{name:'Continue',exact:true});
        if(mode==='touch')await continueButton.tap();
        else{
          await page.keyboard.press('Shift+Tab');
          assert.ok(await isFocused(continueButton),`${label}: Continue follows Listen in keyboard order`);
          await page.keyboard.press('Enter');
        }
        assert.equal((await prompt.innerText()).trim(),'A big tree gives cool shade.',`${label}: Continue advances to the next English prompt`);

        let lines=1;
        while(lines<20&&await continueButton.count()&&await frame.getByRole('button',{name:'Skip dialogue',exact:true}).count()===0){
          await visibleCopy(frame,`${label} intro line ${lines+1}`);
          if(mode==='touch')await continueButton.tap();
          else{
            assert.ok(await isFocused(continueButton),`${label}: keyboard focus remains on Continue`);
            await page.keyboard.press('Enter');
          }
          lines++;
        }
        const noticeboard=frame.getByRole('button',{name:'Noticeboard',exact:true});
        await noticeboard.waitFor({state:'visible'});
        const noticeBox=await localBox(noticeboard);
        assert.ok(noticeBox&&noticeBox.height>=43.5&&noticeBox.y>=0&&noticeBox.y+noticeBox.height<=noticeBox.viewportHeight+1,
          `${label}: first exploration action is visible and large enough (${JSON.stringify(noticeBox)})`);
        if(mode==='touch')await noticeboard.tap();
        else{
          assert.notEqual(await tabTo(page,noticeboard,30),-1,`${label}: Noticeboard is reachable by Tab`);
          await page.keyboard.press('Enter');
        }
        const holdPaper=frame.getByRole('button',{name:'Help hold the paper.',exact:true});
        await holdPaper.waitFor({state:'visible'});
        const holdBox=await localBox(holdPaper);
        assert.ok(holdBox.height>=43.5&&holdBox.y>=0&&holdBox.y+holdBox.height<=holdBox.viewportHeight+1,
          `${label}: next story action is visible and large enough (${JSON.stringify(holdBox)})`);
        if(mode==='touch')await holdPaper.tap();
        else{
          assert.notEqual(await tabTo(page,holdPaper,30),-1,`${label}: Help hold the paper is reachable by Tab`);
          await page.keyboard.press('Enter');
        }
        await frame.locator('.caption .text').waitFor({state:'visible'});
        assert.deepEqual(errors,[],`${label}: E01 page errors`);
        console.log(`PASS ${label}: no-speech fallback, readable prompts, Continue, and Noticeboard action (${lines} intro advances)`);
      }finally{await context.close();}
    }
  }
}finally{await browser.close();}
