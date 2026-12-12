import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {imageFitTransform,sourceToDisplay} from '../scripts/e03_boundary_authoring_geometry.mjs';

const base=process.env.TEST_BASE_URL||'http://127.0.0.1:4173';
const SOURCE=[1672,941];
const viewports=[
 {name:'portrait-390x844',width:390,height:844},
 {name:'short-landscape-568x320',width:568,height:320},
 {name:'desktop-1366x900',width:1366,height:900}
];
const browser=await chromium.launch({headless:true});
const commonSourcePoint=[247.25,315.75];
const results=[];
async function tapSourcePoint(page,sourcePoint){
 await page.locator('#plate').scrollIntoViewIfNeeded();
 const rect=await page.locator('#plate').evaluate(image=>{const r=image.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height};});
 const transform=imageFitTransform(...SOURCE,rect,'contain');
 const point=sourceToDisplay(sourcePoint,transform);
 await page.touchscreen.tap(point[0],point[1]);
 return transform;
}
try{
 for(const viewport of viewports){
  const context=await browser.newContext({viewport:{width:viewport.width,height:viewport.height},
   isMobile:viewport.width<750,hasTouch:viewport.width<750,deviceScaleFactor:1});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(`${base}/e03/route-review.html`);
  assert.equal(await page.evaluate(()=>localStorage.length),0,'review aid must not read or write episode saves');
  await page.locator('#plate').evaluate(image=>image.decode());
  await page.locator('#boundary-mode').click();
  await page.waitForFunction(()=>document.querySelector('#plate').getAttribute('src').includes('market-lane-m0.webp'));
  await page.locator('#plate').evaluate(image=>image.decode());
  assert.equal(await page.locator('#boundary-panel').isVisible(),true);
  assert.equal(await page.locator('#route-step-controls').isVisible(),false);
  assert.ok((await page.locator('#plate').getAttribute('src')).includes('market-lane-m0.webp'));
  assert.ok((await page.locator('#page-title').innerText()).includes('M0 邊界描點'));
  assert.ok((await page.locator('#plate').getAttribute('alt')).includes('M0'));
  assert.ok(await page.locator('#trace-label').evaluate(input=>input.getBoundingClientRect().width>=150),
   'trace metadata input must remain usable at this viewport');
  await page.locator('#plate').scrollIntoViewIfNeeded();

  const displayPoint=await page.locator('#plate').evaluate((image,sourcePoint)=>{
   const r=image.getBoundingClientRect();
   return {rect:{left:r.left,top:r.top,width:r.width,height:r.height},sourcePoint};
  },commonSourcePoint);
  const transform=imageFitTransform(...SOURCE,displayPoint.rect,'contain');
  const click=sourceToDisplay(commonSourcePoint,transform);
  if(viewport.width<750)await page.touchscreen.tap(click[0],click[1]);
  else await page.mouse.click(click[0],click[1]);
  await page.locator('#trace-points li').first().waitFor();
  const firstText=await page.locator('#trace-points li').first().innerText();
  const firstMatch=firstText.match(/\(([\d.]+),\s*([\d.]+)\)/);
  assert.ok(firstMatch,`${viewport.name}: ${firstText}`);
  const inputTolerance=1.01/transform.scale+.02;
  assert.ok(Math.abs(Number(firstMatch[1])-commonSourcePoint[0])<=inputTolerance&&
   Math.abs(Number(firstMatch[2])-commonSourcePoint[1])<=inputTolerance,
  `${viewport.name}: pointer quantization exceeded ${inputTolerance.toFixed(2)} source px (${firstText})`);

  await page.locator('#display-note').fill(`Observation label ${viewport.name}; display only.`);
  await page.locator('#record-display').click();
  await page.locator('#display-observations li').first().waitFor();
  const observationText=await page.locator('#display-observations li').first().innerText();
  assert.ok(observationText.includes(`${viewport.width}×${viewport.height}`),observationText);
  assert.ok(observationText.includes('scale'),observationText);
  assert.equal(await page.locator('#trace-points li').count(),1,
   'recording a display observation must not add a trace point');

  await page.locator('#plate').scrollIntoViewIfNeeded();
  const secondSource=[420.5,510.25];
  const secondRect=await page.locator('#plate').evaluate(image=>{const r=image.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height};});
  const secondTransform=imageFitTransform(...SOURCE,secondRect,'contain');
  const second=sourceToDisplay(secondSource,secondTransform);
  if(viewport.width<750)await page.touchscreen.tap(second[0],second[1]);
  else await page.mouse.click(second[0],second[1]);
  assert.equal(await page.locator('#trace-points li').count(),2);
  const fakeExistingDisplayTrace={
   sourceImage:SOURCE,viewport:[viewport.width,viewport.height],
   forwardTrace:[
    {visualBounds:[[50,60],[70,60],[70,80],[50,80]]},
    {visualBounds:[[55,65],[75,65],[75,85],[55,85]]}
   ]
  };
  await page.locator('#envelope-file').setInputFiles({
   name:'authoring-test-dom-bounds.json',mimeType:'application/json',
   buffer:Buffer.from(JSON.stringify(fakeExistingDisplayTrace))
  });
  await page.waitForFunction(()=>document.querySelector('#show-envelope').checked);
  assert.ok((await page.locator('#envelope-status').innerText()).includes('DOM 包絡'));
  assert.equal(await page.locator('#display-observations li').count(),2,
   'trace inputs and display observations remain separate lists');

  const [download]=await Promise.all([
   page.waitForEvent('download'),page.locator('#export-trace').click()
  ]);
  const downloadedPath=await download.path();
  const draft=JSON.parse(await readFile(downloadedPath,'utf8'));
  assert.equal(draft.schema,'wondervale.e03-boundary-trace-draft.v1');
  assert.deepEqual(draft.sourceArt.intrinsicSize,SOURCE);
  assert.equal(draft.sourceArt.sha256,'1a174ab8913786b7573dda0035af71725c0051e898d801b41a0d1530e731f5b1',
   'export must identify the exact current M0 artwork bytes');
  assert.deepEqual(draft.traceInputs.orderedPoints.map(point=>point.order),[1,2]);
  const exportedPoint=draft.traceInputs.orderedPoints[0].sourcePx;
  assert.ok(exportedPoint.every((value,axis)=>Math.abs(value-commonSourcePoint[axis])<=inputTolerance));
  assert.equal(draft.displayObservations.length,2);
  assert.ok(draft.displayObservations.some(observation=>observation.kind==='imported-cart-dom-envelope'));
  assert.equal(draft.traceInputs.status,'unreviewed-owner-input');
  assert.ok(draft.traceInputs.orderedPoints.every(point=>!Object.hasOwn(point,'displayObservationOrder')),
   'trace inputs must not link to a replaceable observation list');
  assert.deepEqual(errors,[]);
  results.push({viewport:[viewport.width,viewport.height],profile:viewport.name,sourcePoint:commonSourcePoint,
   sourceSize:SOURCE,artScale:transform.scale,tracePointCount:draft.traceInputs.orderedPoints.length,
   displayObservationCount:draft.displayObservations.length,errors});
  await page.locator('#boundary-mode').click();
  assert.equal(await page.locator('#boundary-panel').isVisible(),false);
  assert.equal(await page.locator('#route-step-controls').isVisible(),true);
  assert.equal(await page.evaluate(()=>localStorage.length),0,
   'leaving the aid must not touch episode saves');
  await context.close();
 }
 const regressionContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 const regressionPage=await regressionContext.newPage();
 await regressionPage.goto(`${base}/e03/route-review.html`);
 await regressionPage.locator('#plate').evaluate(image=>image.decode());
 await regressionPage.locator('#boundary-mode').click();
 await regressionPage.waitForFunction(()=>document.querySelector('#plate').getAttribute('src').includes('market-lane-m0.webp'));
 await regressionPage.locator('#plate').evaluate(image=>image.decode());
 await regressionPage.locator('#record-display').click();
 await regressionPage.locator('#display-observations li').first().waitFor();
 assert.ok((await regressionPage.locator('#display-observations li').first().innerText()).includes('390×844'));
 await tapSourcePoint(regressionPage,commonSourcePoint);
 assert.equal(await regressionPage.locator('#trace-points li').count(),1);
 await regressionPage.locator('#clear-observations').click();
 assert.equal(await regressionPage.locator('#display-observations li').count(),0);
 await regressionPage.setViewportSize({width:568,height:320});
 await regressionPage.locator('#record-display').click();
 await regressionPage.locator('#display-observations li').first().waitFor();
 assert.ok((await regressionPage.locator('#display-observations li').first().innerText()).includes('568×320'));
 const [regressionDownload]=await Promise.all([
  regressionPage.waitForEvent('download'),regressionPage.locator('#export-trace').click()
 ]);
 const regressionDraft=JSON.parse(await readFile(await regressionDownload.path(),'utf8'));
 assert.equal(regressionDraft.traceInputs.orderedPoints.length,1);
 assert.equal(regressionDraft.traceInputs.orderedPoints[0].capturedAt.profile,'portrait-390x844',
  'clearing display observations must preserve the original point capture metadata');
 assert.deepEqual(regressionDraft.traceInputs.orderedPoints[0].capturedAt.viewportPx,[390,844]);
 assert.equal(regressionDraft.displayObservations.length,1);
 assert.equal(regressionDraft.displayObservations[0].profile,'short-landscape-568x320');
 assert.ok(regressionDraft.traceInputs.orderedPoints.every(point=>!Object.hasOwn(point,'displayObservationOrder')),
  're-recorded observations must not silently inherit stale point links');
 results.push({regression:'clear-and-rerecord-at-new-viewport',pointCapture:regressionDraft.traceInputs.orderedPoints[0].capturedAt,
  currentObservation:regressionDraft.displayObservations[0].profile,staleLinks:0});
 await regressionContext.close();
 console.log(JSON.stringify({status:'PASS',results},null,2));
}finally{await browser.close();}
