import {test} from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_WORDS as words } from '../src/data/defaultWords';
import { priorityInfo } from '../src/data/priority';
import {STRESS_WORDS,stressPriority,stressMarked,stressDisplay,checkStress,VOWEL} from '../src/data/stressWords';
import { calculateNextReview, createInitialCard, currentCycle, dayKey, dictationProgress, getAnkiDeckStats, isDue, isMastered, learningStats, midnight, shiftDay, loadSrsCards, SRS_STORAGE_KEY } from '../src/utils/personal';
import type { SrsCard } from '../src/types';

const at=(date:string)=>new Date(date+'+03:00');
const word=words.find(w=>w.word==='винегрет')!;
const answer=(c:SrsCard,correct:boolean,when:Date,mode:'daily'|'extra'|'dictation'='daily',cycle?:string)=>calculateNextReview(c,correct?3:1,correct?'винегрет':'венегрет',undefined,when,{isCorrect:correct,mode,cycle});

test('756 distinct words, highest priority in first intake',()=>{
  assert.equal(words.length,756);assert.equal(new Set(words.map(w=>w.word)).size,756);
  const stats=getAnkiDeckStats(words,{},undefined,at('2026-11-29T12:00:00'));
  assert.equal(stats.newDueToday,15);
  assert.ok(stats.newWordIdsToday.includes(word.id));
  assert.equal(priorityInfo('винегрет').taskCount,3);
});

test('day and quota change immediately at midnight Moscow',()=>{
  const late=at('2026-11-29T23:59:00'),next=at('2026-11-30T00:00:00');
  const cards:Record<string,SrsCard>={};
  for(const id of getAnkiDeckStats(words,cards,undefined,late).newWordIdsToday)cards[id]=answer(createInitialCard(id,late),true,late);
  assert.equal(dayKey(late),'2026-11-29');assert.equal(dayKey(next),'2026-11-30');
  assert.equal(getAnkiDeckStats(words,cards,undefined,late).newDueToday,0);
  assert.equal(getAnkiDeckStats(words,cards,undefined,next).newDueToday,15);
  const c=Object.values(cards)[0];
  assert.ok(c.intervalDays>0);
  const due=midnight(dayKey(new Date(c.dueDate)));
  assert.equal(c.dueDate,due.toISOString());assert.equal(isDue(c,new Date(+due-1)),false);assert.equal(isDue(c,due),true);
});

test('wrong input is always Again even if graded Easy; short retry is 10 min',()=>{
  const now=at('2027-01-01T23:55:00');
  const c=calculateNextReview(createInitialCard(word.id,now),4,'венегрет',undefined,now,{isCorrect:false});
  assert.equal(c.history[0].quality,1);assert.equal(c.history[0].isCorrect,false);
  assert.equal(c.intervalDays,0);assert.equal(isDue(c,new Date(+now+9*60000)),false);assert.equal(isDue(c,new Date(+now+10*60000)),true);
  assert.equal(getAnkiDeckStats(words,{[word.id]:c},undefined,at('2027-01-02T00:00:00')).newDueToday,45);
});

test('extra correct practice never pushes a future review',()=>{
  const now=at('2026-12-01T12:00:00'),c=answer(createInitialCard(word.id,now),true,now);
  const extra=answer(c,true,new Date(+now+1000),'extra');
  assert.equal(extra.dueDate,c.dueDate);assert.equal(extra.lastReviewed,c.lastReviewed);
  assert.equal(extra.history.length,2);
  const fail=answer(extra,false,new Date(+now+2000),'extra');
  assert.equal(fail.history.at(-1)?.quality,1);assert.equal(fail.intervalDays,0);
});

test('mastery requires separate correct days and resets after error',()=>{
  let c=createInitialCard(word.id);
  for(const day of ['2026-12-01','2026-12-05','2026-12-22'])c=answer(c,true,at(day+'T12:00:00'));
  assert.equal(isMastered(c),true);
  c=answer(c,false,at('2026-12-22T12:01:00'),'extra');
  c=answer(c,true,at('2026-12-22T12:12:00'));
  assert.equal(isMastered(c),false);
});

test('streak, accuracy and dictation count first attempts only',()=>{
  let c=createInitialCard(word.id);
  c=answer(c,false,at('2027-01-19T12:00:00'),'dictation','2027-01-final');
  c=answer(c,true,at('2027-01-19T12:12:00'),'dictation','2027-01-final');
  c=answer(c,true,at('2027-01-20T12:00:00'));
  const cards:Record<string,SrsCard>={[word.id]:c};
  for(const w of words.filter(w=>w.id!==word.id).slice(0,4)){
    let a=createInitialCard(w.id);a=answer(a,true,at('2027-01-19T12:00:00'));a=answer(a,true,at('2027-01-20T12:00:00'));cards[w.id]=a;
  }
  const s=learningStats(words,cards,at('2027-01-21T12:00:00'));
  assert.equal(s.current,2);assert.equal(s.todayDone,false);assert.equal(s.accuracy7,90);
  assert.equal(learningStats(words,cards,at('2027-01-22T00:00:00')).current,0);
  const p=dictationProgress(words,cards,'2027-01-final');
  assert.equal(p.tested,1);assert.equal(p.correct,0);assert.equal(p.remaining.length,755);
  assert.equal(currentCycle(at('2027-05-15T00:00:00')),'2027-05-final');
  assert.equal(currentCycle(at('2027-06-01T00:00:00')),'2027-06');
});

test('plan reaches full coverage by January 18 and retains capped intervals through June',()=>{
  const cards:Record<string,SrsCard>={};
  let peak=0,total=0;
  for(let d=0;d<215;d++){
    const key=shiftDay('2026-11-29',d),now=at(key+'T12:00:00');
    const stats=getAnkiDeckStats(words,cards,undefined,now);
    peak=Math.max(peak,stats.totalDueToday);total+=stats.totalDueToday;
    for(const id of stats.sessionQueue){
      const c=cards[id]??createInitialCard(id,now);cards[id]=answer(c,true,now);
      assert.ok(cards[id].intervalDays<=30);
    }
    if(key==='2027-01-18')assert.equal(Object.keys(cards).length,756);
    if(key==='2027-02-01')assert.equal(Object.keys(cards).length,756);
  }
  assert.equal(Object.keys(cards).length,756);
  assert.ok(peak<200,'normal forecast must not create a 756-word deadline spike');
  console.log('Simulation: all Good, 215 days, total reviews:',total,'peak/day:',peak);
});

test('v4 progress migrates with original IDs and checks actual written spelling',()=>{
  const c=createInitialCard(word.id);
  delete c.schedulerVersion;
  c.history=[
    {date:at('2026-11-20T12:00:00').toISOString(),quality:4,written:'венегрет',isCorrect:true},
    {date:at('2026-11-21T12:00:00').toISOString(),quality:2,written:'винегрет',isCorrect:false},
  ];
  const prev=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>key===SRS_STORAGE_KEY?JSON.stringify({[word.id]:c}):null}});
  try{const migrated=loadSrsCards()[word.id];assert.equal(migrated.schedulerVersion,5);assert.equal(migrated.history.length,2);assert.equal(migrated.history[0].quality,1);assert.equal(migrated.history[1].isCorrect,true);}
  finally{if(prev)Object.defineProperty(globalThis,'localStorage',prev);else Reflect.deleteProperty(globalThis,'localStorage');}
});

test('stress list has 280 exact distinct cards and valid stress positions',()=>{
  assert.equal(STRESS_WORDS.length,280);assert.equal(new Set(STRESS_WORDS.map(w=>w.id)).size,280);
  for(const w of STRESS_WORDS){assert.ok(VOWEL.test(w.word[w.stressIndex!]));assert.equal(w.id,'stress:'+stressMarked(w));assert.ok(Array.from(w.word).filter(c=>VOWEL.test(c)).length>1);}
  const homographs=STRESS_WORDS.filter(w=>w.word==='отзыв');
  assert.equal(homographs.length,2);assert.notEqual(homographs[0].stressIndex,homographs[1].stressIndex);
  assert.ok(homographs.every(w=>!!w.definition));
  const beet=STRESS_WORDS.find(w=>w.word==='свёкла')!;
  assert.equal(stressDisplay(beet),'свекла');assert.equal(checkStress(beet,2),true);assert.equal(checkStress(beet,5),false);
  assert.ok(!STRESS_WORDS.some(w=>['нарост','донельзя','кормящий','соврала','сорит','подняв'].includes(w.word)));
});

test('stress has own daily quota, midnight rollover and priority',()=>{
  const now=at('2026-11-29T23:59:00'),tomorrow=at('2026-11-30T00:00:00');
  const s=getAnkiDeckStats(STRESS_WORDS,{},undefined,now);
  assert.equal(s.newDueToday,6);assert.ok(s.sessionQueue.includes('stress:слИвовый'));
  assert.equal(stressPriority(STRESS_WORDS.find(w=>w.word==='донизу')!).taskCount,7);
  const cards:Record<string,SrsCard>={};
  for(const id of s.sessionQueue)cards[id]=answer(createInitialCard(id,now),true,now);
  assert.equal(getAnkiDeckStats(STRESS_WORDS,cards,undefined,now).newDueToday,0);
  assert.equal(getAnkiDeckStats(STRESS_WORDS,cards,undefined,tomorrow).newDueToday,6);
  assert.equal(getAnkiDeckStats(words,cards,undefined,now).newDueToday,15);
});

test('stress error, independent control, persistence and combined streak',()=>{
  const w=STRESS_WORDS.find(w=>w.word==='каталог')!, now=at('2026-11-29T12:00:00');
  const wrong=calculateNextReview(createInitialCard(w.id,now),1,'1',undefined,now,{isCorrect:checkStress(w,1),mode:'dictation',cycle:'initial'});
  assert.equal(wrong.history[0].isCorrect,false);assert.equal(wrong.intervalDays,0);
  assert.ok(!isDue(wrong,new Date(+now+9*60000)));assert.ok(isDue(wrong,new Date(+now+10*60000)));
  const cards:Record<string,SrsCard>={[w.id]:wrong};
  for(const x of STRESS_WORDS.filter(x=>x.id!==w.id).slice(0,4))cards[x.id]=answer(createInitialCard(x.id,now),true,now);
  assert.equal(learningStats([...words,...STRESS_WORDS],cards,now).current,1);
  assert.equal(dictationProgress(STRESS_WORDS,cards,'initial').tested,1);
  assert.equal(dictationProgress(words,cards,'initial').tested,0);
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>key===SRS_STORAGE_KEY?JSON.stringify(cards):null}});
  try{assert.equal(loadSrsCards()[w.id].history[0].written,'1');}finally{if(old)Object.defineProperty(globalThis,'localStorage',old);else Reflect.deleteProperty(globalThis,'localStorage');}
});

test('six new stress cards a day cover the list before January 18',()=>{
  const cards:Record<string,SrsCard>={};
  for(let d=0;d<51;d++){
    const now=at(shiftDay('2026-11-29',d)+'T12:00:00');
    for(const id of getAnkiDeckStats(STRESS_WORDS,cards,undefined,now).sessionQueue)cards[id]=answer(cards[id]??createInitialCard(id,now),true,now);
  }
  assert.equal(Object.keys(cards).length,280);
});
