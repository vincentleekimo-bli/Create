import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { applyAction, createTrip, LedgerError } from "@/lib/ledger";
import type { Book, Trip } from "@/lib/ledger";
import { deleteTrip, listTrips } from "@/lib/trip-store";

export const dynamic="force-dynamic";
type Stored = {id:string;owner:string;version:number;body:string;last_op:string};
const uuid=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
function json(data:unknown,status=200){return Response.json(data,{status,headers:{"Cache-Control":"private, no-store","Vary":"Cookie"}})}
const error=(message:string,status:number)=>json({error:message},status);
function presented(row:Stored,user:string):Book{return {id:row.id,owner:row.owner===user,version:row.version,trip:JSON.parse(row.body) as Trip}}
function authorized(db:D1Database,id:string,user:string){
  return db.prepare("SELECT b.id,b.owner,b.version,b.body,b.last_op FROM travel_books b WHERE b.id=? AND (b.owner=? OR EXISTS(SELECT 1 FROM travel_editors e WHERE e.book_id=b.id AND e.user_id=?))").bind(id,user,user).first<Stored>();
}
function handleFailure(e:unknown){
  if(e instanceof LedgerError)return error(e.message,422);
  if(e instanceof SyntaxError||e instanceof TypeError)return error("送出的資料格式有誤。",400);
  console.error("Ledger request failed",e instanceof Error?e.name:"unexpected error");
  return error("暫時無法連上帳本，請稍後重試。",503);
}
async function hash(token:string){
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}
export async function GET(request:Request){
  try{
    const actor=await getChatGPTUser();
    if(!actor)return error("請先登入以使用自己的旅程。",401);
    const db=env.DB!;
    const {searchParams}=new URL(request.url);
    const id=searchParams.get("id");
    if(id){
      const row=await authorized(db,id,actor.userId);
      return row?json({book:presented(row,actor.userId)}):error("你尚未加入這個帳本。",404);
    }
    const books = await listTrips(db, actor.userId);
    if (searchParams.get("list") === "1") return json({books});
    const selected=books.find(b=>b.id===searchParams.get("selected"))??books[0];
    const row=selected?await authorized(db,selected.id,actor.userId):null;
    return json({books,book:row?presented(row,actor.userId):null});
  }catch(e){return handleFailure(e)}
}
export async function POST(request:Request){
  try{
    const actor=await getChatGPTUser();
    if(!actor)return error("請先登入以儲存旅程。",401);
    const origin=request.headers.get("origin");
    if(origin && origin!==new URL(request.url).origin)return error("請從旅帳頁面送出。",403);
    if(!request.headers.get("content-type")?.startsWith("application/json"))return error("請使用 JSON。",415);
    const raw=await request.text();
    if(raw.length>45000)return error("這筆紀錄的內容過長。",413);
    const p=JSON.parse(raw), user=actor.userId, db=env.DB!;
    if(p.type==="join"){
      if(typeof p.token!=="string"||!/^[a-f0-9]{64}$/.test(p.token))return error("邀請連結無效。",404);
      const key=await hash(p.token);
      // Conditional insert also checks the invitation at the moment of writing.
      await db.prepare("INSERT OR IGNORE INTO travel_editors(book_id,user_id) SELECT id,? FROM travel_books WHERE invite_hash=? AND owner<>?").bind(user,key,user).run();
      const bookId=await db.prepare("SELECT id FROM travel_books WHERE invite_hash=?").bind(key).first<string>("id");
      const row=bookId?await authorized(db,bookId,user):null;
      return row?json({book:presented(row,user)}):error("邀請已失效，請向旅程建立者索取新連結。",404);
    }
    if(!uuid(p.id))return error("旅程代號無效。",400);
    if(p.type==="create"){
      if(!uuid(p.op))return error("缺少操作代號。",400);
      const trip=createTrip(p.settings);
      await db.prepare("INSERT OR IGNORE INTO travel_books(id,owner,version,body,last_op) VALUES (?,?,1,?,?)").bind(p.id,user,JSON.stringify(trip),p.op).run();
      const row=await authorized(db,p.id,user);
      if(!row||row.owner!==user)return error("旅程代號已使用，請再建立一次。",409);
      return json({book:presented(row,user)},201);
    }
    const row=await authorized(db,p.id,user);
    if(!row)return error("找不到可存取的旅程。",404);
    if (p.type === "delete") {
      if (row.owner !== user) return error("只有旅程建立者能刪除旅程。",403);
      if (!Number.isSafeInteger(p.version) || p.version < 1) return error("缺少有效的旅程版本。",400);
      if (p.version !== row.version || !await deleteTrip(db,p.id,user,p.version)) {
        return error("旅程已有更新，尚未刪除。請核對最新內容後再試。",409);
      }
      return json({deleted:p.id});
    }
    if(p.type==="invite"||p.type==="close-sharing"){
      if(row.owner!==user)return error("只有旅程建立者能管理共編。",403);
      if(p.type==="close-sharing"){
        await db.batch([db.prepare("UPDATE travel_books SET invite_hash=NULL WHERE id=? AND owner=?").bind(p.id,user),
          db.prepare("DELETE FROM travel_editors WHERE book_id=?").bind(p.id)]);
        return json({closed:true});
      }
      const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
      await db.prepare("UPDATE travel_books SET invite_hash=? WHERE id=? AND owner=?").bind(await hash(token),p.id,user).run();
      return json({token});
    }
    if(p.type!=="update"||!uuid(p.op)||!Number.isSafeInteger(p.version))return error("更新內容無效。",400);
    if(row.last_op===p.op)return json({book:presented(row,user)});
    if(row.version!==p.version)return json({error:"帳本已有更新，請確認最新金額後再次儲存。",book:presented(row,user)},409);
    if(p.action?.type==="settings"&&row.owner!==user)return error("只有旅程建立者能修改旅程設定。",403);
    const body=JSON.stringify(applyAction(JSON.parse(row.body),p.action));
    if(body.length>1_650_000)return error("旅程紀錄已達容量上限。",413);
    const res=await db.prepare("UPDATE travel_books SET body=?,version=version+1,last_op=? WHERE id=? AND version=? AND (owner=? OR EXISTS(SELECT 1 FROM travel_editors e WHERE e.book_id=travel_books.id AND e.user_id=?))").bind(body,p.op,p.id,row.version,user,user).run();
    const fresh=await authorized(db,p.id,user);
    if(!fresh)return error("你已無法存取此帳本。",403);
    if(!res.meta.changes && fresh.last_op!==p.op)return json({error:"帳本剛由其他人更新，請確認後再次儲存。",book:presented(fresh,user)},409);
    return json({book:presented(fresh,user)});
  }catch(e){return handleFailure(e)}
}
