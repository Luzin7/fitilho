import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';

type Env = { Bindings: { DB: D1Database; APP_BASE_URL: string; FEATURE_BILLING_ENABLED: string; BILLING_WEBHOOK_SECRET?: string; GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string }; Variables: { userId: string } };
const app = new Hono<Env>();
const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
const encode = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes),byte => byte.toString(16).padStart(2,'0')).join('');
function localHost(url: string): boolean { return ['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname); }
function secureCookie(url: string): boolean { return new URL(url).protocol === 'https:' || !localHost(url); }
async function digest(value: string) { return encode(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))); }
async function body(request: Request): Promise<Record<string, unknown>> { try { const value: unknown=await request.json(); return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string,unknown> : {}; } catch { return {}; } }
function label(value: unknown, max=120): string { return typeof value === 'string' && value.trim().length <= max ? value.trim() : ''; }
function page(value: unknown, max: number): value is number { return Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= max; }
function tone(value: unknown): boolean { return value === undefined || value === null || (typeof value === 'string' && ['trecho','reflexao','virada','sorriso','tocou_fundo'].includes(value)); }
function halfStar(value: unknown): boolean { return value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0.5 && value <= 5 && Math.round(value * 2) === value * 2); }
function isCalendarDay(year: number, month: number, day: number): boolean { const date=new Date(Date.UTC(year,month-1,day)); return date.getUTCFullYear() === year && date.getUTCMonth() === month-1 && date.getUTCDate() === day; }
function isCalendarDate(value: unknown): value is string { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && isCalendarDay(Number(value.slice(0,4)),Number(value.slice(5,7)),Number(value.slice(8,10))); }
function parseDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const parts=/^(\d{4})-(\d{2})-(\d{2})(?:$|T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$)/.exec(value);
  if (!parts || !isCalendarDay(Number(parts[1]),Number(parts[2]),Number(parts[3]))) return null;
  const date=new Date(value); return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
type UpdateFields = { columns: string[]; values: unknown[] };
const SOLO_STATUSES=['want_to_read','reading','finished','abandoned'];
function soloReadingFields(input: Record<string,unknown>, totalPages: number): UpdateFields | {error:string} {
  const fields: UpdateFields={columns:[],values:[]};
  if ('rating' in input) { if (!halfStar(input.rating)) return {error:'Nota inválida.'}; fields.columns.push('rating'); fields.values.push(input.rating); }
  if ('status' in input) { if (typeof input.status !== 'string' || !SOLO_STATUSES.includes(input.status)) return {error:'Status inválido.'}; fields.columns.push('status'); fields.values.push(input.status); }
  if ('currentPage' in input) { if (!page(input.currentPage,totalPages)) return {error:'Página inválida.'}; fields.columns.push('current_page'); fields.values.push(input.currentPage); }
  return fields;
}
function soloDateFields(input: Record<string,unknown>): UpdateFields | {error:string} {
  const fields: UpdateFields={columns:[],values:[]};
  if ('startedAt' in input) { const startedAt=parseDate(input.startedAt); if (!startedAt) return {error:'Data de início inválida.'}; fields.columns.push('started_at'); fields.values.push(startedAt); }
  if ('finishedAt' in input) { const finishedAt=input.finishedAt === null ? null : parseDate(input.finishedAt); if (finishedAt === null && input.finishedAt !== null) return {error:'Data de término inválida.'}; fields.columns.push('finished_at'); fields.values.push(finishedAt); }
  return fields;
}
function soloFields(input: Record<string,unknown>, totalPages: number): UpdateFields | {error:string} {
  const reading=soloReadingFields(input,totalPages); if ('error' in reading) return reading;
  const dates=soloDateFields(input); if ('error' in dates) return dates;
  const columns=[...reading.columns,...dates.columns],values=[...reading.values,...dates.values];
  if (!dates.columns.includes('finished_at') && 'status' in input) { columns.push('finished_at'); values.push(input.status === 'finished' ? now() : null); }
  return {columns,values};
}
function fieldValue(fields: UpdateFields, column: string): unknown { return fields.columns.includes(column) ? fields.values[fields.columns.indexOf(column)] : undefined; }
function coverTheme(value: unknown): string { return ['sebo_creme','noturno_tinta','risografia_terracota','floresta_classico'].includes(String(value)) ? String(value) : 'sebo_creme'; }
async function rateLimited(db: D1Database, clientHash: string, minute: number): Promise<boolean | null> {
  try {
    await db.prepare('DELETE FROM search_rate_limits WHERE minute<?').bind(minute-1).run();
    const limit=await db.prepare('INSERT INTO search_rate_limits (client_hash,minute,requests) VALUES (?,?,1) ON CONFLICT(client_hash,minute) DO UPDATE SET requests=requests+1 RETURNING requests').bind(clientHash,minute).first<{requests:number}>();
    return limit ? limit.requests > 30 : null;
  } catch (error) { console.error('[search-rate-limiter]', error instanceof Error ? error.message : String(error)); return null; }
}
async function isbnBook(isbn: string): Promise<Record<string,unknown> | null> {
  try {
    const response=await fetch(`https://brasilapi.com.br/api/isbn/v1/${encodeURIComponent(isbn)}`,{signal:AbortSignal.timeout(4000)});
    if (!response.ok) return null;
    const item=await response.json() as Record<string,unknown>;
    if (!item.title || item.page_count === 0) return null;
    return {externalId:String(item.isbn || isbn),title:item.title,author:Array.isArray(item.authors) ? item.authors[0] || 'Autoria desconhecida' : 'Autoria desconhecida',totalPages:typeof item.page_count === 'number' && item.page_count > 0 ? item.page_count : null,year:item.year || null,isbn:item.isbn || null,publisher:item.publisher || null,source:'brasil_api'};
  } catch { return null; }
}
async function member(db: D1Database, clubId: string, userId: string) { return db.prepare('SELECT m.current_page, b.total_pages, b.title AS book_title, b.author AS book_author, b.cover_theme AS book_cover_theme, c.active_book_id FROM club_members m JOIN clubs c ON c.id=m.club_id JOIN books b ON b.id=c.active_book_id WHERE m.club_id=? AND m.user_id=? AND c.archived_at IS NULL').bind(clubId,userId).first<{current_page:number;total_pages:number;book_title:string;book_author:string;book_cover_theme:string;active_book_id:string}>(); }
function wallStatements(db: D1Database,{clubId,userId}:{clubId:string;userId:string}) {
  return [
    db.prepare("SELECT n.id,n.page,n.body,n.tone,n.author_id,n.created_at FROM reading_notes n JOIN club_members m ON m.club_id=n.club_id JOIN clubs c ON c.id=n.club_id WHERE n.club_id=? AND m.user_id=? AND n.book_id=c.active_book_id AND n.deleted_at IS NULL AND ((n.visibility='club' AND n.page<=m.current_page) OR (n.visibility='private' AND n.author_id=?)) ORDER BY n.page,n.created_at").bind(clubId,userId,userId),
    db.prepare("SELECT n.page,COUNT(*) AS count FROM reading_notes n JOIN club_members m ON m.club_id=n.club_id JOIN clubs c ON c.id=n.club_id WHERE n.club_id=? AND m.user_id=? AND n.book_id=c.active_book_id AND n.visibility='club' AND n.deleted_at IS NULL AND n.page>m.current_page GROUP BY n.page ORDER BY n.page").bind(clubId,userId),
  ];
}
async function wall(db: D1Database,{clubId,userId}:{clubId:string;userId:string}) {
  const [unlocked,locked]=wallStatements(db,{clubId,userId});
  return {unlocked:(await unlocked.all()).results,lockedTeasers:(await locked.all()).results};
}
async function googleProfile({code,clientId,secret,redirect}: {code:string;clientId:string;secret:string;redirect:string}) {
  const tokenResponse=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:clientId,client_secret:secret,redirect_uri:redirect,grant_type:'authorization_code'}),signal:AbortSignal.timeout(4000)});
  if (!tokenResponse.ok) throw new Error('Autenticação indisponível.');
  const tokens=await tokenResponse.json() as {access_token?:string}; if (!tokens.access_token) throw new Error('Autenticação inválida.');
  const response=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:`Bearer ${tokens.access_token}`},signal:AbortSignal.timeout(4000)});
  if (!response.ok) throw new Error('Autenticação indisponível.');
  const info=await response.json() as {sub?:unknown;name?:unknown}; const subject=label(info.sub,200),displayName=label(info.name) || 'Leitor';
  if (!subject) throw new Error('Autenticação inválida.');
  return {subject,displayName};
}
async function googleUser(db:D1Database, {subject,displayName}: {subject:string;displayName:string}): Promise<string> {
  const existing=await db.prepare("SELECT id FROM users WHERE auth_provider='google' AND auth_subject=?").bind(subject).first<{id:string}>();
  if (existing) return existing.id;
  const userId=id(),timestamp=now();
  await db.prepare("INSERT INTO users (id,auth_provider,auth_subject,display_name,handle,created_at,updated_at) VALUES (?,'google',?,?,?,?,?)").bind(userId,subject,displayName,`@${userId.slice(0,8)}`,timestamp,timestamp).run();
  return userId;
}
app.use('/api/*',async (c,next) => { await next(); c.header('Cache-Control','private, no-store'); c.header('Vary','Origin, Cookie'); });
app.use('/api/*',async (c,next) => {
  const origin=c.req.header('Origin');
  const localOrigins=['http://localhost:4173','http://127.0.0.1:4173','http://localhost:5173','http://127.0.0.1:5173'];
  if (origin && origin !== c.env.APP_BASE_URL.replace(/\/$/,'') && !(localHost(c.req.url) && localOrigins.includes(origin))) return c.json({error:'Origem não autorizada.'},403);
  if (origin) { c.header('Access-Control-Allow-Origin',origin); c.header('Access-Control-Allow-Credentials','true'); c.header('Vary','Origin, Cookie'); }
  if (c.req.method === 'OPTIONS') { c.header('Access-Control-Allow-Methods','GET, POST, PUT, PATCH, DELETE, OPTIONS'); c.header('Access-Control-Allow-Headers','Content-Type'); return c.body(null,204); }
  return next();
});
app.get('/api/health',async c => { try { await c.env.DB.prepare('SELECT 1').first(); return c.json({status:'ok',db:'ok'}); } catch { return c.json({status:'error',db:'error'},503); } });
app.post('/api/auth/guest',async c => {
  const input=await body(c.req.raw); const displayName=label(input.displayName);
  if (!displayName) return c.json({error:'Nome inválido.'},400);
  const userId=id(), token=crypto.randomUUID()+crypto.randomUUID(), timestamp=now();
  await c.env.DB.batch([c.env.DB.prepare('INSERT INTO users (id,auth_provider,display_name,handle,created_at,updated_at) VALUES (?,?,?,?,?,?)').bind(userId,'guest',displayName,`@${userId.slice(0,8)}`,timestamp,timestamp),c.env.DB.prepare('INSERT INTO sessions (id_hash,user_id,expires_at,last_seen_at,created_at) VALUES (?,?,?,?,?)').bind(await digest(token),userId,new Date(Date.now()+30*86400000).toISOString(),timestamp,timestamp)]);
  setCookie(c,'fitilho_session',token,{httpOnly:true,secure:secureCookie(c.req.url),sameSite:'Lax',path:'/',maxAge:30*86400});
  return c.json({id:userId,displayName},201);
});
app.get('/api/auth/google',c => {
  if (!c.env.GOOGLE_CLIENT_ID || !c.env.GOOGLE_CLIENT_SECRET) return c.json({error:'Google OAuth ainda não configurado.'},501);
  const state=crypto.randomUUID()+crypto.randomUUID(); const redirect=new URL('/api/auth/google/callback',c.req.url).toString();
  setCookie(c,'fitilho_oauth_state',state,{httpOnly:true,secure:secureCookie(c.req.url),sameSite:'Lax',path:'/api/auth/google',maxAge:600});
  const params=new URLSearchParams({client_id:c.env.GOOGLE_CLIENT_ID,redirect_uri:redirect,response_type:'code',scope:'openid profile email',state});
  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});
app.get('/api/auth/google/callback',async c => {
  const code=c.req.query('code'),state=c.req.query('state'),expected=getCookie(c,'fitilho_oauth_state');
  deleteCookie(c,'fitilho_oauth_state',{path:'/api/auth/google',secure:secureCookie(c.req.url)});
  if (!c.env.GOOGLE_CLIENT_ID || !c.env.GOOGLE_CLIENT_SECRET) return c.json({error:'Google OAuth ainda não configurado.'},501);
  if (!code || !state || !expected || state !== expected) return c.json({error:'Sessão de autenticação inválida.'},400);
  const redirect=new URL('/api/auth/google/callback',c.req.url).toString();
  try {
    const profile=await googleProfile({code,clientId:c.env.GOOGLE_CLIENT_ID,secret:c.env.GOOGLE_CLIENT_SECRET,redirect});
    const userId=await googleUser(c.env.DB,profile), timestamp=now();
    const token=crypto.randomUUID()+crypto.randomUUID(); await c.env.DB.prepare('INSERT INTO sessions (id_hash,user_id,expires_at,last_seen_at,created_at) VALUES (?,?,?,?,?)').bind(await digest(token),userId,new Date(Date.now()+30*86400000).toISOString(),timestamp,timestamp).run();
    setCookie(c,'fitilho_session',token,{httpOnly:true,secure:secureCookie(c.req.url),sameSite:'Lax',path:'/',maxAge:30*86400}); return c.redirect(c.env.APP_BASE_URL);
  } catch { return c.json({error:'Autenticação indisponível.'},503); }
});
app.use('/api/*',async (c,next) => {
  if (c.req.path === '/api/books/search' || c.req.path === '/api/billing/webhook' || c.req.path === '/api/billing/checkout') return next();
  const token=getCookie(c,'fitilho_session');
  if (!token) return c.json({error:'Não autenticado.'},401);
  const session=await c.env.DB.prepare('SELECT user_id FROM sessions WHERE id_hash=? AND expires_at>?').bind(await digest(token),now()).first<{user_id:string}>();
  if (!session) return c.json({error:'Sessão expirada.'},401);
  c.set('userId',session.user_id); return next();
});
app.get('/api/auth/me',async c => c.json(await c.env.DB.prepare('SELECT id,display_name,handle,auth_provider FROM users WHERE id=?').bind(c.get('userId')).first()));
app.get('/api/me',async c => c.json(await c.env.DB.prepare('SELECT id,display_name,handle,auth_provider FROM users WHERE id=?').bind(c.get('userId')).first()));
app.post('/api/auth/logout',async c => { const token=getCookie(c,'fitilho_session'); if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE id_hash=?').bind(await digest(token)).run(); deleteCookie(c,'fitilho_session',{path:'/',secure:secureCookie(c.req.url)}); return c.json({ok:true}); });
app.get('/api/solo',async c => {
  const userId=c.get('userId');
  const records=await c.env.DB.prepare('SELECT s.*,b.title,b.author,b.total_pages,b.cover_theme,b.edition_label FROM solo_readings s JOIN books b ON b.id=s.book_id WHERE s.user_id=?').bind(userId).all<Record<string,unknown>>();
  const readings=await Promise.all(records.results.map(async row => {
    const notes=await c.env.DB.prepare("SELECT id,page,body,tone,is_quote,created_at AS createdAt FROM reading_notes WHERE solo_reading_id=? AND author_id=? AND visibility='private' AND deleted_at IS NULL ORDER BY page,created_at").bind(row.id,userId).all<Record<string,unknown>>();
    const normalizedNotes=notes.results.map(note => ({id:note.id,page:note.page,body:note.body,quote:note.is_quote === 1,tone:note.tone ?? null,createdAt:note.createdAt}));
    return {id:row.id,book:{title:row.title,author:row.author,totalPages:row.total_pages,editionLabel:row.edition_label,coverTheme:row.cover_theme},currentPage:row.current_page,status:row.status,rating:row.rating ?? null,startedAt:row.started_at,updatedAt:row.updated_at,...(row.finished_at ? {finishedAt:row.finished_at} : {}),notes:normalizedNotes};
  }));
  return c.json(readings);
});
app.post('/api/solo',async c => {
  const input=await body(c.req.raw); const book=typeof input.book === 'object' && input.book ? input.book as Record<string,unknown> : {}; const title=label(book.title), author=label(book.author), total=book.totalPages;
  if (!title || !author || !page(total,100000) || total === 0) return c.json({error:'Livro inválido.'},400);
  const fields=soloFields(input,total); if ('error' in fields) return c.json({error:fields.error},400);
  const bookId=id(), readingId=id(), timestamp=now(), currentPage=fieldValue(fields,'current_page') ?? 0, status=fieldValue(fields,'status') ?? 'reading', rating=fieldValue(fields,'rating') ?? null, startedAt=fieldValue(fields,'started_at') ?? timestamp, finishedAt=fieldValue(fields,'finished_at') ?? null;
  await c.env.DB.batch([c.env.DB.prepare('INSERT INTO books (id,title,author,total_pages,cover_theme,created_at) VALUES (?,?,?,?,?,?)').bind(bookId,title,author,total,coverTheme(book.coverTheme),timestamp),c.env.DB.prepare('INSERT INTO solo_readings (id,user_id,book_id,status,current_page,rating,started_at,finished_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)').bind(readingId,c.get('userId'),bookId,status,currentPage,rating,startedAt,finishedAt,timestamp)]);
  return c.json({id:readingId,bookId,currentPage,status,rating,startedAt,finishedAt,updatedAt:timestamp},201);
});
app.patch('/api/solo/:id/progress',async c => {
  const reading=await c.env.DB.prepare('SELECT b.total_pages FROM solo_readings s JOIN books b ON b.id=s.book_id WHERE s.id=? AND s.user_id=?').bind(c.req.param('id'),c.get('userId')).first<{total_pages:number}>();
  if (!reading) return c.json({error:'Leitura não encontrada.'},404);
  const input=await body(c.req.raw); if (!page(input.currentPage,reading.total_pages)) return c.json({error:'Página inválida.'},400);
  await c.env.DB.prepare('UPDATE solo_readings SET current_page=?,updated_at=? WHERE id=? AND user_id=?').bind(input.currentPage,now(),c.req.param('id'),c.get('userId')).run(); return c.json({currentPage:input.currentPage});
});
app.patch('/api/solo/:id',async c => {
  const reading=await c.env.DB.prepare('SELECT b.total_pages FROM solo_readings s JOIN books b ON b.id=s.book_id WHERE s.id=? AND s.user_id=?').bind(c.req.param('id'),c.get('userId')).first<{total_pages:number}>();
  if (!reading) return c.json({error:'Leitura não encontrada.'},404);
  const input=await body(c.req.raw),fields=soloFields(input,reading.total_pages);
  if ('error' in fields) return c.json({error:fields.error},400);
  if (!fields.columns.length) return c.json({error:'Nada para atualizar.'},400);
  const timestamp=now();
  await c.env.DB.prepare(`UPDATE solo_readings SET ${fields.columns.map(column => `${column}=?`).join(',')},updated_at=? WHERE id=? AND user_id=?`).bind(...fields.values,timestamp,c.req.param('id'),c.get('userId')).run();
  const row=await c.env.DB.prepare('SELECT id,status,current_page,rating,started_at,finished_at,updated_at FROM solo_readings WHERE id=? AND user_id=?').bind(c.req.param('id'),c.get('userId')).first<{id:string;status:string;current_page:number;rating:number|null;started_at:string;finished_at:string|null;updated_at:string}>();
  if (!row) return c.json({error:'Leitura não encontrada.'},404);
  return c.json({id:row.id,status:row.status,currentPage:row.current_page,rating:row.rating,startedAt:row.started_at,finishedAt:row.finished_at,updatedAt:row.updated_at});
});
app.post('/api/solo/:id/notes',async c => {
  const reading=await c.env.DB.prepare('SELECT s.book_id,b.total_pages FROM solo_readings s JOIN books b ON b.id=s.book_id WHERE s.id=? AND s.user_id=?').bind(c.req.param('id'),c.get('userId')).first<{book_id:string;total_pages:number}>();
  if (!reading) return c.json({error:'Leitura não encontrada.'},404);
  const input=await body(c.req.raw), text=label(input.body,2000); if (!text || !page(input.page,reading.total_pages) || input.page === 0 || !tone(input.tone)) return c.json({error:'Nota inválida.'},400);
  const noteId=id(),toneValue=input.tone ?? null,isQuote=input.quote === true ? 1 : 0,timestamp=now(); await c.env.DB.prepare("INSERT INTO reading_notes (id,author_id,book_id,solo_reading_id,visibility,page,body,tone,is_quote,created_at) VALUES (?,?,?,?,'private',?,?,?,?,?)").bind(noteId,c.get('userId'),reading.book_id,c.req.param('id'),input.page,text,toneValue,isQuote,timestamp).run(); return c.json({id:noteId,page:input.page,body:text,tone:toneValue,quote:isQuote === 1,createdAt:timestamp},201);
});
app.delete('/api/solo/:id/notes/:noteId',async c => {
  const result=await c.env.DB.prepare("UPDATE reading_notes SET deleted_at=? WHERE id=? AND solo_reading_id=? AND author_id=? AND visibility='private' AND deleted_at IS NULL").bind(now(),c.req.param('noteId'),c.req.param('id'),c.get('userId')).run();
  return result.meta.changes === 1 ? c.json({ok:true}) : c.json({error:'Nota não encontrada.'},404);
});
app.get('/api/clubs',async c => {
  const rows=await c.env.DB.prepare('SELECT c.id,c.name,c.tagline,c.invite_code,m.current_page,b.total_pages,b.title AS book_title,b.author AS book_author,b.cover_theme AS book_cover_theme,cm.target_page AS milestone_page,cm.target_date AS milestone_date FROM clubs c JOIN club_members m ON m.club_id=c.id JOIN books b ON b.id=c.active_book_id LEFT JOIN club_milestones cm ON cm.club_id=c.id WHERE m.user_id=? AND c.archived_at IS NULL').bind(c.get('userId')).all<Record<string,unknown>>();
  return c.json(rows.results.map(({milestone_page,milestone_date,...row}) => ({...row,milestone:milestone_page ? {targetPage:milestone_page,targetDate:milestone_date} : null})));
});
app.get('/api/clubs/:id',async c => {
  const clubId=c.req.param('id'),userId=c.get('userId'),m=await member(c.env.DB,clubId,userId); if (!m) return c.json({error:'Acesso negado.'},403);
  const club=await c.env.DB.prepare('SELECT c.id,c.name,c.tagline,cm.target_page AS milestone_page,cm.target_date AS milestone_date FROM clubs c LEFT JOIN club_milestones cm ON cm.club_id=c.id WHERE c.id=?').bind(clubId).first<{id:string;name:string;tagline:string;milestone_page:number|null;milestone_date:string|null}>(); if (!club) return c.json({error:'Acesso negado.'},403);
  const candidates=await c.env.DB.prepare("SELECT c.id,c.title,c.author,c.total_pages,c.pitch,c.cover_theme,u.display_name AS suggested_by,c.created_at,COUNT(v.user_id) AS votes_count,MAX(CASE WHEN v.user_id=? THEN 1 ELSE 0 END) AS voted_by_me FROM book_candidates c JOIN users u ON u.id=c.suggested_by_user_id LEFT JOIN candidate_votes v ON v.candidate_id=c.id WHERE c.club_id=? AND c.status='open' GROUP BY c.id ORDER BY votes_count DESC,c.created_at ASC,c.id ASC").bind(userId,clubId).all<{id:string;title:string;author:string;total_pages:number;pitch:string;cover_theme:string;suggested_by:string;created_at:string;votes_count:number;voted_by_me:number}>();
  return c.json({id:club.id,name:club.name,tagline:club.tagline,currentPage:m.current_page,book:{title:m.book_title,author:m.book_author,totalPages:m.total_pages,coverTheme:m.book_cover_theme},milestone:club.milestone_page ? {targetPage:club.milestone_page,targetDate:club.milestone_date} : null,candidates:candidates.results.map(row => ({id:row.id,title:row.title,author:row.author,totalPages:row.total_pages,pitch:row.pitch,coverTheme:row.cover_theme,suggestedBy:row.suggested_by,createdAt:row.created_at,votesCount:row.votes_count,votedByMe:row.voted_by_me === 1}))});
});
app.put('/api/clubs/:id/milestone',async c => {
  const clubId=c.req.param('id'),userId=c.get('userId'),m=await member(c.env.DB,clubId,userId); if (!m) return c.json({error:'Acesso negado.'},403);
  const input=await body(c.req.raw),targetPage=input.targetPage,targetDate=input.targetDate;
  if (input.clear === true || (targetPage === null && targetDate === null)) { await c.env.DB.prepare('DELETE FROM club_milestones WHERE club_id=?').bind(clubId).run(); return c.json({milestone:null}); }
  if (!page(targetPage,m.total_pages) || targetPage < 1 || !isCalendarDate(targetDate)) return c.json({error:'Meta inválida.'},400);
  const timestamp=now();
  const result=await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO club_milestones (club_id,target_page,target_date,updated_at) VALUES (?,?,?,?) ON CONFLICT(club_id) DO UPDATE SET target_page=excluded.target_page,target_date=excluded.target_date,updated_at=excluded.updated_at').bind(clubId,targetPage,targetDate,timestamp),
    c.env.DB.prepare('DELETE FROM club_milestones WHERE club_id=? AND target_page>(SELECT total_pages FROM books WHERE id=(SELECT active_book_id FROM clubs WHERE id=?))').bind(clubId,clubId),
  ]);
  if (result[1].meta.changes) return c.json({error:'Meta maior que o livro atual.'},409);
  return c.json({milestone:{targetPage,targetDate}});
});
app.post('/api/clubs',async c => {
  const input=await body(c.req.raw); const book=typeof input.book === 'object' && input.book ? input.book as Record<string,unknown> : {}; const name=label(input.name),title=label(book.title),author=label(book.author),total=book.totalPages;
  if (!name || !title || !author || !page(total,100000) || total === 0) return c.json({error:'Clube inválido.'},400);
  const clubId=id(),bookId=id(),inviteCode=crypto.randomUUID().replaceAll('-',''),timestamp=now(),user=c.get('userId');
  await c.env.DB.batch([c.env.DB.prepare('INSERT INTO books (id,title,author,total_pages,cover_theme,created_at) VALUES (?,?,?,?,?,?)').bind(bookId,title,author,total,coverTheme(book.coverTheme),timestamp),c.env.DB.prepare('INSERT INTO clubs (id,owner_id,name,active_book_id,invite_code,created_at) VALUES (?,?,?,?,?,?)').bind(clubId,user,name,bookId,inviteCode,timestamp),c.env.DB.prepare('INSERT INTO club_members (club_id,user_id,role,joined_at,updated_at) VALUES (?,?,?,?,?)').bind(clubId,user,'owner',timestamp,timestamp)]);
  return c.json({id:clubId,inviteCode},201);
});
app.post('/api/clubs/join/:inviteCode',async c => {
  const club=await c.env.DB.prepare('SELECT id FROM clubs WHERE invite_code=? AND invite_enabled=1 AND archived_at IS NULL').bind(c.req.param('inviteCode')).first<{id:string}>();
  if (!club) return c.json({error:'Convite inválido.'},404);
  const timestamp=now(); await c.env.DB.prepare("INSERT OR IGNORE INTO club_members (club_id,user_id,role,joined_at,updated_at) VALUES (?,?,'member',?,?)").bind(club.id,c.get('userId'),timestamp,timestamp).run(); return c.json({id:club.id});
});
app.get('/api/clubs/:id/wall',async c => { const clubId=c.req.param('id'),userId=c.get('userId'),m=await member(c.env.DB,clubId,userId); if (!m) return c.json({error:'Acesso negado.'},403); return c.json({...await wall(c.env.DB,{clubId,userId}),total_pages:m.total_pages,book_title:m.book_title,book_author:m.book_author}); });
app.patch('/api/clubs/:id/progress',async c => {
  const clubId=c.req.param('id'),userId=c.get('userId'),m=await member(c.env.DB,clubId,userId); if (!m) return c.json({error:'Acesso negado.'},403);
  const input=await body(c.req.raw); if (!page(input.currentPage,m.total_pages)) return c.json({error:'Página inválida.'},400);
  const result=await c.env.DB.batch([
    c.env.DB.prepare('UPDATE club_members SET current_page=?,updated_at=? WHERE club_id=? AND user_id=?').bind(input.currentPage,now(),clubId,userId),
    ...wallStatements(c.env.DB,{clubId,userId}),
  ]);
  return c.json({currentPage:input.currentPage,progressPercent:Math.floor(input.currentPage*100/m.total_pages),isNextBookVoteOpen:input.currentPage*100>=m.total_pages*80,unlocked:result[1].results,lockedTeasers:result[2].results});
});
app.post('/api/clubs/:id/notes',async c => {
  const clubId=c.req.param('id'),userId=c.get('userId'),m=await member(c.env.DB,clubId,userId); if (!m) return c.json({error:'Acesso negado.'},403);
  const input=await body(c.req.raw),text=label(input.body,2000); if (!text || !page(input.page,m.total_pages) || input.page === 0 || input.page > m.current_page || !tone(input.tone)) return c.json({error:'Nota inválida.'},400);
  const noteId=id(); await c.env.DB.prepare("INSERT INTO reading_notes (id,author_id,book_id,club_id,visibility,page,body,tone,created_at) VALUES (?,?,?,?,'club',?,?,?,?)").bind(noteId,userId,m.active_book_id,clubId,input.page,text,label(input.tone)||null,now()).run(); return c.json({id:noteId},201);
});
app.post('/api/clubs/:id/notes/:noteId/react',async c => {
  const clubId=c.req.param('id'),userId=c.get('userId'),m=await member(c.env.DB,clubId,userId); if (!m) return c.json({error:'Acesso negado.'},403);
  const input=await body(c.req.raw); if (!['senti_igual','boa_leitura','marquei'].includes(String(input.kind))) return c.json({error:'Reação inválida.'},400);
  const result=await c.env.DB.prepare("INSERT INTO note_reactions (note_id,user_id,reaction_key,created_at) SELECT n.id,m.user_id,?,? FROM reading_notes n JOIN club_members m ON m.club_id=n.club_id JOIN clubs c ON c.id=n.club_id AND n.book_id=c.active_book_id WHERE n.id=? AND n.club_id=? AND m.user_id=? AND n.visibility='club' AND n.deleted_at IS NULL AND n.page<=m.current_page ON CONFLICT(note_id,user_id,reaction_key) DO UPDATE SET reaction_key=excluded.reaction_key").bind(input.kind,now(),c.req.param('noteId'),clubId,userId).run();
  if (!result.meta.changes) return c.json({error:'Nota indisponível.'},403);
  return c.json({ok:true});
});
app.post('/api/clubs/:id/candidates',async c => {
  const clubId=c.req.param('id'),userId=c.get('userId'),m=await member(c.env.DB,clubId,userId); if (!m) return c.json({error:'Acesso negado.'},403);
  const input=await body(c.req.raw),title=label(input.title),author=label(input.author),pitch=label(input.pitch ?? '',280),total=input.totalPages;
  if (!title || !author || !page(total,100000) || total === 0 || (input.pitch != null && !pitch && String(input.pitch).trim() !== '')) return c.json({error:'Sugestão inválida.'},400);
  const candidateId=id(); await c.env.DB.prepare("INSERT INTO book_candidates (id,club_id,title,author,total_pages,pitch,cover_theme,suggested_by_user_id,status,created_at) VALUES (?,?,?,?,?,?,?,?,'open',?)").bind(candidateId,clubId,title,author,total,pitch,coverTheme(input.coverTheme),userId,now()).run(); return c.json({id:candidateId},201);
});
app.post('/api/clubs/:id/candidates/:candidateId/vote',async c => {
  const clubId=c.req.param('id'),candidateId=c.req.param('candidateId'),userId=c.get('userId'),m=await member(c.env.DB,clubId,userId); if (!m) return c.json({error:'Acesso negado.'},403);
  const candidate=await c.env.DB.prepare("SELECT id FROM book_candidates WHERE id=? AND club_id=? AND status='open'").bind(candidateId,clubId).first<{id:string}>(); if (!candidate) return c.json({error:'Sugestão não encontrada.'},404);
  const existing=await c.env.DB.prepare('SELECT 1 AS voted FROM candidate_votes WHERE candidate_id=? AND user_id=?').bind(candidateId,userId).first<{voted:number}>(),voted=!existing;
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM candidate_votes WHERE user_id=? AND candidate_id IN (SELECT id FROM book_candidates WHERE club_id=? AND id<>?)').bind(userId,clubId,candidateId),
    voted ? c.env.DB.prepare('INSERT OR IGNORE INTO candidate_votes (candidate_id,user_id,created_at) VALUES (?,?,?)').bind(candidateId,userId,now()) : c.env.DB.prepare('DELETE FROM candidate_votes WHERE candidate_id=? AND user_id=?').bind(candidateId,userId),
  ]);
  return c.json({voted});
});
app.post('/api/clubs/:id/candidates/:candidateId/promote',async c => {
  const clubId=c.req.param('id'),userId=c.get('userId'),m=await member(c.env.DB,clubId,userId); if (!m) return c.json({error:'Acesso negado.'},403);
  const candidate=await c.env.DB.prepare("SELECT title,author,total_pages,cover_theme FROM book_candidates WHERE id=? AND club_id=? AND status='open'").bind(c.req.param('candidateId'),clubId).first<{title:string;author:string;total_pages:number;cover_theme:string}>(); if (!candidate) return c.json({error:'Sugestão não encontrada.'},404);
  const bookId=id(),timestamp=now();
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO books (id,title,author,total_pages,cover_theme,edition_label,created_at) VALUES (?,?,?,?,?,'',?)").bind(bookId,candidate.title,candidate.author,candidate.total_pages,candidate.cover_theme,timestamp),
    c.env.DB.prepare('UPDATE clubs SET active_book_id=? WHERE id=?').bind(bookId,clubId),
    c.env.DB.prepare('UPDATE club_members SET current_page=0,updated_at=? WHERE club_id=?').bind(timestamp,clubId),
    c.env.DB.prepare('DELETE FROM candidate_votes WHERE candidate_id IN (SELECT id FROM book_candidates WHERE club_id=?)').bind(clubId),
    c.env.DB.prepare('DELETE FROM book_candidates WHERE club_id=?').bind(clubId),
    c.env.DB.prepare('DELETE FROM club_milestones WHERE club_id=?').bind(clubId),
  ]);
  return c.json({bookId});
});
app.get('/api/books/search',async c => {
  const query=(c.req.query('q') || '').trim(); if (query.length < 2 || query.length > 100) return c.json({items:[],degraded:false},400);
  const minute=Math.floor(Date.now()/60000),clientHash=await digest(c.req.header('CF-Connecting-IP') || 'unknown');
  const limited=await rateLimited(c.env.DB,clientHash,minute);
  if (limited) return c.json({error:'Muitas buscas. Tente novamente em instantes.'},429);
  const degraded=limited === null;
  const isbn=query.replace(/[\s-]/g,'');
  try {
    if (/^(?:\d{13}|\d{9}[\dXx])$/.test(isbn)) { const book=await isbnBook(isbn); if (book) return c.json({items:[book],degraded}); }
    const response=await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=10&fields=key,title,author_name,first_publish_year,number_of_pages_median,isbn,publisher`,{signal:AbortSignal.timeout(4000)}); if (!response.ok) throw new Error('Busca indisponível.');
    const data=await response.json() as {docs?: Record<string,unknown>[]}; const docs=Array.isArray(data.docs) ? data.docs : [];
    const items=docs.filter(item => item.number_of_pages_median !== 0 && typeof item.title === 'string' && typeof item.key === 'string').map(item => ({externalId:item.key,title:item.title,author:Array.isArray(item.author_name) ? item.author_name[0] || 'Autoria desconhecida' : 'Autoria desconhecida',totalPages:typeof item.number_of_pages_median === 'number' && item.number_of_pages_median > 0 ? item.number_of_pages_median : null,year:item.first_publish_year || null,isbn:Array.isArray(item.isbn) ? item.isbn[0] : null,publisher:Array.isArray(item.publisher) ? item.publisher[0] : null,source:'open_library'}));
    return c.json({items,degraded});
  } catch { return c.json({items:[],degraded:true}); }
});
app.post('/api/billing/checkout',c => c.json({error:'Pagamento indisponível.'},501));
app.post('/api/billing/webhook',async c => {
  const secret=c.env.BILLING_WEBHOOK_SECRET, signature=c.req.header('x-signature') || ''; if (!secret || !/^[a-f0-9]{64}$/i.test(signature)) return c.json({error:'Assinatura inválida.'},401);
  const raw=await c.req.text(),key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  const bytes=new Uint8Array(signature.match(/../g)!.map(pair => parseInt(pair,16))); if (!await crypto.subtle.verify('HMAC',key,bytes,new TextEncoder().encode(raw))) return c.json({error:'Assinatura inválida.'},401);
  let event: Record<string,unknown>; try { event=JSON.parse(raw); } catch { return c.json({error:'Evento inválido.'},400); }
  const eventId=label(event.id),provider=label(event.provider); if (!eventId || !provider) return c.json({error:'Evento inválido.'},400);
  const result=await c.env.DB.prepare('INSERT OR IGNORE INTO webhook_events (provider,event_id,processed_at) VALUES (?,?,?)').bind(provider,eventId,now()).run(); return c.json({ok:true,duplicate:result.meta.changes === 0});
});
export default app;
