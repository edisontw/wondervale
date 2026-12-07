// Runtime/legacy import compatibility for the shared E04/E05 PAPER reducers.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as RuntimeMemories from '../engine/arc1-memory-station-handoff-model.mjs';
import * as LegacyMemories from '../authoring-labs/arc1-memory-station-handoff-model.mjs';
import * as RuntimeStation from '../engine/station-story-model.mjs';
import * as LegacyStation from '../authoring-labs/station-story-model.mjs';

test('runtime reducers and legacy authoring paths share the same implementations',()=>{
 for(const [runtime,legacy] of [[RuntimeMemories,LegacyMemories],[RuntimeStation,LegacyStation]]){
  assert.deepEqual(Object.keys(runtime).sort(),Object.keys(legacy).sort());
  for(const name of Object.keys(runtime))assert.equal(legacy[name],runtime[name],name);
 }
});

test('E04 keeps two distinct undated memories in noncanonical PAPER state',()=>{
 let state=RuntimeMemories.fresh();
 for(const action of [
  {scene:'e04',action:{type:'inspect',which:'station'}},
  {scene:'e04',action:{type:'inspect',which:'garden'}},
  {scene:'e04',action:{type:'place',which:'station',slot:'unknown'}},
  {scene:'e04',action:{type:'place',which:'garden',slot:'unknown'}},
  {scene:'e04',action:{type:'compare'}},
  {scene:'e04',action:{type:'finish-paper'}}
 ]){
  assert.equal(RuntimeMemories.can(state,action),true,JSON.stringify(action));
  state=RuntimeMemories.dispatch(state,action);
 }
 const view=RuntimeMemories.view(state);
 const [station,garden]=[view.memoryCards.station,view.memoryCards.garden];
 assert.notEqual(station.sourceId,garden.sourceId);
 assert.notEqual(station.event,garden.event);
 assert.notEqual(station.text,garden.text);
 assert.equal(view.sourceDates,'UNKNOWN');
 assert.equal(view.e04CanonicalComplete,false);
 assert.equal(view.e05ProductionUnlocked,false);
 assert.deepEqual(view.canonicalEvents,[]);
 assert.deepEqual(view.unlocks,[]);
});
