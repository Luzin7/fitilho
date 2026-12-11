import type { NoteTone } from '@shared/types/club';
import type { RemoteSolo, SoloPatch } from '@engine/api/fitilho-api.client';
import type { PersonalBook, PersonalNote, Tone } from './model';

const tonePairs: Array<[Tone,NoteTone]> = [['Trecho','trecho'],['Reflexão','reflexao'],['Virada','virada'],['Sorriso','sorriso'],['Tocou fundo','tocou_fundo']];
export function remoteTone(tone:Tone|null):NoteTone|undefined {return tonePairs.find(item=>item[0]===tone)?.[1];}
export function notePayload(note:PersonalNote) {const tone=remoteTone(note.tone);return {page:note.page,body:note.body,...(tone?{tone}:{}),quote:note.quote};}
export function bookKey(book:Pick<PersonalBook,'title'|'author'>):string {return JSON.stringify([book.title,book.author].map(value=>value.trim().normalize('NFKC').toLocaleLowerCase('pt-BR')));}
export function mapRemote(row:RemoteSolo):PersonalBook {
 return {id:row.id,remoteId:row.id,title:row.book.title,author:row.book.author,totalPages:row.book.totalPages,theme:row.book.coverTheme,currentPage:row.currentPage,status:row.status,rating:row.rating as PersonalBook['rating'],startedAt:row.startedAt,finishedAt:row.finishedAt??null,createdAt:row.startedAt||row.updatedAt,notes:row.notes.map(note=>({id:note.id,remoteId:note.id,page:note.page,body:note.body,tone:tonePairs.find(item=>item[1]===note.tone)?.[0]||null,quote:Boolean(note.quote),createdAt:note.createdAt}))};
}
export function missingLocalBooks(local:PersonalBook[],remote:RemoteSolo[]):PersonalBook[] {
 const keys=new Set(remote.map(row=>bookKey(row.book)));return local.filter(book=>{const key=bookKey(book);if(keys.has(key))return false;keys.add(key);return true;});
}
export function patchFor(book:PersonalBook):SoloPatch {return {currentPage:book.currentPage,status:book.status||'reading',rating:book.rating??null,...(book.startedAt?{startedAt:book.startedAt}:{}),finishedAt:book.finishedAt??null};}
export function bookPayload(book:PersonalBook) {return {title:book.title,author:book.author,totalPages:book.totalPages,editionLabel:'Minha edição',coverTheme:book.theme};}
export function mergeShelves(local:PersonalBook[],remote:RemoteSolo[],owner:string):PersonalBook[] {
 const grouped=new Map<string,PersonalBook[]>();
 for(const book of local){const key=bookKey(book);grouped.set(key,[...(grouped.get(key)||[]),book]);}
 const output:PersonalBook[]=[];const seen=new Set<string>();
 for(const row of remote){
  const key=bookKey(row.book);if(seen.has(key))continue;seen.add(key);
  const candidates=(grouped.get(key)||[]).filter(book=>!book.syncOwner||book.syncOwner===owner);
  const previous=candidates.find(book=>book.remoteId===row.id)||candidates[0];
  const fresh=mapRemote(row);let current:PersonalBook=previous?.syncPending?{...previous,remoteId:row.id,syncOwner:owner}:{...fresh,id:previous?.id||fresh.id,syncOwner:owner};
  const sameNote=(a:PersonalNote,b:PersonalNote)=>a.page===b.page&&a.body===b.body&&a.tone===b.tone&&a.quote===b.quote;
  const notes=current.notes.filter(note=>!current.deletedNoteIds?.includes(note.id)&&(!note.remoteId||(!current.deletedNoteIds?.includes(note.remoteId)&&fresh.notes.some(item=>item.id===note.remoteId)))).map(note=>{const found=fresh.notes.find(item=>item.id===note.remoteId||sameNote(item,note));return found?{...note,remoteId:found.id}:note;});
  if(previous?.syncPending)for(const note of fresh.notes)if(!previous.deletedNoteIds?.includes(note.id)&&!notes.some(item=>item.remoteId===note.id||sameNote(item,note)))notes.push(note);
  for(const candidate of candidates){for(const note of candidate.notes){if(note.remoteId||candidate.deletedNoteIds?.includes(note.id)||current.deletedNoteIds?.includes(note.id))continue;if(notes.some(existing=>existing.id===note.id||existing.remoteId===note.remoteId&&Boolean(note.remoteId)||(existing.page===note.page&&existing.body===note.body&&existing.tone===note.tone&&existing.quote===note.quote)))continue;notes.push({...note,remoteId:undefined});}}
  const addedPending=notes.some(note=>!note.remoteId&&!current.notes.some(existing=>existing.id===note.id));
  current={...current,notes,...(addedPending?{syncPending:true}:{})};
  output.push(current);
 }
 for(const [key,books] of grouped){
  const foreign=books.filter(book=>book.syncOwner&&book.syncOwner!==owner);output.push(...foreign);
  if(seen.has(key))continue;
  const own=books.filter(book=>!book.syncOwner||book.syncOwner===owner);if(!own.length)continue;
  const [first,...duplicates]=own;const notes=[...first.notes];for(const duplicate of duplicates)for(const note of duplicate.notes)if(!notes.some(existing=>existing.page===note.page&&existing.body===note.body&&existing.tone===note.tone&&existing.quote===note.quote))notes.push({...note,remoteId:undefined});
  output.push({...first,notes,syncOwner:owner,syncPending:true});
 }
 return output;
}
