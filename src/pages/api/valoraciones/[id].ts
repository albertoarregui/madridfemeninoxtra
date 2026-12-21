import type { APIRoute } from 'astro';
import { createHmac } from 'node:crypto';
import { runtimeEnv } from '../../../lib/runtime-env';
import { ensureRatingsTable, ratingMatch, ratingPeople, ratingSummary, ratingsOpen } from '../../../lib/ratings';
export const prerender = false;
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const validId=(str:string|undefined)=>/^\d{1,8}$/.test(str||'')?Number(str):null;
const isPreview=()=>runtimeEnv('APP_ENV')!=='production';
const MAX_VOTERS_PER_ADDRESS=20;
const VOTER=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const addressKey=(request:Request,id:number)=>createHmac('sha256',String(runtimeEnv('TURSO_NEWS_AUTH_TOKEN')||'mfx')).update(`${id}:${request.headers.get('x-real-ip')||request.headers.get('x-forwarded-for')?.split(',')[0]||'anonymous'}`).digest('hex').slice(0,32);
export const POST: APIRoute=async({request,params,url})=>{
 const id=validId(params.id);if(!id)return json({error:'Partido no válido'},400);
 if(isPreview())return json({demo:true,message:'Vista previa: el voto no se guarda hasta publicar en producción.'});
 if(request.headers.get('origin')!==url.origin)return json({error:'Origen no permitido'},403);
 if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Formato incorrecto'},415);
 const text=await request.text();if(text.length>2000)return json({error:'Datos demasiado largos'},413);
 let body:any;try{body=JSON.parse(text);}catch{return json({error:'JSON inválido'},400);}
 const voter=String(body?.voter||'');if(!VOTER.test(voter))return json({error:'No se ha podido identificar tu navegador. Recarga la página.'},400);
 const voterId='web:'+voter;
 const match=await ratingMatch(id);if(!match)return json({error:'Partido no encontrado'},404);
 if(!ratingsOpen(match))return json({error:'La votación de este partido está cerrada.'},403);
 const scores=body?.scores;if(!Array.isArray(scores)||scores.length>25)return json({error:'Valoraciones no válidas'},400);
 const people=await ratingPeople(id);const allowed=new Set(people.map(x=>x.id));
 if(match.entrenador_id)allowed.add(-match.entrenador_id);
 const used=new Set<number>(),valid:{id:number;score:number;mvp:number}[]=[];
 let mvpCount=0;
 for(const entry of scores){
  const subject=Number(entry?.id),score=Number(entry?.score);
  if(!Number.isInteger(subject)||!allowed.has(subject)||used.has(subject)||!Number.isInteger(score)||score<1||score>10)return json({error:'Puntuación o participante no válido'},400);
  const mvp=entry.mvp===true?1:0;if(mvp && subject < 0)return json({error:'La MVP debe ser una jugadora'},400);
  if(mvp)mvpCount++;
  used.add(subject);valid.push({id:subject,score,mvp});
 }
 if(mvpCount>1)return json({error:'Elige una sola MVP'},400);
 try{
  const db=await ensureRatingsTable();
  const recentVote=await db.execute({sql:'SELECT updated_at FROM match_reader_ratings WHERE match_id=? AND user_id=? LIMIT 1',args:[id,voterId]});
  const lastUpdate=recentVote.rows[0]?.updated_at;
  if(lastUpdate) {
    const then=Date.parse(String(lastUpdate).replace(' ','T')+'Z');
    if(Number.isFinite(then)&&Date.now()-then<20_000)return json({error:'Espera unos segundos antes de modificar tu voto.'},429);
  }
  const address=addressKey(request,id);
  if(!lastUpdate){
    const near=await db.execute({sql:'SELECT COUNT(*) AS n FROM match_reader_voters WHERE match_id=? AND address=? AND user_id<>?',args:[id,address,voterId]});
    if(Number(near.rows[0]?.n)>=MAX_VOTERS_PER_ADDRESS)return json({error:'Se han recibido demasiados votos desde tu conexión.'},429);
  }
  const statements:any[]=[{sql:'DELETE FROM match_reader_ratings WHERE match_id=? AND user_id=?',args:[id,voterId]}];
  for(const entry of valid)statements.push({sql:'INSERT INTO match_reader_ratings(match_id,user_id,subject_id,score,is_mvp) VALUES(?,?,?,?,?)',args:[id,voterId,entry.id,entry.score,entry.mvp]});
  statements.push({sql:'INSERT OR IGNORE INTO match_reader_voters(match_id,user_id,address) VALUES(?,?,?)',args:[id,voterId,address]},{sql:"DELETE FROM match_reader_voters WHERE created_at<datetime('now','-7 days')",args:[]});
  await db.batch(statements,'write');
  return json({ok:true,aggregates:await ratingSummary(id)});
 }catch(e){console.error('[ratings-save]',e instanceof Error?e.message:'error');return json({error:'No se ha podido guardar el voto'},503);}
};
