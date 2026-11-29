import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDrill,recordDrill} from '../src/utils/session';
import {calculateNextReview,createInitialCard} from '../src/utils/personal';

test('one card repeats until two consecutive correct answers, failure resets streak',()=>{
  let s=createDrill(['a']);
  for(const correct of [false,true,false,true]){
    s=recordDrill(s,correct);assert.equal(s.completed.length,0);assert.ok(s.index+1<s.ids.length);s.index++;
  }
  s=recordDrill(s,true);
  assert.deepEqual(s.completed,['a']);assert.equal(s.index+1,s.ids.length);
});
test('unfinished cards interleave; every card requires two consecutive successes',()=>{
  let s=createDrill(['a','b','c','d']);
  s=recordDrill(s,false);assert.equal(s.ids[4],'a');s.index++;
  let guard=0;
  while(s.index<s.ids.length&&guard++<30){s=recordDrill(s,true);s.index++;}
  assert.equal(s.completed.length,4);assert.ok(Object.values(s.streaks).every(n=>n===2));
  const restored=JSON.parse(JSON.stringify(s));assert.deepEqual(restored,s);
});
test('within-session confirmations do not inflate FSRS stability',()=>{
  const now=new Date('2026-12-01T09:00:00Z');
  const first=calculateNextReview(createInitialCard('a'),3,'a',undefined,now,{isCorrect:true});
  const again=calculateNextReview(first,3,'a',undefined,new Date(+now+30000),{isCorrect:true,practice:true});
  assert.equal(again.stability,first.stability);assert.equal(again.dueDate,first.dueDate);
  assert.equal(again.history.length,2);
  const fail=calculateNextReview(again,1,'b',undefined,new Date(+now+60000),{isCorrect:false,practice:true});
  assert.equal(fail.intervalDays,1);assert.equal(fail.history.at(-1)?.isCorrect,false);
});
