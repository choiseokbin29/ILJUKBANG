import { env } from 'cloudflare:workers';
const categories=['일죽 소식','생활 알림','우리 동네 가게','일자리·장터','빈집·임대'];
const owner=()=>String((env as any).ADMIN_EMAIL||'').toLowerCase();
function identity(r:Request){return {id:r.headers.get('oai-authenticated-user-id'),admin:!!owner() && r.headers.get('oai-authenticated-user-email')?.toLowerCase()===owner()}}
const out=(data:any,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export async function GET(r:Request){
 const u=identity(r),db=(env as any).DB,url=new URL(r.url),mode=url.searchParams.get('mode');
 if(mode==='admin'&&!u.admin)return out({error:'관리자 권한이 필요합니다.'},403);
 if(mode==='mine'&&!u.id)return out({error:'로그인이 필요합니다.'},401);
 const sql=mode==='admin'?'SELECT * FROM posts ORDER BY created_at DESC LIMIT 200':mode==='mine'?'SELECT * FROM posts WHERE author_id=? ORDER BY created_at DESC LIMIT 100':"SELECT id,category,title,body,source_url,author_name,status,created_at,checked_at,closed FROM posts WHERE status='published' ORDER BY created_at DESC LIMIT 200";
 const q=db.prepare(sql);const data=await (mode==='mine'?q.bind(u.id):q).all();
 return out({posts:data.results,admin:u.admin,signedIn:!!u.id});
}
export async function POST(r:Request){
 const u=identity(r);if(!u.id)return out({error:'로그인 후 등록할 수 있습니다.'},401);
 if(r.headers.get('origin')!==new URL(r.url).origin)return out({error:'허용되지 않은 요청입니다.'},403);
 if(Number(r.headers.get('content-length')||0)>40000)return out({error:'내용이 너무 깁니다.'},413);
 let b:any;try{b=await r.json()}catch{return out({error:'입력을 확인해주세요.'},400)}
 const title=String(b.title||'').trim(),body=String(b.body||'').trim(),name=String(b.author_name||'이웃').trim(),source=String(b.source_url||'').trim();
 if(!categories.includes(b.category)||title.length<2||title.length>100||body.length<10||body.length>5000||name.length>30||b.consent!==true)return out({error:'분야, 제목, 내용과 공개 동의를 확인해주세요.'},400);
 if(source){try{const x=new URL(source);if(!['http:','https:'].includes(x.protocol))throw 0}catch{return out({error:'출처는 http 또는 https 주소로 입력해주세요.'},400)}}
 const db=(env as any).DB;const count=await db.prepare("SELECT COUNT(*) AS n FROM posts WHERE author_id=? AND created_at>?").bind(u.id,new Date(Date.now()-3600000).toISOString()).first();if(count.n>=20)return out({error:'등록이 많습니다. 잠시 후 다시 시도해주세요.'},429);
 const id=crypto.randomUUID();await db.prepare('INSERT INTO posts(id,category,title,body,source_url,author_id,author_name,created_at) VALUES(?,?,?,?,?,?,?,?)').bind(id,b.category,title,body,source,u.id,name,new Date().toISOString()).run();return out({id,status:'pending'},201);
}
export async function PATCH(r:Request){
 const u=identity(r);if(!u.id||!u.admin)return out({error:'관리자 권한이 필요합니다.'},403);
 if(r.headers.get('origin')!==new URL(r.url).origin)return out({error:'허용되지 않은 요청입니다.'},403);
 let b:any;try{b=await r.json()}catch{return out({error:'잘못된 입력입니다.'},400)}
 if(!['published','rejected','closed','archived'].includes(b.action)||typeof b.id!=='string')return out({error:'잘못된 상태입니다.'},400);
 const db=(env as any).DB,now=new Date().toISOString();const post=await db.prepare('SELECT id FROM posts WHERE id=?').bind(b.id).first();if(!post)return out({error:'글을 찾을 수 없습니다.'},404);
 await db.batch([b.action==='closed'?db.prepare('UPDATE posts SET closed=1, checked_at=? WHERE id=?').bind(now,b.id):db.prepare('UPDATE posts SET status=?, checked_at=? WHERE id=?').bind(b.action,now,b.id),db.prepare('INSERT INTO revisions VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),b.id,b.action,u.id,now)]);return out({ok:true});
}
