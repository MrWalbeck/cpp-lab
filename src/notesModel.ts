export type FreeNote={id:string;title:string;body:string;updated:number};
export const MAX_NOTES=60, NOTE_TITLE_MAX=90, NOTE_BODY_MAX=6000;
export function normalizeFreeNotes(value:unknown):FreeNote[]{
 if(!Array.isArray(value))return [];
 const seen=new Set<string>(),notes:FreeNote[]=[];
 for(const item of value.slice(0,MAX_NOTES)){
  if(!item||typeof item!=='object')continue;
  const {id,title,body,updated}=item as Partial<FreeNote>;
  if(typeof id!=='string'||id==='new'||!/^[a-zA-Z0-9_-]{1,48}$/.test(id)||seen.has(id)||typeof title!=='string'||typeof body!=='string')continue;
  if(!title.trim()&&!body.trim())continue;
  seen.add(id);notes.push({id,title:title.trim().slice(0,NOTE_TITLE_MAX)||'Untitled note',body:body.slice(0,NOTE_BODY_MAX),updated:typeof updated==='number'&&Number.isSafeInteger(updated)&&updated>=0?Math.min(updated,8_640_000_000_000_000):0});
 }
 return notes;
}
