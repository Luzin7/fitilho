import { useCallback, useEffect, useRef, useState } from 'react';
import { fitilhoApi } from '@engine';
import { bookPayload, mergeShelves, notePayload, patchFor } from './solo-sync';
import type { PersonalBook, PersonalData } from './model';

const storageKey='fitilho.personal.v1';
export function useSoloSync(initial:PersonalData,notify:(message:string)=>void){
 const [data,setData]=useState(initial);const dataRef=useRef(initial);const user=useRef<string|null>(null);const [sessionVersion,setSessionVersion]=useState(0);const generation=useRef(0);const running=useRef(new Set<string>());
 const save=useCallback((next:PersonalData)=>{try{localStorage.setItem(storageKey,JSON.stringify(next));dataRef.current=next;setData(next);}catch{notify('Não foi possível salvar neste navegador.');}},[notify]);
 const setBook=useCallback((id:string,change:(book:PersonalBook)=>PersonalBook)=>{const current=dataRef.current;save({...current,books:current.books.map(book=>book.id===id?change(book):book)});},[save]);
 const flush=useCallback(async(id:string)=>{
  const owner=user.current;if(!owner||!navigator.onLine||running.current.has(id))return;
  running.current.add(id);
  let completed=false;
  try{
   let book=dataRef.current.books.find(item=>item.id===id);if(!book||!book.syncPending||book.syncOwner!==owner)return;
   let remoteId=book.remoteId;
   if(!remoteId){const result=await fitilhoApi.createSolo({book:bookPayload(book),...patchFor(book)});if(!result)throw new Error();remoteId=result.id;setBook(id,item=>({...item,remoteId,syncOwner:owner}));}
   if(user.current!==owner)return;
   book=dataRef.current.books.find(item=>item.id===id);if(!book)return;
   const snapshot=JSON.stringify(patchFor(book));if(!await fitilhoApi.updateSolo(remoteId,patchFor(book)))throw new Error();
   for(const note of book.notes.filter(item=>!item.remoteId)){
    if(user.current!==owner)return;
    const result=await fitilhoApi.soloNote(remoteId,notePayload(note));if(!result?.id)throw new Error();
    setBook(id,item=>({...item,notes:item.notes.map(value=>value.id===note.id?{...value,remoteId:result.id}:value),deletedNoteIds:item.notes.some(value=>value.id===note.id)?item.deletedNoteIds:[...(item.deletedNoteIds||[]),result.id]}));
   }
   for(const noteId of book.deletedNoteIds||[]){if(user.current!==owner)return;if(!await fitilhoApi.deleteSoloNote(remoteId,noteId))throw new Error();setBook(id,item=>({...item,deletedNoteIds:(item.deletedNoteIds||[]).filter(value=>value!==noteId)}));}
   setBook(id,item=>({...item,syncPending:JSON.stringify(patchFor(item))!==snapshot||item.notes.some(note=>!note.remoteId)||Boolean(item.deletedNoteIds?.length)}));completed=true;
  }catch{notify('Alterações salvas neste navegador; a sincronização será retomada quando possível.');}
  finally{running.current.delete(id);if(completed&&dataRef.current.books.some(book=>book.id===id&&book.syncPending&&book.syncOwner===user.current))queueMicrotask(()=>void flush(id));}
 },[notify,setBook]);
 const checkSession=useCallback(()=>setSessionVersion(value=>value+1),[]);
 const logout=useCallback(()=>{generation.current++;user.current=null;},[]);
 useEffect(()=>{
  if(!import.meta.env.VITE_API_BASE_URL||!navigator.onLine)return;
  let live=true;const epoch=++generation.current;
  void (async()=>{
   const me=await fitilhoApi.me();if(!live||generation.current!==epoch)return;if(!me){user.current=null;return;}
   const remote=await fitilhoApi.solo();if(!live||generation.current!==epoch)return;if(!remote){notify('Não foi possível atualizar a estante online. Seus dados locais foram mantidos.');return;}
   user.current=me.id;const books=mergeShelves(dataRef.current.books,remote,me.id);
   save({...dataRef.current,books});for(const book of books)if(book.syncPending&&book.syncOwner===me.id)void flush(book.id);
  })();return()=>{live=false;};
 },[sessionVersion,save,flush,notify]);
 useEffect(()=>{const online=()=>checkSession();window.addEventListener('online',online);return()=>window.removeEventListener('online',online);},[checkSession]);
 const saveBook=useCallback((next:PersonalBook)=>{const current=dataRef.current;const old=current.books.find(book=>book.id===next.id);const owner=user.current||old?.syncOwner;const removed=(old?.notes||[]).filter(note=>note.remoteId&&!next.notes.some(item=>item.id===note.id)).map(note=>note.remoteId!);const updated={...next,syncPending:true,...(owner?{syncOwner:owner}:{}),deletedNoteIds:[...new Set([...(next.deletedNoteIds||[]),...removed])]};save({...current,books:old?current.books.map(book=>book.id===next.id?updated:book):[...current.books,updated]});if(owner&&owner===user.current)void flush(updated.id);},[save,flush]);
 return {data,save,saveBook,checkSession,logout};
}
