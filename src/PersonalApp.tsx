import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Zap, Home, Target, ChartNoAxesColumn, Settings, Moon, Sun, ArrowLeft, Volume2, Check, X, Play, Trophy, AlertTriangle, Download, Upload, ChevronRight } from 'lucide-react';
import { DEFAULT_WORDS as words } from './data/defaultWords';
import { priorityInfo, contexts } from './data/priority';
import { STRESS_WORDS, VOWEL, stressMarked, stressDisplay, checkStress, stressPriority } from './data/stressWords';
import type { AppSettings, SrsCard, VocabularyWord } from './types';
import { KeyboardInputBox } from './components/KeyboardInputBox';
import {createDrill,recordDrill,finishToday,resumeRounds,SESSION_KEY,type Drill} from './utils/session';
import { pronounceRussianWord, getRussianWebVoices, stopSpeaking, playSoundEffect, speechMessage } from './utils/audio';
import { calculateCharDiff, isRussianSpellingCorrect } from './utils/diff';
import { calculateNextReview, createInitialCard, currentCycle, dayKey, daysBetween, dictationProgress, FIRST_GOAL, FINAL_GOAL, ALL_STUDY_WORDS, getAnkiDeckStats, getCardCurrentRetrievability, isMastered, learningStats, loadSettings, loadSrsCards, personalSettings, resetSrsStorage, saveSettings, saveSrsCards, shuffleArray, shiftDay, type Mode, SRS_STORAGE_KEY, SETTINGS_STORAGE_KEY } from './utils/personal';

const defaults: AppSettings = {
  autoPlayAudio:true,speechRate:0.9,selectedWebVoice:'',showPlaceholderLength:false,showDefinitionHint:false,soundEffects:true,
  dailyGoal:15,newCardsPerDay:15,desiredRetention:0.95,enableFuzz:true,srsMode:'fsrs',theme:'paper',
};
const byId = new Map(ALL_STUDY_WORDS.map(w=>[w.id,w]));
const stressWords=STRESS_WORDS;
const percent=(n:number,d:number)=>d?Math.round(n/d*100):0;
const dateLabel=(key:string)=>new Date(key+'T12:00:00+03:00').toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'Europe/Moscow'});
const primary='rudi-button';
const secondary='rudi-secondary';
const panel='rudi-panel';
const muted='rudi-muted';
const mascotStudy='./mascot/study.webp',mascotSuccess='./mascot/success.webp';
type Session=Drill&{mode:Mode;deck:'spelling'|'stress';cycle?:string;day:string;complete?:boolean;bonus?:boolean;nextStress?:string[]};
type Result={written:string;correct:boolean;next:SrsCard;beforeCard?:SrsCard;beforeSession?:Session};

function Metric({label,value,sub}:{label:string;value:React.ReactNode;sub?:string}){
  return <div className="rudi-stat"><p className="text-xs">{label}</p><div className="text-2xl font-extrabold tabular-nums">{value}</div>{sub&&<p className="text-xs">{sub}</p>}</div>;
}
function Progress({value,total}:{value:number;total:number}){
  return <div role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={total} className="rudi-progress"><div style={{width:percent(value,total)+'%'}}/></div>;
}
function DeckCard({title,icon,stats,seen,limit,onStart}:{title:string;icon:React.ReactNode;stats:ReturnType<typeof getAnkiDeckStats>;seen:number;limit:number;onStart:()=>void}){
  const done=stats.totalDueToday===0&&stats.pending===0;
  return <section className="rudi-deck">
    <div className="rudi-deck-top"><span className="rudi-deck-icon">{icon}</span><div className="min-w-0"><h2 className="rudi-deck-title">{title}</h2><span className="rudi-chip">{done?'✓ План выполнен':stats.newDueToday+' новых · '+stats.reviewsDueToday+' повторов'}</span></div></div>
    <div className="rudi-progress-label"><span>{seen} / {stats.totalWords}</span><span>{percent(seen,stats.totalWords)}%</span></div>
    <Progress value={seen} total={stats.totalWords}/>
    <button className={primary+' w-full'} disabled={!stats.totalDueToday} onClick={onStart}>{stats.totalDueToday?'Начать тренировку':done?'Выполнено!':'Продолжить'}{stats.totalDueToday>0&&<Play size={17} fill="currentColor"/>}</button>
    {stats.pending>0&&<p className="rudi-muted text-xs">{stats.pending} коротких повторений · с {new Date(stats.nextPending).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'})} МСК</p>}
    {stats.overdueCount>0&&<p className="rudi-muted text-xs">Просрочено: {stats.overdueCount}</p>}
  </section>;
}
function Modal({title,children,onClose}:{title:string;children:React.ReactNode;onClose:()=>void}){
  useEffect(()=>{const previous=document.body.style.overflow;document.body.style.overflow='hidden';const close=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};window.addEventListener('keydown',close);return()=>{document.body.style.overflow=previous;window.removeEventListener('keydown',close);};},[onClose]);
  return <div className="rudi-modal-backdrop" onClick={onClose}><section role="dialog" aria-modal="true" aria-label={title} onClick={e=>e.stopPropagation()} className="rudi-modal"><div className="flex justify-between items-center mb-5"><h2 className="text-2xl font-black">{title}</h2><button aria-label="Закрыть" onClick={onClose} className="rudi-icon-button"><X/></button></div>{children}</section></div>;
}
function WritingCard({word,settings,result,onSubmit,onNext,onTypo,onExcellent,index,total,mode}:{word:VocabularyWord;settings:AppSettings;result:Result|null;onSubmit:(s:string)=>void;onNext:()=>void;onTypo:(s:string)=>void;onExcellent:()=>void;index:number;total:number;mode:Mode}){
  const [input,setInput]=useState('');
  const [playing,setPlaying]=useState(false);
  const locked=useRef(false);
  const [audioMessage,setAudioMessage]=useState('');
  const context=contexts[word.word];
  const speak=async(rate=settings.speechRate)=>{
    setPlaying(true);
    setAudioMessage('');
    const playback=await pronounceRussianWord(context||word.word,rate,settings.selectedWebVoice);
    setAudioMessage(speechMessage(playback));
    setPlaying(false);
  };
  useEffect(()=>{ if(settings.autoPlayAudio){const t=window.setTimeout(()=>void speak(),150);return()=>{clearTimeout(t);stopSpeaking();};} return()=>stopSpeaking(); },[word.id]);
  useEffect(()=>{if(!result)return;const listener=(e:KeyboardEvent)=>{if(e.key==='Enter'){e.preventDefault();onNext();}};window.addEventListener('keydown',listener);return()=>window.removeEventListener('keydown',listener);},[result,onNext]);
  const submit=(s:string)=>{if(locked.current)return;locked.current=true;onSubmit(s);};
  // Display only what the learner typed; the correct form is revealed after it is recorded.
  return <section className="rudi-exercise">
    <div className="flex justify-between text-xs font-extrabold rudi-muted"><span>{mode==='dictation'?'Контрольный диктант':mode==='extra'?'Дополнительная практика':'Ежедневная тренировка'}</span><span>{index+1} / {total}</span></div>
    <Progress value={index+(result?1:0)} total={total}/>
    <div className="rudi-exercise-label"><span className="rudi-deck-icon"><BookOpen size={23}/></span> Словарные слова</div>
    {!result?<><div className="rudi-prompt"><h2>Запиши услышанное слово</h2><button onClick={()=>void speak()} disabled={playing} aria-label="Прослушать слово" className="rudi-speaker"><Volume2 size={49}/></button><button className="rudi-link" onClick={()=>void speak(0.7)}>Медленнее · 0,7×</button>{context&&<p className={muted+' text-center'}>Запиши главное словарное слово из фразы.</p>}</div>
    {audioMessage&&<p role="status" className={muted+' text-center'}>{audioMessage}</p>}
    <KeyboardInputBox value={input} onChange={setInput} onSubmit={()=>{if(input.trim())submit(input);}} theme={settings.theme==='dark'?'dark':'paper'}/>
    <div className="rudi-action-row"><button className={primary} disabled={!input.trim()} onClick={()=>submit(input)}>Проверить</button>
    <button className="rudi-link" onClick={()=>submit('')}>Не знаю / пропустить</button></div></>:<>
    {result.correct&&<img className="rudi-success-mascot" src={mascotSuccess} alt="" />}
    <div className={'rudi-feedback '+(result.correct?'':'is-wrong')}>
      <p className="flex justify-center items-center gap-2 font-black text-xl">{result.correct?<Check/>:<X/>}{result.correct?'Правильно!':'Ошибка записана'}</p>
      <p className="text-3xl sm:text-4xl font-bold mt-3 break-words">{word.word}</p>
      {word.difficultLetters&&<p className="text-sm mt-2">{word.difficultLetters}</p>}
    </div>
    {!result.correct&&<div className="text-center"><p className={muted}>Твой ответ: {result.written||'—'}</p><div className="flex flex-wrap justify-center gap-1 mt-2">{calculateCharDiff(result.written,word.word).map((c,i)=><span key={i} className={'rounded px-1.5 py-1 font-mono text-lg '+(c.status==='correct'?'bg-emerald-100 text-emerald-800':'bg-rose-100 text-rose-800')}>{c.char}</span>)}</div><p className={muted+' mt-3'}>Посмотри на правильное написание. Повторим в этой сессии.</p></div>}
    {!result.correct&&result.beforeSession&&<button className={secondary} onClick={()=>onTypo(word.word)}>Я написал правильно — это опечатка</button>}
    <p className={muted+' text-center'}>Слово закроется после двух правильных ответов подряд.</p>
    <div className="rudi-action-row">{result.correct&&<button className={secondary} onClick={onExcellent}>Знаю отлично — больше не повторять сегодня</button>}<button className={primary} autoFocus onClick={onNext}>Дальше <ChevronRight size={20}/></button></div>
    </>}
  </section>;
}

export function StressCard({word,settings,result,onSubmit,onNext,onExcellent,index,total,mode}:{word:VocabularyWord;settings:AppSettings;result:Result|null;onSubmit:(s:string)=>void;onNext:()=>void;onExcellent?:()=>void;index:number;total:number;mode:Mode}){
  const lock=useRef(false);
  const [audioMessage,setAudioMessage]=useState('');
  const selected=result&&result.written!==''?Number(result.written):-1;
  const letters=Array.from(result?word.word:stressDisplay(word));
  const columns=letters.length<=8?letters.length:Math.ceil(letters.length/Math.ceil(letters.length/8));
  const smallColumns=letters.length<=7?letters.length:Math.ceil(letters.length/Math.ceil(letters.length/7));
  const choose=(i:number)=>{if(lock.current||result)return;lock.current=true;onSubmit(String(i));};
  const speak=async()=>{setAudioMessage('');const playback=await pronounceRussianWord(word.id==='stress:Отзыв'?'Отзыв о книге.':word.id==='stress:отзЫв'?'Отзыв посла из страны.':word.word,settings.speechRate,settings.selectedWebVoice);setAudioMessage(speechMessage(playback));};
  useEffect(()=>()=>stopSpeaking(),[]);
  useEffect(()=>{
    const listener=(e:KeyboardEvent)=>{if(e.key==='Enter'&&result&&!e.repeat){e.preventDefault();onNext();}};
    window.addEventListener('keydown',listener);return()=>window.removeEventListener('keydown',listener);
  },[result,onNext]);
  return <section className="rudi-exercise">
    <div className="flex justify-between text-xs font-extrabold rudi-muted"><span>{mode==='dictation'?'Контроль ударений':mode==='extra'?'Практика':'Ежедневная тренировка'}</span><span>{index+1} / {total}</span></div>
    <Progress value={index+(result?1:0)} total={total}/>
    <div className="rudi-exercise-label"><span className="rudi-deck-icon"><Zap size={23}/></span> Ударения</div>
    <div className="text-center py-5 space-y-2"><h2>Выбери ударную гласную</h2>{word.definition&&<p className={muted}>Значение: {word.definition}</p>}</div>
    <div className="rudi-letter-grid" aria-label="Буквы слова" style={{'--rudi-cols':columns,'--rudi-cols-small':smallColumns} as React.CSSProperties}>{letters.map((letter,i)=>{
      const correct=result&&i===word.stressIndex, wrong=result&&i===selected&&!correct;
      return <button key={i} type="button" aria-label={letter+', буква '+(i+1)} disabled={Boolean(result)||!VOWEL.test(letter)} onClick={()=>choose(i)} className={'rudi-letter-tile '+(correct?'is-correct':wrong?'is-wrong':VOWEL.test(letter)?'is-vowel':'')}>{correct?letter.toUpperCase():letter}</button>;
    })}</div>
    {!result?<div className="rudi-action-row"><p className={muted+' text-center'}>Нажми на нужную букву. Ё до ответа показана как Е.</p><button className="rudi-link" onClick={()=>{if(!lock.current){lock.current=true;onSubmit('');}}}>Не знаю / пропустить</button></div>:<>
      {result.correct&&<img className="rudi-success-mascot" src={mascotSuccess} alt="" />}
      <div className={'rudi-feedback '+(result.correct?'':'is-wrong')}><p className="flex justify-center items-center gap-2 font-black text-xl">{result.correct?<Check/>:<X/>}{result.correct?'Правильно!':'Запомни правильный ответ'}</p><p className="font-black text-2xl mt-1">{stressMarked(word)}</p><p className="text-sm">{result.correct?'Ответ сохранён':'Ошибка сохранена · повторим в этой сессии'}</p></div>
      {audioMessage&&<p role="status" className={muted+' text-center'}>{audioMessage}</p>}
      <div className="rudi-action-row"><button className="rudi-link flex justify-center items-center gap-2" onClick={()=>void speak()}><Volume2 size={18}/> Прослушать произношение</button>
      {result.correct&&onExcellent&&<button className={secondary} onClick={onExcellent}>Знаю отлично — больше не повторять сегодня</button>}<button className={primary} autoFocus onClick={onNext}>Дальше <ChevronRight size={20}/></button></div>
    </>}
  </section>;
}

export default function PersonalApp(){
  const [cards,setCards]=useState(loadSrsCards);
  const [settings,setSettings]=useState(()=>loadSettings(defaults));
  const [now,setNow]=useState(()=>new Date());
  const [session,setSession]=useState<Session|null>(null);
  const [result,setResult]=useState<Result|null>(null);
  const [modal,setModal]=useState<'stats'|'settings'|null>(null);
  const [notice,setNotice]=useState('');
  const [voices,setVoices]=useState<SpeechSynthesisVoice[]>([]);
  const [voiceTest,setVoiceTest]=useState('');
  const [search,setSearch]=useState('');
  const submitGuard=useRef(false);
  const inputFile=useRef<HTMLInputElement>(null);
  const dark=settings.theme==='dark';
  const today=dayKey(now);
  const stats=useMemo(()=>getAnkiDeckStats(words,cards,settings,now),[cards,settings,now]);
  const stressStats=useMemo(()=>getAnkiDeckStats(stressWords,cards,settings,now),[cards,settings,now]);
  const activity=useMemo(()=>learningStats(ALL_STUDY_WORDS,cards,now),[cards,now]);
  const spellingActivity=useMemo(()=>learningStats(words,cards,now),[cards,now]);
  const stressActivity=useMemo(()=>learningStats(stressWords,cards,now),[cards,now]);
  const eligible=today<'2027-01-19'?words.filter(w=>cards[w.id]?.history.length):words;
  const cycle=currentCycle(now);
  const control=useMemo(()=>dictationProgress(eligible,cards,cycle),[cards,cycle,eligible.length]);
  const firstControl=dictationProgress(words,cards,'2027-01-final');
  const juneControl=dictationProgress(words,cards,'2027-05-final');
  const stressEligible=today<'2027-01-19'?stressWords.filter(w=>cards[w.id]?.history.length):stressWords;
  const stressControl=dictationProgress(stressEligible,cards,cycle);
  const stressFirst=dictationProgress(stressWords,cards,'2027-01-final'),stressJune=dictationProgress(stressWords,cards,'2027-05-final');
  const goal=today<FIRST_GOAL?FIRST_GOAL:today<FINAL_GOAL?FINAL_GOAL:null;
  const deadline=cycle==='2027-01-final'?FIRST_GOAL:cycle==='2027-05-final'?FINAL_GOAL:shiftDay(today.slice(0,7)+'-01',0);
  const monthlyEnd=()=>{const [y,m]=today.split('-').map(Number);return new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);};
  const controlBatch=Math.min(control.remaining.length, Math.max(30,Math.ceil(control.remaining.length/Math.max(1,daysBetween(today,cycle.endsWith('-final')?deadline:monthlyEnd())))));
  const stressControlBatch=Math.min(stressControl.remaining.length,Math.max(12,Math.ceil(stressControl.remaining.length/Math.max(1,daysBetween(today,cycle.endsWith('-final')?deadline:monthlyEnd())))));
  const difficult=useMemo(()=>words.filter(w=>cards[w.id]?.history.some(h=>!h.isCorrect)).sort((a,b)=>Number(!cards[b.id].history.at(-1)?.isCorrect)-Number(!cards[a.id].history.at(-1)?.isCorrect)||cards[b.id].lapses-cards[a.id].lapses||priorityInfo(b.word).score-priorityInfo(a.word).score),[cards]);
  const priorityWords=useMemo(()=>words.filter(w=>priorityInfo(w.word).tier==='Высокий'),[]);
  const stressDifficult=useMemo(()=>stressWords.filter(w=>cards[w.id]?.history.some(h=>!h.isCorrect)).sort((a,b)=>Number(!cards[b.id].history.at(-1)?.isCorrect)-Number(!cards[a.id].history.at(-1)?.isCorrect)||cards[b.id].lapses-cards[a.id].lapses||stressPriority(b).score-stressPriority(a).score),[cards]);
  const stressHigh=useMemo(()=>stressWords.filter(w=>stressPriority(w).tier==='Высокий').sort((a,b)=>stressPriority(b).score-stressPriority(a).score),[]);
  const future=Array.from({length:7},(_,i)=>{const key=shiftDay(today,i+1);return {key,count:ALL_STUDY_WORDS.filter(w=>cards[w.id]?.dueDate&&dayKey(new Date(cards[w.id].dueDate))===key).length};});
  useEffect(()=>{
    const update=()=>setNow(new Date());const handle=setInterval(update,1000*15);
    window.addEventListener('focus',update);document.addEventListener('visibilitychange',update);
    return()=>{clearInterval(handle);window.removeEventListener('focus',update);document.removeEventListener('visibilitychange',update);};
  },[]);
  useEffect(()=>{document.documentElement.classList.toggle('dark',dark);},[dark]);
  useEffect(()=>{const update=()=>setVoices(getRussianWebVoices());update();window.speechSynthesis?.addEventListener('voiceschanged',update);return()=>window.speechSynthesis?.removeEventListener('voiceschanged',update);},[]);
  const updateSettings=(patch:Partial<AppSettings>)=>{const s=personalSettings({...settings,...patch});setSettings(s);saveSettings(s);};
  useEffect(()=>{if(!session)return;try{if(session.complete)localStorage.removeItem(SESSION_KEY);else localStorage.setItem(SESSION_KEY,JSON.stringify({session,result}));}catch{setNotice('Не удалось сохранить сессию.');}},[session,result]);
  const start=(mode:Mode,ids:string[],cycleId?:string,bonus=false,nextStress?:string[])=>{
    try{const raw=localStorage.getItem(SESSION_KEY);if(raw){const saved=JSON.parse(raw);if(saved.session?.ids?.length&&!saved.session.complete){setSession(resumeRounds(saved.session,!!saved.result));if(saved.result?.beforeSession)saved.result.beforeSession=resumeRounds(saved.result.beforeSession,false);setResult(saved.result);submitGuard.current=!!saved.result;setModal(null);window.scrollTo(0,0);return;}}}catch{}
    if(!ids.length)return;stopSpeaking();submitGuard.current=false;setResult(null);setNotice('');setSession({...createDrill(ids),mode,deck:byId.get(ids[0])?.deckId==='stress'?'stress':'spelling',cycle:cycleId,day:dayKey(),bonus,nextStress});setModal(null);window.scrollTo(0,0);
  };
  const dailyStart=()=>{const fresh=getAnkiDeckStats(words,cards,settings,new Date());start('daily',fresh.sessionQueue);};
  const stressStart=()=>{const fresh=getAnkiDeckStats(stressWords,cards,settings,new Date());start('daily',fresh.sessionQueue);};
  const bonusStart=()=>{
    const pick=(list:VocabularyWord[],n:number)=>shuffleArray(list.filter(w=>!cards[w.id]?.history.length)).sort((a,b)=>(b.deckId==='stress'?stressPriority(b).score:priorityInfo(b.word).score)-(a.deckId==='stress'?stressPriority(a).score:priorityInfo(a.word).score)).slice(0,n).map(w=>w.id);
    const spelling=pick(words,15),stress=pick(stressWords,10);
    start('daily',spelling.length?spelling:stress,undefined,true,spelling.length?stress:undefined);
  };
  const extraStart=(deck:'spelling'|'stress'='spelling')=>{
    const pool=(deck==='stress'?stressWords:words).filter(w=>cards[w.id]?.history.length);
    const random=shuffleArray(pool).map(w=>({w,r:getCardCurrentRetrievability(cards[w.id])})).sort((a,b)=>a.r-b.r).map(x=>x.w);
    start('extra',random.slice(0,10).map(w=>w.id));
  };
  const testStart=()=>start('dictation',shuffleArray(control.remaining).slice(0,controlBatch).map(w=>w.id),cycle);
  const stressTestStart=()=>start('dictation',shuffleArray(stressControl.remaining).slice(0,stressControlBatch).map(w=>w.id),cycle);
  const answer=(written:string)=>{
    if(!session||result||submitGuard.current)return;
    const word=byId.get(session.ids[session.index])!;submitGuard.current=true;
    const time=new Date(),correct=word.deckId==='stress'?written!==''&&checkStress(word,Number(written)):isRussianSpellingCorrect(written,word.word);
    const practice=session.ids.slice(0,session.index).includes(word.id);
    const beforeCard=cards[word.id]||createInitialCard(word.id,time);
    const next=calculateNextReview(beforeCard,correct?3:1,written,settings,time,{isCorrect:correct,mode:session.mode,cycle:session.cycle,practice});
    const updated={...cards,[word.id]:next};setCards(updated);
    if(!saveSrsCards(updated))setNotice('Не удалось записать прогресс на диск. Скачай резервную копию в настройках!');
    setSession(s=>s?recordDrill(s,correct) as Session:s);setResult({written,correct,next,beforeCard,beforeSession:session});setNow(time);
    if(settings.soundEffects)playSoundEffect(correct?'success':'error');
  };
  const advanceSession=(s:Session)=>{
    if(s.index+1>=s.ids.length){localStorage.removeItem(SESSION_KEY);setSession({...s,complete:true});setResult(null);return;}
    submitGuard.current=false;setResult(null);setSession({...s,index:s.index+1});window.scrollTo(0,0);
  };
  const next=()=>{if(session&&result)advanceSession(session);};
  const excellent=()=>{if(session&&result?.correct)advanceSession(finishToday(session) as Session);};
  const correctTypo=(written:string)=>{
    if(!result?.beforeSession||!result.beforeCard)return;
    const original=result.beforeSession,w=byId.get(original.ids[original.index])!;
    if(!isRussianSpellingCorrect(written,w.word))return;
    const time=new Date(result.next.history.at(-1)!.date);
    const fixed=calculateNextReview(result.beforeCard,3,written,settings,time,{isCorrect:true,mode:original.mode,cycle:original.cycle,practice:original.ids.slice(0,original.index).includes(w.id)});
    const updated={...cards,[w.id]:fixed};setCards(updated);
    if(!saveSrsCards(updated))setNotice('Не удалось сохранить исправление.');
    setSession(recordDrill(original,true) as Session);
    setResult({...result,written,correct:true,next:fixed});
    if(settings.soundEffects)playSoundEffect('success');
  };
  const leave=()=>{stopSpeaking();setSession(null);setResult(null);setNow(new Date());window.scrollTo(0,0);};
  const backup=()=>{
    const data={version:'5-personal',timestamp:new Date().toISOString(),localStorage:{[SRS_STORAGE_KEY]:JSON.stringify(cards),[SETTINGS_STORAGE_KEY]:JSON.stringify(settings)}};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='rudi-backup-'+today+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const restore=async(file:File)=>{
    try{
      const data=JSON.parse(await file.text()),raw=data.localStorage?.[SRS_STORAGE_KEY]??data.cookies?.[SRS_STORAGE_KEY];
      if(typeof raw!=='string')throw Error('Нет прогресса');
      const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=='object'||Array.isArray(parsed)||Object.values(parsed).some((c:any)=>!c||!Array.isArray(c.history)))throw Error('Некорректный формат');
      if(!window.confirm('Заменить текущий прогресс данными из копии?'))return;
      localStorage.setItem(SRS_STORAGE_KEY,raw);localStorage.removeItem(SESSION_KEY);
      const restored=loadSrsCards();setCards(restored);saveSrsCards(restored);
      const savedSettings=data.localStorage?.[SETTINGS_STORAGE_KEY]??data.cookies?.[SETTINGS_STORAGE_KEY];
      if(savedSettings){const s=personalSettings({...defaults,...JSON.parse(savedSettings)});setSettings(s);saveSettings(s);}
      leave();setNotice('Прогресс восстановлен.');setModal(null);
    }catch{setNotice('Не удалось импортировать резервную копию. Проверь файл.');}
  };
  const seen=words.length-stats.newWordsTotal;
  const stressSeen=stressWords.length-stressStats.newWordsTotal;
  const remainingDays=goal?Math.max(0,daysBetween(today,goal)):0;
  const studyDone=stats.totalDueToday===0&&stats.pending===0;
  const stressDone=stressStats.totalDueToday===0&&stressStats.pending===0;
  const word=session&&!session.complete?byId.get(session.ids[session.index]):undefined;
  const completedCount=session?session.index+1:0;
  return <div className="rudi-app font-sans">
    <header className="rudi-frame rudi-header">
      {session?<button aria-label="Назад" onClick={leave} className="rudi-icon-button"><ArrowLeft size={24}/></button>:<div className="rudi-logo" aria-label="Rudi">Rudi</div>}
      {session?<span className="rudi-muted text-xs font-black">ЕГЭ 2027 · Rudi</span>:<div className="flex items-center gap-2"><button className="rudi-flame-pill" onClick={()=>setModal('stats')} aria-label={'Стрик: '+activity.current+' дней'}><span aria-hidden="true">🔥</span><span>{activity.current}</span></button><button aria-label="Сменить тему" className="rudi-icon-button" onClick={()=>updateSettings({theme:dark?'paper':'dark'})}>{dark?<Sun size={20}/>:<Moon size={20}/>}</button></div>}
    </header>
    <main className={'rudi-frame '+(session?'rudi-session-main':'rudi-main')}>
      {session&&!session.complete&&<p className="rudi-muted text-center text-xs">Закрыто: {session.completed.length} / {new Set(session.ids).size} · серия этой карточки: {session.streaks[session.ids[session.index]]??0} / 2</p>}
      {notice&&<div className="rounded-xl border border-amber-300 bg-amber-50 text-amber-900 p-3 text-sm flex gap-2"><AlertTriangle size={20}/>{notice}<button className="ml-auto" onClick={()=>setNotice('')}><X size={18}/></button></div>}
      {word&&session?(session.deck==='stress'?<StressCard key={session.ids[session.index]+'-'+session.index} word={word} settings={settings} result={result} onSubmit={answer} onNext={next} onExcellent={excellent} index={session.index} total={session.ids.length} mode={session.mode}/>:<WritingCard key={session.ids[session.index]+'-'+session.index} word={word} settings={settings} result={result} onSubmit={answer} onNext={next} onTypo={correctTypo} onExcellent={excellent} index={session.index} total={session.ids.length} mode={session.mode}/>):
      session?.complete?<section className={panel+' text-center space-y-4 mt-4'}><img src={mascotSuccess} alt="" className="w-36 h-36 object-contain mx-auto"/><h2 className="text-2xl font-black">Раздел закрыт!</h2><p className={muted}>{session.completed.length} карточек · отработаны или отмечены «Знаю отлично»</p><div className="grid grid-cols-2 gap-2"><Metric label="Всего ответов" value={session.attempts}/><Metric label="Ошибок" value={session.attempts-session.correct}/></div>
      {session.deck==='spelling'&&(session.bonus?!!session.nextStress?.length:stressStats.totalDueToday>0)&&<button className={primary+' w-full'} onClick={()=>session.bonus?start('daily',session.nextStress!,undefined,true):stressStart()}>Далее — ударения</button>}
      {((session.deck==='stress')||(session.deck==='spelling'&&!(session.bonus?session.nextStress?.length:stressStats.totalDueToday)))&&(stats.newWordsTotal>0||stressStats.newWordsTotal>0)&&<button className={primary+' w-full'} onClick={bonusStart}>Дополнительная смена · 15 слов + 10 ударений</button>}
      <button className={secondary+' w-full'} onClick={leave}>На главную</button></section>:
      <>
        <section className="rudi-hero"><div className="rudi-hero-copy"><h1>{studyDone&&stressDone?'Отличная работа!':'Твой план на сегодня'}</h1><p>{goal?'До '+(goal===FIRST_GOAL?'1 февраля':'1 июня')+' · '+remainingDays+' дн.':'Сохраняем знания'}</p></div><img src={mascotStudy} alt="Пингвин Rudi с книгой" /></section>
        <button className={secondary+' w-full'} onClick={()=>start('daily',getAnkiDeckStats(words,cards,settings).sessionQueue)}>Начать / продолжить дневную сессию</button>
        <DeckCard title="Словарные слова" icon={<BookOpen size={28}/>} stats={stats} seen={seen} limit={50} onStart={dailyStart}/>
        <DeckCard title="Ударения" icon={<Zap size={29} fill="currentColor"/>} stats={stressStats} seen={stressSeen} limit={40} onStart={stressStart}/>
        {studyDone&&stressDone&&(stats.newWordsTotal>0||stressStats.newWordsTotal>0)&&<button className={primary+' w-full'} onClick={bonusStart}>Дополнительная смена · 15 слов + 10 ударений</button>}
        <section className="px-1 py-2 space-y-2"><div className="flex justify-between items-center gap-2"><h2 className="text-xl font-black"><span aria-hidden="true">🔥</span> Серия: {activity.current} дн.</h2><button className="rudi-link text-xs" onClick={()=>setModal('stats')}>Рекорд: {activity.longest}</button></div>
          <div className="rudi-week">{Array.from({length:7},(_,i)=>{const key=shiftDay(today,i-6),done=(activity.daily.get(key)?.first??0)>=5;return <div key={key} title={dateLabel(key)} className={'rudi-day '+(done?'is-done ':'')+(key===today?'is-today':'')}><span>{new Date(key+'T12:00:00Z').toLocaleDateString('ru-RU',{weekday:'short',timeZone:'UTC'}).toUpperCase()}</span><span className="rudi-day-mark">{done?<Check size={15} strokeWidth={3}/>:Number(key.slice(-2))}</span></div>;})}</div>
          <p className="rudi-muted text-xs">{activity.todayDone?'Сегодня стрик засчитан!':'Для стрика 5 разных слов в день. Осталось: '+Math.max(0,5-(activity.today?.first??0))+'.'}</p>
        </section>
        <section className={panel+' space-y-3'}><div className="flex justify-between gap-2 items-center"><h2 className="font-black text-lg">Твой прогресс</h2><span className="rudi-muted text-xs">{dateLabel(today)} · МСК</span></div>
          <div className="grid grid-cols-2 gap-2"><Metric label="Закреплено слов" value={stats.learnedCount+' / 756'}/><Metric label="Закреплено ударений" value={stressStats.learnedCount+' / 280'}/></div>
          <p className={muted}>{studyDone&&stressDone?'✓ Оба раздела выполнены':'Сначала слова, затем ударения. Новый день в 00:00 по Москве.'}</p>
          <div className="grid grid-cols-2 gap-2"><button className={secondary+' text-sm'} disabled={!seen} onClick={()=>extraStart()}>Практика · 10 слов</button><button className={secondary+' text-sm'} disabled={!stressSeen} onClick={()=>extraStart('stress')}>Практика · 10 ударений</button></div></section>
        <section className={panel+' space-y-4'}><div className="flex items-center justify-between gap-2"><div className="flex items-center gap-2"><Target className="text-indigo-500"/><h2 className="font-bold text-lg">Контрольный диктант</h2></div><span className="text-xs text-slate-500">{cycle.endsWith('-final')?'Итоговый контроль':'Текущий период'}</span></div>
        <p className={muted}>{today<'2027-01-19'?'Можно проверить уже знакомые слова. С 19 января будет итоговый контроль всей базы.':'Каждое из 756 слов проверяется один раз за цикл. Результат сохраняется, можно продолжить завтра. Лучше писать диктант до обычных повторений.'}</p>
        <Progress value={control.tested} total={eligible.length||756}/><div className="flex justify-between text-sm"><span>{control.tested} / {eligible.length} проверено</span><b>{control.tested?percent(control.correct,control.tested)+'% верно':'—'}</b></div>
        <button className={primary+' w-full'} disabled={!control.remaining.length} onClick={testStart}>{control.remaining.length?'Продолжить диктант · '+controlBatch+' слов':'Контроль завершён'}</button>
        <button className={secondary+' w-full'} disabled={!difficult.length} onClick={()=>start('extra',difficult.slice(0,30).map(w=>w.id))}>Работа над ошибками · {difficult.length} слов</button></section>
        <section className={panel+' space-y-4'}><div className="flex items-center gap-2"><Target className="text-indigo-500"/><h2 className="font-bold text-lg">Контроль ударений</h2></div><p className={muted}>Проверка каждого изученного ударения один раз за цикл. С 19 января — полный список, а в мае — итоговый контроль.</p><Progress value={stressControl.tested} total={stressEligible.length||stressWords.length}/><div className="flex justify-between text-sm"><span>{stressControl.tested} / {stressEligible.length} проверено</span><b>{stressControl.tested?percent(stressControl.correct,stressControl.tested)+'% верно':'—'}</b></div><button className={primary+' w-full'} disabled={!stressControl.remaining.length} onClick={stressTestStart}>{stressControl.remaining.length?'Продолжить контроль · '+stressControlBatch:'Контроль завершён'}</button><button className={secondary+' w-full'} disabled={!stressDifficult.length} onClick={()=>start('extra',stressDifficult.slice(0,30).map(w=>w.id))}>Ошибки в ударениях · {stressDifficult.length}</button></section>
        <button className={secondary+' w-full'} onClick={()=>setModal('stats')}><ChartNoAxesColumn size={20}/> Подробная статистика</button>
      </>}
    </main>
    {!session&&<nav className="rudi-nav" aria-label="Навигация"><button aria-current={!modal?'page':undefined} onClick={()=>{setModal(null);window.scrollTo({top:0,behavior:'smooth'});}}><Home size={25} strokeWidth={2.7}/><span>Главная</span></button><button aria-current={modal==='stats'?'page':undefined} onClick={()=>setModal('stats')}><ChartNoAxesColumn size={25} strokeWidth={2.7}/><span>Статистика</span></button><button aria-current={modal==='settings'?'page':undefined} onClick={()=>setModal('settings')}><Settings size={25} strokeWidth={2.7}/><span>Настройки</span></button></nav>}
    {modal==='stats'&&<Modal title="Статистика подготовки" onClose={()=>setModal(null)}>
      <h3 className="font-bold mb-2">Словарные слова</h3><div className="grid grid-cols-2 sm:grid-cols-3 gap-2"><Metric label="Знакомые слова" value={seen}/><Metric label="Новых осталось" value={stats.newWordsTotal}/><Metric label="Закреплённые" value={stats.learnedCount} sub="≥3 успешных дня, ≥21 день"/><Metric label="Точность за 7 дней" value={spellingActivity.accuracy7===null?'—':spellingActivity.accuracy7+'%'} sub="Первые попытки за день"/><Metric label="Ответов" value={spellingActivity.totalAttempts}/><Metric label="Приоритетные изучены" value={priorityWords.filter(w=>cards[w.id]?.history.length).length+' / '+priorityWords.length}/></div>
      <h3 className="font-bold mt-5 mb-2">Ударения</h3><div className="grid grid-cols-2 sm:grid-cols-3 gap-2"><Metric label="Начато" value={stressSeen+' / '+stressWords.length}/><Metric label="Новых осталось" value={stressStats.newWordsTotal}/><Metric label="Закреплено" value={stressStats.learnedCount}/><Metric label="Точность за 7 дней" value={stressActivity.accuracy7===null?'—':stressActivity.accuracy7+'%'}/><Metric label="Ответов" value={stressActivity.totalAttempts}/><Metric label="Приоритетные изучены" value={stressHigh.filter(w=>cards[w.id]?.history.length).length+' / '+stressHigh.length}/></div>
      <h3 className="font-bold mt-5 mb-2">Общая активность</h3><div className="grid grid-cols-2 sm:grid-cols-3 gap-2"><Metric label="Всего ответов" value={activity.totalAttempts}/><Metric label="Дней занятий" value={activity.activeDays}/><Metric label="Стрик" value={activity.current}/><Metric label="Лучший стрик" value={activity.longest}/></div>
      <h3 className="font-bold mt-6 mb-2">Две цели</h3><div className="grid sm:grid-cols-2 gap-2"><Metric label="Контроль к 1 февраля" value={firstControl.tested+' / 756'} sub={firstControl.tested?percent(firstControl.correct,firstControl.tested)+'% без ошибок':'Откроется 19 января'}/><Metric label="Контроль к 1 июня" value={juneControl.tested+' / 756'} sub={juneControl.tested?percent(juneControl.correct,juneControl.tested)+'% без ошибок':'Откроется 15 мая'}/></div>
      <div className="grid sm:grid-cols-2 gap-2 mt-2"><Metric label="Ударения к 1 февраля" value={stressFirst.tested+' / '+stressWords.length} sub={stressFirst.tested?percent(stressFirst.correct,stressFirst.tested)+'% верно':'Откроется 19 января'}/><Metric label="Ударения к 1 июня" value={stressJune.tested+' / '+stressWords.length} sub={stressJune.tested?percent(stressJune.correct,stressJune.tested)+'% верно':'Откроется 15 мая'}/></div>
      <h3 className="font-bold mt-6 mb-2">Следующие 7 дней · назначено повторений</h3><div className="grid grid-cols-7 gap-1 items-end h-28">{future.map(d=><div key={d.key} className="flex flex-col items-center justify-end h-full text-xs"><b>{d.count}</b><div className="bg-indigo-500 rounded-t w-full max-w-10" style={{height:Math.max(2,percent(d.count,Math.max(1,...future.map(x=>x.count)))*0.65)+'%'}}/><span className="text-slate-500">{d.key.slice(-2)}</span></div>)}</div>
      <h3 className="font-bold mt-6 mb-2">Активность за 30 дней</h3><div className="grid grid-cols-10 sm:grid-cols-15 gap-1">{Array.from({length:30},(_,i)=>{const k=shiftDay(today,i-29),a=activity.daily.get(k);return <div key={k} title={k+': '+(a?.attempts??0)+' ответов'} className={'rounded text-center text-xs py-2 '+(!a?'bg-slate-100 dark:bg-slate-800':a.attempts>=30?'bg-indigo-600 text-white':'bg-indigo-200 text-indigo-900')}>{Number(k.slice(-2))}</div>;})}</div>
      <div className="mt-4 overflow-x-auto"><table className="w-full text-sm text-left"><thead className="text-xs text-slate-500"><tr><th>Дата</th><th>Новые</th><th>Ответы</th><th>1-я попытка</th></tr></thead><tbody>{Array.from({length:7},(_,i)=>{const key=shiftDay(today,-i),a=activity.daily.get(key);return <tr key={key} className="border-b border-slate-200 dark:border-slate-800"><td className="py-2">{key.slice(5)}</td><td>{a?.newWords??0}</td><td>{a?.attempts??0}</td><td>{a?.first?percent(a.correct,a.first)+'%':'—'}</td></tr>;})}</tbody></table></div>
      <h3 className="font-bold mt-6 mb-2">Сложные слова ({difficult.length})</h3><p className={muted}>Слова с ошибками, включая персональные ошибки в диктантах.</p><button className={secondary+' w-full my-3'} disabled={!difficult.length||Boolean(session&&!session.complete)} onClick={()=>start('extra',difficult.slice(0,30).map(w=>w.id))}>Тренировать первые 30</button>
      <input placeholder="Найти слово…" className="w-full p-3 border border-slate-300 dark:border-slate-700 rounded-xl mb-3 bg-transparent" value={search} onChange={e=>setSearch(e.target.value)}/>
      <div className="max-h-80 overflow-y-auto">{(search?words.filter(w=>w.word.includes(search.trim().toLowerCase())):difficult).slice(0,100).map(w=>{const c=cards[w.id],p=priorityInfo(w.word);return <div key={w.id} className="flex justify-between items-center gap-2 border-b border-slate-100 dark:border-slate-800 py-2"><div><b>{w.word}</b><p className="text-xs text-slate-500">Приоритет: {p.tier.toLowerCase()} · задания: {p.taskCount} · ошибок: {c?.lapses??0}</p></div><span className="text-xs text-slate-500">{isMastered(c)?'Закреплено':c?.history.length?'Изучается':'Новое'}</span></div>;})}</div>
      <h3 className="font-bold mt-6 mb-2">Приоритет ЕГЭ</h3><p className={muted}>19 заданий №9, три методических списка, реальные примеры и ошибки из отчётов ФИПИ 2025–2026 годов, экспертные орфографические риски. Это выборочная оценка, не статистика всех экзаменов.</p><div className="flex flex-wrap gap-2 mt-3">{priorityWords.slice().sort((a,b)=>priorityInfo(b.word).score-priorityInfo(a.word).score).slice(0,25).map(w=><span key={w.id} className="text-xs bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 rounded-lg px-2 py-1">{w.word}</span>)}</div>
      <h3 className="font-bold mt-6 mb-2">Сложные ударения ({stressDifficult.length})</h3><button className={secondary+' w-full my-3'} disabled={!stressDifficult.length||Boolean(session&&!session.complete)} onClick={()=>start('extra',stressDifficult.slice(0,30).map(w=>w.id))}>Тренировать ошибки в ударениях</button>
      <div className="max-h-64 overflow-y-auto">{(search?stressWords.filter(w=>stressDisplay(w).includes(search.trim().toLowerCase().replace(/ё/g,'е'))):stressDifficult).slice(0,100).map(w=><div key={w.id} className="flex justify-between gap-2 py-2 border-b border-slate-100 dark:border-slate-800"><div><b>{stressMarked(w)}</b>{w.definition&&<p className="text-xs text-slate-500">{w.definition}</p>}<p className="text-xs text-slate-500">Приоритет: {stressPriority(w).tier.toLowerCase()} · задач: {stressPriority(w).taskCount} · ошибок: {cards[w.id]?.lapses??0}</p></div><span className="text-xs text-slate-500">{isMastered(cards[w.id])?'Закреплено':cards[w.id]?.history.length?'Изучается':'Новое'}</span></div>)}</div>
      <h3 className="font-bold mt-6 mb-2">Приоритет ударений</h3><p className={muted}>45 уникальных тренировочных задач №4, региональный пример и типичные ошибки из отчётов ФИПИ 2025–2026. Встречаемость относится к выборке, собственные ошибки повышают частоту повторений.</p><div className="flex flex-wrap gap-2 mt-3">{stressHigh.slice(0,30).map(w=><span key={w.id} className="text-xs bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 rounded-lg px-2 py-1">{stressMarked(w)}</span>)}</div>
    </Modal>}
    {modal==='settings'&&<Modal title="Настройки" onClose={()=>setModal(null)}><div className="space-y-4"><div className="rounded-xl bg-indigo-50 dark:bg-indigo-950 p-4 text-sm"><b>Персональный план зафиксирован</b><p className="mt-1">15+ новых слов и 10+ ударений в день · FSRS 95% · 1 февраля и 1 июня · календарь МСК.</p></div>
      <div className="space-y-2"><h3 className="font-black">Оформление</h3><div className="grid grid-cols-2 gap-3"><button className={dark?secondary:primary} aria-pressed={!dark} onClick={()=>updateSettings({theme:'paper'})}><Sun size={18}/> Светлая</button><button className={dark?primary:secondary} aria-pressed={dark} onClick={()=>updateSettings({theme:'dark'})}><Moon size={18}/> Тёмная</button></div></div>
      <label className="block text-sm font-semibold">Голос<select className="block w-full border rounded-xl p-3 mt-1 bg-white dark:bg-slate-900 dark:border-slate-700" value={voices.some(v=>v.voiceURI===settings.selectedWebVoice)?settings.selectedWebVoice:''} onChange={e=>{stopSpeaking();setVoiceTest('');updateSettings({selectedWebVoice:e.target.value});}}><option value="">Автоматический русский голос</option>{voices.map(v=><option key={v.voiceURI} value={v.voiceURI}>{v.name}{v.localService?' · на устройстве':' · онлайн'}</option>)}</select></label>
      <p className={muted}>{voices.length?`Русских голосов доступно: ${voices.length}. Прослушай варианты и выбери приятный.`:'Браузер пока не предоставил русский голос. Нажми «Проверить голос»; если голосов нет, проверь русский голос в настройках устройства.'}</p>
      {settings.selectedWebVoice&&!voices.some(v=>v.voiceURI===settings.selectedWebVoice)&&<p className={muted}>Прежний голос недоступен — используем автоматический выбор.</p>}
      <button className={secondary+' w-full'} onClick={async()=>{setVoiceTest('Проверяем голос…');const playback=await pronounceRussianWord('Винегрет, пассажир, привилегия.',settings.speechRate,settings.selectedWebVoice);setVoiceTest(speechMessage(playback)||(playback.status==='played'?`Воспроизведение завершено${playback.voice?' · '+playback.voice:''}${playback.fallback?' · запасной голос':''}. Если не слышно, проверь громкость и звук для сайта.`:''));}}><Volume2 size={18}/> Проверить голос</button>
      {voiceTest&&<p role="status" className={muted}>{voiceTest}</p>}
      <label className="block text-sm font-semibold">Скорость · {settings.speechRate.toFixed(1)}×<input className="block w-full mt-2" type="range" min="0.5" max="1.3" step="0.1" value={settings.speechRate} onChange={e=>updateSettings({speechRate:Number(e.target.value)})}/></label>
      <label className="flex items-center justify-between">Автоозвучка<input type="checkbox" checked={settings.autoPlayAudio} onChange={e=>updateSettings({autoPlayAudio:e.target.checked})}/></label><label className="flex items-center justify-between">Звуки ответа<input type="checkbox" checked={settings.soundEffects} onChange={e=>updateSettings({soundEffects:e.target.checked})}/></label>
      <p className={muted}>Прогресс хранится в этом браузере. Раз в неделю сохраняй копию, особенно перед обновлением сайта или сменой устройства.</p>
      <button className={secondary+' w-full'} onClick={backup}><Download size={18}/> Скачать резервную копию</button><button className={secondary+' w-full'} onClick={()=>inputFile.current?.click()}><Upload size={18}/> Восстановить копию</button><input ref={inputFile} type="file" accept=".json,application/json" hidden onChange={e=>{const f=e.target.files?.[0];if(f)void restore(f);e.target.value='';}}/>
      <button className="text-rose-600 text-sm underline" onClick={()=>{if(window.confirm('Удалить весь прогресс и стрик? Это нельзя отменить без резервной копии.')){resetSrsStorage();setCards({});leave();setModal(null);}}}>Сбросить прогресс</button>
    </div></Modal>}
  </div>;
}
