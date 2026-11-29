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
  else ids.splice(Math.min(ids.length,s.index+4),0,id);
  return {...s,ids,streaks:{...s.streaks,[id]:streak},completed,correct:s.correct+(correct?1:0),attempts:s.attempts+1};
}
