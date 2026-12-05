// E03 verified sources never turn the eight later PAPER episodes into canon.
import test from 'node:test';
import assert from 'node:assert/strict';
import {paperChronicle} from '../authoring-labs/e03-e11-paper-chronicle.mjs';
import {canonicalCheckpoints} from './fixtures/season1-e03-canonical.mjs';
import {paperLoopFixture} from './fixtures/season1-e03-e11-paper.mjs';
import * as E06 from '../e06-scene/scene-model.mjs';
import {sevenSceneUpstream} from './fixtures/season1-e04-e09-paper.mjs';
import {paperGardenRevisit} from '../e11-scene/garden-revisit.mjs';
import * as E11 from '../engine/s01e11-authoring-prototype.mjs';
import {decodeLoopTransfer,encodeLoopTransfer} from '../authoring-labs/e10-e11-scene-transfer.mjs';
test('genuine E02/E03 and replayed E04-E11 yield only child-earned PAPER Chronicle',()=>{
 const {e02,e03}=canonicalCheckpoints(),fragment=paperLoopFixture();
 const result=paperChronicle(e02,e03,fragment);
 assert.equal(result.status,'e03-verified-paper-chain');
 assert.equal(result.e03Ready,true);
 assert.equal(Object.keys(result.sourceIds).sort().join(','),'garden,marker,station');
 assert.deepEqual(result.entries.map(x=>x.scene),
  ['E04','E05','E06 Current','E06 Lower','E07','E08','E09','E10','E11']);
 assert.match(result.entries[0].text,/UNKNOWN/);
 assert.match(result.entries[1].text,/MOCK/);
 assert.match(result.entries[3].text,/No planting permission/);
 assert.match(result.entries[6].text,/CLOSED/);
 assert.match(result.entries[8].text,/placed: 0/);
 for(const field of ['canonicalEvents','unlocks','historicalClaims','rights'])
  assert.deepEqual(result[field],[]);
 assert.equal(result.officialChronicle,false);
 assert.equal(result.seasonComplete,false);
 const before=JSON.stringify([e02,e03,fragment]);
 paperChronicle(e02,e03,fragment);
 assert.equal(JSON.stringify([e02,e03,fragment]),before,'projection is read-only');
});
test('E02/E03 reset or forgery cannot be reported as verified sources',()=>{
 const {e02,e03}=canonicalCheckpoints(),fragment=paperLoopFixture();
 for(const [a,b] of [[null,e03],[e02,null],[e02,{...e03,ledger:[]}],
   [{...e02,version:'forged'},e03]]){
  const v=paperChronicle(a,b,fragment);
  assert.equal(v.e03Ready,false);
  assert.equal(v.sourceIds,null);
  assert.equal(v.status,'paper-only-e03-unverified');
  assert.equal(v.entries.length,9,'valid PAPER actions remain separate from canonical reset');
 }
});
test('tampered E04/E05/E11 or partial URL cannot mint Chronicle or rights',()=>{
 const {e02,e03}=canonicalCheckpoints(),fragment=paperLoopFixture();
 const raw=JSON.parse(decodeURIComponent(fragment.slice('#paper-loop='.length)));
 for(const packet of [{...raw,e04:[]},{...raw,e05:[]},
   {...raw,e11:[{type:'grant-unlock'}]},{...raw,sourceYear:1920}]){
  const bad='#paper-loop='+encodeURIComponent(JSON.stringify(packet));
  const v=paperChronicle(e02,e03,bad);
  assert.equal(v.status,'no-valid-paper-chain');
  assert.deepEqual(v.entries,[]);
  assert.deepEqual(v.canonicalEvents,[]);
 }
 assert.equal(paperChronicle(e02,e03,'#bad').status,'no-valid-paper-chain');
});

test('E11 garden revisit visibly derives FIRST/NOW from child-earned E06 water tests',()=>{
 const e06=sevenSceneUpstream().e06;
 const v=paperGardenRevisit(e06);
 assert.equal(v.current.stage,'healthy');
 assert.equal(v.current.compared,true);
 assert.equal(v.lower.firstStage,'paper-marker');
 assert.equal(v.lower.nowStage,'paper-sprout');
 assert.equal(v.lower.trialCount,2);
 assert.equal(v.lower.compared,true);
 assert.match(v.lower.note,/PAPER sprout/);
 for(const field of ['canonicalEvents','unlocks'])assert.deepEqual(v[field],[]);
 for(const field of ['historyApproved','realGrowth','plantingPermission','actualSiteAccess'])
  assert.equal(v[field],false);
 const first=paperGardenRevisit(E06.fresh());
 assert.equal(first.current.stage,'healthy');
 assert.equal(first.lower.nowStage,'not-visited');
 const reset=E06.dispatch(e06,{scene:'nav',type:'restart'});
 assert.equal(paperGardenRevisit(reset).lower.nowStage,'not-visited');
 const forged=structuredClone(e06);forged.rights.push('planting-approved');
 assert.equal(paperGardenRevisit(forged),null);
 const forgedGrowth=structuredClone(e06);forgedGrowth.care.trials=[];
 assert.equal(paperGardenRevisit(forgedGrowth),null);
 assert.equal(paperGardenRevisit(null),null);
});

test('Alpha PAPER Chronicle derives E11 FIRST/NOW outcomes from saved, replayed trials',()=>{
 const base=decodeLoopTransfer(paperLoopFixture());
 assert.ok(base);
 let e11=E11.fresh();
 const act=action=>{e11=E11.dispatch(e11,action);};
 act({type:'place',tokenId:'access',cells:['1,1','1,2']});
 act({type:'place',tokenId:'quiet',cells:['0,1']});
 act({type:'place',tokenId:'activity',cells:['0,2']});
 act({type:'test-user',userId:'quiet_reader'});
 act({type:'test-user',userId:'activity_group'});
 assert.equal(e11.tests.quiet_reader.passed,false);
 assert.equal(e11.tests.activity_group.passed,true);
 act({type:'snapshot-trial'});
 act({type:'place',tokenId:'activity',cells:['2,1']});
 act({type:'test-user',userId:'quiet_reader'});
 act({type:'test-user',userId:'activity_group'});
 assert.equal(e11.tests.quiet_reader.passed,true);
 assert.equal(e11.tests.activity_group.passed,true);
 act({type:'snapshot-trial'});
 act({type:'compare-trials',first:'trial-1',second:'trial-2'});

 const chronicleText=forE11(base,e11);
 assert.match(chronicleText,/FIRST trial-1: quiet reader RETRY, activity group PASS/);
 assert.match(chronicleText,/NOW trial-2: quiet reader PASS, activity group PASS/);
 assert.match(chronicleText,/comparison recorded/);

 // A subsequent layout change invalidates the comparison; the Chronicle must follow replay.
 act({type:'place',tokenId:'activity',cells:['2,0']});
 assert.equal(e11.comparison,null);
 assert.match(forE11(base,e11),/comparison pending/);

 const reset=E11.dispatch(e11,{type:'reset'});
 assert.match(forE11(base,reset),/No child-tested FIRST\/NOW comparison yet/);
});

function forE11(base,e11){
 const fragment=encodeLoopTransfer(base.e10,e11,base.upstream);
 assert.ok(fragment);
 const result=paperChronicle(null,null,fragment);
 return result.entries.find(entry=>entry.scene==='E11').text;
}
