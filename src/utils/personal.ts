import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card } from 'ts-fsrs';
import type { AppSettings, SrsCard, VocabularyWord } from '../types';
import { DEFAULT_WORDS } from '../data/defaultWords';
import { priorityInfo } from '../data/priority';
import { STRESS_WORDS, stressPriority } from '../data/stressWords';
import { getCookie, deleteCookie } from './cookie';
import { isRussianSpellingCorrect } from './diff';

export const SRS_STORAGE_KEY = 'vocab_srs_cards_v4';
export const SETTINGS_STORAGE_KEY = 'vocab_settings_v4';
export const FIRST_GOAL = '2027-02-01';
export const COVERAGE_GOAL = '2027-01-18';
export const ALL_STUDY_WORDS = [...DEFAULT_WORDS,...STRESS_WORDS];
const studyPriority=(w:VocabularyWord)=>w.deckId==='stress'?stressPriority(w).score:priorityInfo(w.word).score;
export const FINAL_GOAL = '2027-06-01';
const DAY = 86400000;
const MOSCOW_OFFSET = 3*3600000;
const modelTime = (d:Date) => new Date(+d+MOSCOW_OFFSET);
// Moscow is UTC+3 throughout the modern study period, with no seasonal shift.
export const dayKey = (date = new Date()) => modelTime(date).toISOString().slice(0,10);
export const daysBetween = (a:string,b:string) => Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/DAY);
export const shiftDay = (key:string,n:number) => new Date(Date.parse(key+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
export const midnight = (key:string) => new Date(key+'T00:00:00+03:00');
export const maxInterval = (key:string) => key < FIRST_GOAL || (key >= '2027-05-01' && key < FINAL_GOAL) ? 14 : 30;
const engine = (date:Date,fuzz=true) => fsrs(generatorParameters({request_retention:0.95,maximum_interval:maxInterval(dayKey(date)),enable_fuzz:fuzz,enable_short_term:false,learning_steps:[],relearning_steps:[]}));
export const personalSettings = (s:AppSettings):AppSettings => ({...s,desiredRetention:0.95,newCardsPerDay:15,dailyGoal:15,srsMode:'fsrs',showPlaceholderLength:false,showDefinitionHint:false});
export function createInitialCard(wordId:string,now=new Date()):SrsCard {
  return {id:wordId,wordId,state:'new',repetitions:0,intervalDays:0,stability:0,difficulty:0,dueDate:now.toISOString(),lapses:0,history:[],schedulerVersion:5};
}
function toFsrs(card:SrsCard,now:Date):Card {
  if(!card.lastReviewed||card.state==='new') return createEmptyCard(modelTime(now));
  return {due:modelTime(new Date(card.dueDate)),stability:card.stability,difficulty:card.difficulty,
    elapsed_days:Math.max(0,daysBetween(dayKey(new Date(card.lastReviewed)),dayKey(now))),scheduled_days:card.intervalDays,
    learning_steps:card.learningSteps??0,reps:card.history.length,lapses:card.lapses,
    state:(card.fsrsState??(card.state==='learning'?State.Learning:State.Review)) as State,last_review:modelTime(new Date(card.lastReviewed))};
}
export function firstAttempts(card?:SrsCard) {
  const byDay = new Map<string,SrsCard['history'][number]>();
  for(const h of card?.history??[]) {const d=dayKey(new Date(h.date));if(!byDay.has(d))byDay.set(d,h);}
  return [...byDay.values()];
}
export function isMastered(card?:SrsCard) {
  const attempts=firstAttempts(card);
  const lastFailure=card?.history.filter(h=>!h.isCorrect).at(-1)?.date;
  const failureDay=lastFailure?dayKey(new Date(lastFailure)):'';
  const correct=attempts.filter(h=>h.isCorrect&&dayKey(new Date(h.date))>failureDay);
  return correct.length>=3 && daysBetween(dayKey(new Date(correct[0].date)),dayKey(new Date(correct.at(-1)!.date)))>=21 && Boolean(card?.history.at(-1)?.isCorrect);
}
export function getCardCurrentRetrievability(card:SrsCard,now=new Date()) {
  if(!card.lastReviewed||card.stability<=0)return 0;
  const model=toFsrs(card,now);
  model.last_review=new Date(dayKey(new Date(card.lastReviewed))+'T00:00:00Z');
  return Math.round(engine(now).get_retrievability(model,new Date(dayKey(now)+'T00:00:00Z'),false)*100);
}
export function isDue(card:SrsCard,now=new Date()) {
  return card.state==='new'||card.intervalDays===0||dayKey(new Date(card.dueDate))<=dayKey(now);
}
export type Mode='daily'|'extra'|'dictation';
export function calculateNextReview(card:SrsCard,quality:1|2|3|4,written:string,settings?:AppSettings,now=new Date(),options?:{isCorrect?:boolean;mode?:Mode;cycle?:string;practice?:boolean}):SrsCard {
  const correct=options?.isCorrect??quality!==1;
  const grade=correct?Math.max(Rating.Hard,quality) as 2|3|4:Rating.Again;
  const mode=options?.mode??'daily';
  const early=options?.practice||(mode!=='daily'&&correct&&card.state!=='new'&&!isDue(card,now));
  const next=early?toFsrs(card,now):engine(now,settings?.enableFuzz??true).next(toFsrs(card,now),modelTime(now),grade).card;
  const interval=early?card.intervalDays:Math.max(1,Math.min(maxInterval(dayKey(now)),next.scheduled_days));
  let due=early?card.dueDate:new Date(+next.due-MOSCOW_OFFSET).toISOString();
  if(!early&&interval>0){
    const target=shiftDay(dayKey(now),interval);
    due=midnight(target).toISOString();
  }
  const result:SrsCard={...card,schedulerVersion:5,fsrsState:next.state,learningSteps:next.learning_steps,stability:next.stability,difficulty:next.difficulty,
    intervalDays:interval,dueDate:due,lastReviewed:early?card.lastReviewed:now.toISOString(),lapses:card.lapses+(correct?0:1),repetitions:correct?card.repetitions+1:0,
    state:early?card.state:next.state===State.Review?'review':'learning',
    history:[...card.history,{date:now.toISOString(),quality:grade,written,isCorrect:correct,mode,cycle:options?.cycle}]};
  if(options?.practice&&!correct){result.intervalDays=1;result.dueDate=midnight(shiftDay(dayKey(now),1)).toISOString();}
  if(result.state==='review'||result.state==='graduated')result.state=isMastered(result)?'graduated':'review';
  return result;
}
export function getIntervalPreview(card:SrsCard,quality:1|2|3|4,_settings?:AppSettings){
  const now=new Date();const result=engine(now,false).next(toFsrs(card,now),modelTime(now),quality).card;
  return result.scheduled_days>0?result.scheduled_days+' дн':Math.max(1,Math.round((+result.due-+modelTime(now))/60000))+' мин';
}
export function shuffleArray<T>(arr:T[]):T[]{
  const r=[...arr];for(let i=r.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[r[i],r[j]]=[r[j],r[i]];}return r;
}
export function getAnkiDeckStats(words:VocabularyWord[],cards:Record<string,SrsCard>,_settings?:AppSettings,now=new Date()){
  const today=dayKey(now);
  const fresh=words.filter(w=>!cards[w.id]?.history.length), active=words.filter(w=>cards[w.id]?.history.length);
  const introducedToday=active.filter(w=>dayKey(new Date(cards[w.id].history[0].date))===today).length;
  const daysToCoverage=Math.max(1,daysBetween(today,COVERAGE_GOAL)+1);
  const minimum=words[0]?.deckId==='stress'?10:15;
  const newGoal=fresh.length?Math.min(fresh.length+introducedToday,Math.max(minimum,Math.ceil((fresh.length+introducedToday)/daysToCoverage))):introducedToday;
  const newWords=shuffleArray(fresh).sort((a,b)=>studyPriority(b)-studyPriority(a)).slice(0,Math.max(0,newGoal-introducedToday));
  const due=active.filter(w=>isDue(cards[w.id],now)).sort((a,b)=>Number(dayKey(new Date(cards[b.id].dueDate))<today)-Number(dayKey(new Date(cards[a.id].dueDate))<today)||cards[b.id].lapses-cards[a.id].lapses||studyPriority(b)-studyPriority(a));
  const pending=active.filter(w=>!isDue(cards[w.id],now)&&cards[w.id].intervalDays===0);
  return {totalWords:words.length,newWordsTotal:fresh.length,introducedToday,newGoal,newDueToday:newWords.length,reviewsDueToday:due.length,
    overdueCount:due.filter(w=>dayKey(new Date(cards[w.id].dueDate))<today).length,totalDueToday:due.length+newWords.length,
    learnedCount:active.filter(w=>isMastered(cards[w.id])).length,pending:pending.length,nextPending:pending.map(w=>cards[w.id].dueDate).sort()[0],
    sessionQueue:[...due,...newWords].map(w=>w.id),dueReviewWordIds:due.map(w=>w.id),newWordIdsToday:newWords.map(w=>w.id)};
}
export function currentCycle(now=new Date()){
  const key=dayKey(now);
  return key<'2027-01-19'?'initial':key<FIRST_GOAL?'2027-01-final':key>='2027-05-15'&&key<FINAL_GOAL?'2027-05-final':key.slice(0,7);
}
export function dictationProgress(words:VocabularyWord[],cards:Record<string,SrsCard>,cycle:string){
  const tested=words.flatMap(w=>{const h=cards[w.id]?.history.find(h=>h.mode==='dictation'&&h.cycle===cycle);return h?[{id:w.id,correct:h.isCorrect}]:[];});
  const ids=new Set(tested.map(t=>t.id));
  return {tested:tested.length,correct:tested.filter(t=>t.correct).length,remaining:words.filter(w=>!ids.has(w.id))};
}
export function learningStats(words:VocabularyWord[],cards:Record<string,SrsCard>,now=new Date()){
  const today=dayKey(now),daily=new Map<string,{attempts:number;first:number;correct:number;newWords:number}>();
  const entries=words.flatMap(w=>cards[w.id]?.history?.map((h,i)=>({...h,id:w.id,firstEver:i===0}))??[]).sort((a,b)=>a.date.localeCompare(b.date));
  const seen=new Set<string>();
  for(const h of entries){const key=dayKey(new Date(h.date)),row=daily.get(key)??{attempts:0,first:0,correct:0,newWords:0};row.attempts++;if(h.firstEver)row.newWords++;if(!seen.has(key+h.id)){seen.add(key+h.id);row.first++;if(h.isCorrect)row.correct++;}daily.set(key,row);}
  const dates=[...daily.keys()].filter(k=>k<=today&&daily.get(k)!.first>=5).sort();let longest=0,streak=0,prev='';
  for(const key of dates){streak=prev&&daysBetween(prev,key)===1?streak+1:1;longest=Math.max(longest,streak);prev=key;}
  const current=prev&&daysBetween(prev,today)<=1?streak:0,recent=[...daily.entries()].filter(([k])=>daysBetween(k,today)>=0&&daysBetween(k,today)<7);
  const first=recent.reduce((n,[,r])=>n+r.first,0),correct=recent.reduce((n,[,r])=>n+r.correct,0);
  return {daily,current,longest,today:daily.get(today),todayDone:(daily.get(today)?.first??0)>=5,totalAttempts:entries.length,activeDays:[...daily.keys()].filter(k=>k<=today).length,first,correct,accuracy7:first?Math.round(correct/first*100):null};
}
export function loadSrsCards():Record<string,SrsCard>{
  try{
    const raw=localStorage.getItem(SRS_STORAGE_KEY)||getCookie(SRS_STORAGE_KEY);if(!raw)return {};
    const old=JSON.parse(raw) as Record<string,SrsCard>,migrated:Record<string,SrsCard>={};
    for(const w of ALL_STUDY_WORDS){const c=old[w.id];if(!c||!Array.isArray(c.history)||!c.history.length)continue;
      if(c.schedulerVersion===5){migrated[w.id]=c;continue;}
      let updated=createInitialCard(w.id);
      for(const h of [...c.history].sort((a,b)=>a.date.localeCompare(b.date))){const now=new Date(h.date);if(!Number.isFinite(+now))continue;
        const correct=isRussianSpellingCorrect(h.written||'',w.word)&&h.quality!==1;
        updated=calculateNextReview(updated,h.quality,h.written,{enableFuzz:false} as AppSettings,now,{isCorrect:correct});}
      migrated[w.id]=updated;
    }return migrated;
  }catch(e){console.error('Progress load failed',e);return {};}
}
export function saveSrsCards(cards:Record<string,SrsCard>){
  try{localStorage.setItem(SRS_STORAGE_KEY,JSON.stringify(cards));return true;}catch(e){console.error(e);return false;}
}
export function loadSettings(defaults:AppSettings):AppSettings{
  try{return personalSettings({...defaults,...JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY)||getCookie(SETTINGS_STORAGE_KEY)||'{}')});}catch{return personalSettings(defaults);}
}
export function saveSettings(settings:AppSettings){try{localStorage.setItem(SETTINGS_STORAGE_KEY,JSON.stringify(settings));}catch(e){console.error(e);}}
export function resetSrsStorage(){localStorage.removeItem(SRS_STORAGE_KEY);localStorage.removeItem('rudi_active_session_v2');deleteCookie(SRS_STORAGE_KEY);deleteCookie('vocab_anki_stats_v4');}
