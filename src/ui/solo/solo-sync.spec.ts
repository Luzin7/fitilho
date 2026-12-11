import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitilhoApi } from '@engine/api/fitilho-api.client';
import type { RemoteSolo } from '@engine/api/fitilho-api.client';
import type { PersonalBook } from './model';
import { mapRemote, mergeShelves, missingLocalBooks } from './solo-sync';

const remote:RemoteSolo={id:'remote-1',book:{title:'Dom Casmurro',author:'Machado',totalPages:200,coverTheme:'sebo_creme',editionLabel:'Livro'},currentPage:42,status:'reading',rating:3.5,startedAt:'2026-01-01',updatedAt:'2026-02-01',notes:[{id:'note-1',page:12,body:'Uma nota',tone:'reflexao',quote:true,createdAt:'2026-01-02'}]};
const local:PersonalBook={id:'local-1',title:' dom casmurro ',author:'MACHADO',totalPages:200,theme:'sebo_creme',currentPage:9,notes:[],createdAt:'2026-01-01'};
describe('sincronização da estante',()=>{
 it('mapeia leitura e notas remotas',()=>{expect(mapRemote(remote)).toMatchObject({id:'remote-1',remoteId:'remote-1',currentPage:42,rating:3.5,notes:[{id:'note-1',remoteId:'note-1',tone:'Reflexão',quote:true}]});});
 it('deduplica títulos e autores normalizados',()=>{expect(missingLocalBooks([local,{...local,id:'other',title:'Outro'}],[remote]).map(book=>book.id)).toEqual(['other']);});
 it('mescla notas locais sem perder dados nem recriar o livro',()=>{const merged=mergeShelves([{...local,notes:[{id:'local-note',page:15,body:'Outra nota',tone:null,quote:false,createdAt:'2026-01-03'}]}],[remote],'user-1');expect(merged).toHaveLength(1);expect(merged[0]).toMatchObject({id:'local-1',remoteId:'remote-1',currentPage:42,syncPending:true,syncOwner:'user-1'});expect(merged[0].notes.map(note=>note.body)).toEqual(['Uma nota','Outra nota']);});
 it('preserva edições pendentes e mantém livros de outras contas locais',()=>{const pending={...local,remoteId:'remote-1',syncOwner:'user-1',syncPending:true,currentPage:100};const other={...local,id:'other',title:'Outro',syncOwner:'user-2'};expect(mergeShelves([pending,other],[remote],'user-1')).toMatchObject([{currentPage:100,syncPending:true},{id:'other',syncOwner:'user-2'}]);});
 it('não ressuscita notas removidas no servidor mesmo com outras mudanças pendentes',()=>{
  const deleted={id:'local-note',remoteId:'apagada',page:15,body:'Removida',tone:null,quote:false,createdAt:'2026-01-03'};
  const book={...local,remoteId:'remote-1',syncOwner:'user-1',syncPending:true,notes:[deleted]};
  expect(mergeShelves([book],[remote],'user-1')[0].notes.map(note=>note.id)).toEqual(['note-1']);
 });
 it('preserva o id remoto reconciliado com a mesma quantidade de notas',()=>{
  const note={id:'local-note',page:12,body:'Uma nota',tone:'Reflexão' as const,quote:true,createdAt:'2026-01-02'};
  const book={...local,remoteId:'remote-1',syncOwner:'user-1',syncPending:true,notes:[note]};
  expect(mergeShelves([book],[remote],'user-1')[0].notes).toMatchObject([{id:'local-note',remoteId:'note-1'}]);
 });
 it('não recupera nota local marcada para exclusão',()=>{
  const note={id:'pending-delete',page:18,body:'Excluída',tone:null,quote:false,createdAt:'2026-01-02'};
  expect(mergeShelves([{...local,notes:[note],deletedNoteIds:['pending-delete']}],[remote],'user-1')[0].notes.map(item=>item.id)).toEqual(['note-1']);
 });
});

describe('exclusão de nota remota',()=>{
 afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
 it('aceita 404 como exclusão idempotente',async()=>{
  vi.stubEnv('VITE_API_BASE_URL','https://fitilho.example');
  const fetchMock=vi.fn().mockResolvedValue(new Response(null,{status:404}));vi.stubGlobal('fetch',fetchMock);
  await expect(fitilhoApi.deleteSoloNote('leitura','nota')).resolves.toEqual({ok:true});
  expect(fetchMock).toHaveBeenCalledOnce();
 });
 it('mantém falhas de servidor como falhas',async()=>{
  vi.stubEnv('VITE_API_BASE_URL','https://fitilho.example');vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response(null,{status:500})));
  await expect(fitilhoApi.deleteSoloNote('leitura','nota')).resolves.toBeNull();
 });
});
