export const SESSION_KEY='rudi_active_session_v2';
export interface Drill {
  ids:string[]; index:number; correct:number; attempts:number;
  streaks:Record<string,number>; completed:string[];
}
export function createDrill(ids:string[]):Drill {
  return {ids:[...new Set(ids)],index:0,correct:0,attempts:0,streaks:{},completed:[]};
}
export function recordDrill(s:Drill,correct:boolean):Drill {
  const id=s.ids[s.index],streak=correct?(s.streaks[id]??0)+1:0;
  const ids=[...s.ids],completed=[...s.completed];
  if(streak>=2){if(!completed.includes(id))completed.push(id);}
  else ids.push(id);
  return {...s,ids,streaks:{...s.streaks,[id]:streak},completed,correct:s.correct+(correct?1:0),attempts:s.attempts+1};
}
export function finishToday(s:Drill):Drill {
  const id=s.ids[s.index];
  return {...s,ids:[...s.ids.slice(0,s.index+1),...s.ids.slice(s.index+1).filter(x=>x!==id)],
    completed:s.completed.includes(id)?s.completed:[...s.completed,id]};
}
export function resumeRounds<T extends Drill>(s:T,answered:boolean):T {
  const end=s.index+(answered?1:0),prefix=s.ids.slice(0,end),counts=new Map<string,number>();
  const ranks=new Map([...new Set(s.ids)].map((id,i)=>[id,i]));
  for(const id of prefix)counts.set(id,(counts.get(id)??0)+1);
  const tail=s.ids.slice(end).map(id=>{const round=counts.get(id)??0;counts.set(id,round+1);return {id,round};});
  tail.sort((a,b)=>a.round-b.round||ranks.get(a.id)!-ranks.get(b.id)!);
  return {...s,ids:[...prefix,...tail.map(x=>x.id)]};
}
