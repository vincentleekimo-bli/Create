"use client";
import {useEffect,useRef,useState} from "react";
import { ArrowLeftRight, BookOpen, Check, CheckCircle2, ChevronDown, ChevronRight, Compass, Copy, Flag, HandCoins, ImageDown, LayoutDashboard, Link2, MapPinned, Menu, Pencil, Plus, ReceiptText, Settings2, Share2, Trash2, Wallet, X } from "lucide-react";
import {EXAMPLE} from "@/lib/example";
import {CURRENCIES,FUND,applyAction,createTrip,inputMoney,memberName,money,summarize,today} from "@/lib/ledger";
import type {Action,Book,Entry,Payment,TripInput} from "@/lib/ledger";
import {Avatar,CategoryIcon,ErrorBox,Logo,Modal} from "@/components/roam/ui";
import {ReportDialog} from "@/components/roam/report";
import {DepositForm,ExpenseForm,TripForm} from "@/components/roam/forms";
import {Entries,Funds,Overview,Settlements} from "@/components/roam/views";
import type {TabName} from "@/components/roam/views";

type DialogState={type:"export"|"create"|"settings"|"share"|"close-share"|"signin"|"select"}|{type:"deposit";person?:string;entry?:Entry}|{type:"expense";entry?:Entry}|{type:"detail"|"remove";entry:Entry}|{type:"payment";p:Payment}|{type:"join";token:string};
const NAV=[{id:"overview",label:"旅程總覽",short:"總覽",icon:LayoutDashboard},{id:"entries",label:"帳務明細",short:"明細",icon:ReceiptText},{id:"fund",label:"公款管理",short:"公款",icon:Wallet},{id:"settle",label:"旅程結算",short:"結算",icon:ArrowLeftRight}] as const;
type Item={id:string;title:string};
type Result={book?:Book|null;books?:Item[];token?:string;error?:string};
async function api(path:string,body?:unknown):Promise<{status:number;data:Result}>{
 const res=await fetch("/api/books"+path,{method:body?"POST":"GET",cache:"no-store",credentials:"same-origin",...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
 let data:Result;try{data=await res.json()}catch{throw new Error("暫時無法連上帳本，請確認網路後重試。")}
 return {status:res.status,data};
}
function readLocal(key:string,persistent=false){try{return (persistent?localStorage:sessionStorage).getItem(key)}catch{return null}}
function writeLocal(key:string,value:string,persistent=false){try{(persistent?localStorage:sessionStorage).setItem(key,value)}catch{}}
export default function Page(){
 const [book,setBook]=useState<Book>(EXAMPLE),[books,setBooks]=useState<Item[]>([]);
 const [tab,setTab]=useState<TabName>("overview"),[dialog,setDialog]=useState<DialogState|null>(null);
 const [auth,setAuth]=useState<"loading"|"yes"|"no"|"failed">("loading");
 const [error,setError]=useState(""),[busy,setBusy]=useState(false),[toast,setToast]=useState(""),[invite,setInvite]=useState("");
 const [pageError,setPageError]=useState(""),[drawer,setDrawer]=useState(false);
 const current=useRef(book),lock=useRef(false),version=useRef(1),creation=useRef(""),lastOp=useRef({key:"",id:""}),viewId=useRef(0);
 const dialogLive=useRef<DialogState|null>(null);
 const trip=book.trip,stats=summarize(trip),demo=book.id==="demo",cur=trip.currency;
 const [preferredCurrency, setPreferredCurrency] = useState(cur);
 useEffect(() => {
   const saved = readLocal("rf-expense-currency-" + book.id, true);
   setPreferredCurrency(saved && Object.hasOwn(CURRENCIES, saved) ? saved : cur);
 }, [book.id, cur]);
 function chooseExpenseCurrency(code: string) {
   setPreferredCurrency(code);
   writeLocal("rf-expense-currency-" + book.id, code, true);
   setToast("這趟旅程預設用 " + code + " 記支出，以 " + cur + " 結算");
 }
 function adopt(b:Book,remember=true){
  current.current=b;setBook(b);if(remember)writeLocal("rf-selected",b.id,true);
  if(b.id!=="demo")setBooks(list=>[{id:b.id,title:b.trip.title},...list.filter(v=>v.id!==b.id)]);
 }
 function modal(value:DialogState|null){
  if(lock.current)return;
  setDialog(value);dialogLive.current=value;setError("");setInvite("");setDrawer(false);version.current=current.current.version;
  if(value?.type==="create")creation.current=crypto.randomUUID();
  lastOp.current={key:"",id:""};
 }
 function closeAfter(){setDialog(null);dialogLive.current=null;setError("");setInvite("")}
 function go(t:TabName){setTab(t);setDrawer(false);window.scrollTo({top:0,behavior:"instant"})}
 function showError(e:unknown){return e instanceof Error?e.message:"無法完成操作，請稍後再試。"}
 async function loadBooks(){
  const ticket=++viewId.current;
  setPageError("");
  const saved=readLocal("rf-selected",true);
  try{
   const {status,data}=await api("?selected="+encodeURIComponent(saved??""));
   if(ticket!==viewId.current)return;
   if(status===401){setAuth("no");return}
   if(status>=400)throw new Error(data.error);
   setAuth("yes");setBooks(data.books??[]);
   if(data.book && saved!=="demo" && !dialogLive.current)adopt(data.book);
  }catch(e){if(ticket===viewId.current){setAuth("failed");setPageError(showError(e))}}
 }
 useEffect(()=>{
  const raw=readLocal("rf-demo-v1");
  if(raw){try{const cached=JSON.parse(raw) as Book;if(cached.id==="demo"&&cached.trip?.members?.length){summarize(cached.trip);adopt(cached,false)}}catch{}}
  const token=new URLSearchParams(window.location.hash.slice(1)).get("join");
  if(token && /^[a-f0-9]{64}$/.test(token))modal({type:"join",token});
  void loadBooks();
  const refresh=async()=>{
   const id=current.current.id;if(id==="demo"||document.hidden||dialogLive.current||lock.current)return;
   try{const {status,data}=await api("?id="+encodeURIComponent(id));if(current.current.id!==id||dialogLive.current||lock.current)return;
    if(status===401){setAuth("no");adopt(EXAMPLE,false);setBooks([]);setPageError("登入已到期，請重新登入以開啟旅程。")}
    else if(status===403||status===404){adopt(EXAMPLE);await loadBooks();setToast("此旅程的存取權已變更。")}
    else if(data.book&&data.book.version>current.current.version)adopt(data.book,false);
   }catch{}
  };
  const timer=window.setInterval(refresh,30000);window.addEventListener("focus",refresh);
  return()=>{clearInterval(timer);window.removeEventListener("focus",refresh)};
 },[]);
 useEffect(()=>{if(!toast)return;const i=window.setTimeout(()=>setToast(""),3200);return()=>clearTimeout(i)},[toast]);
 useEffect(()=>{if(!drawer)return;function esc(e:KeyboardEvent){if(e.key==="Escape")setDrawer(false)}window.addEventListener("keydown",esc);return()=>window.removeEventListener("keydown",esc)},[drawer]);
 async function task(work:()=>Promise<void>){
  if(lock.current)return;lock.current=true;setBusy(true);setError("");
  try{await work()}catch(e){setError(showError(e))}finally{lock.current=false;setBusy(false)}
 }
 function idFor(data:unknown){const key=JSON.stringify(data);if(lastOp.current.key!==key)lastOp.current={key,id:crypto.randomUUID()};return lastOp.current.id}
 async function mutate(action:Action){
  await task(async()=>{
   const curBook=current.current,updated=applyAction(curBook.trip,action);
   if(curBook.id==="demo"){
    const b={...curBook,trip:updated,version:curBook.version+1};writeLocal("rf-demo-v1",JSON.stringify(b));adopt(b);
   }else{
    const {status,data}=await api("",{type:"update",id:curBook.id,version:version.current,op:idFor(action),action});
    if(data.book){adopt(data.book);version.current=data.book.version}
    if(status>=400)throw new Error(data.error);
   }
   closeAfter();setToast(curBook.id==="demo"?"已更新示範帳本":"帳本已更新");
  });
 }
 async function saveTrip(s:TripInput){
  if(dialog?.type==="settings"){await mutate({type:"settings",settings:s});return}
  await task(async()=>{
   createTrip(s);const {data,status}=await api("",{type:"create",id:creation.current,op:idFor(s),settings:s});
   if(status===401){setAuth("no");throw new Error("請先登入，再建立自己的旅程。")}
   if(status>=400||!data.book)throw new Error(data.error);
   ++viewId.current;adopt(data.book);setAuth("yes");closeAfter();go("overview");setToast("已建立旅程，可以開始收公款。");
  });
 }
 async function select(id:string){
  if(id===current.current.id){modal(null);return}
  if(id==="demo"){
   ++viewId.current;let d=EXAMPLE;try{const cached=JSON.parse(readLocal("rf-demo-v1")??"null");if(cached?.id==="demo"){summarize(cached.trip);d=cached}}catch{}
   adopt(d);modal(null);go("overview");return;
  }
  await task(async()=>{++viewId.current;const {status,data}=await api("?id="+encodeURIComponent(id));if(status>=400||!data.book)throw new Error(data.error);adopt(data.book);closeAfter();go("overview")});
 }
 function startTrip(){modal({type:auth==="no"?"signin":"create"})}
 function nav(t:typeof NAV[number]){const I=t.icon;return <button key={t.id} aria-current={tab===t.id?"page":undefined} className={tab===t.id?"active":""} onClick={()=>go(t.id)}><I size={20} strokeWidth={1.8}/><span>{t.label}</span></button>}
 const state=dialog;
 const signinUrl="/signin-with-chatgpt?return_to="+encodeURIComponent(state?.type==="join"?"/#join="+state.token:"/");
 const title=state?.type==="export"?"匯出帳務圖片":state?.type==="create"?"建立旅程":state?.type==="settings"?"旅程設定":state?.type==="expense"?(state.entry?"編輯支出":"新增支出"):state?.type==="deposit"?(state.entry?"編輯收款":"登記收款"):state?.type==="detail"?"紀錄詳情":state?.type==="remove"?"刪除這筆紀錄？":state?.type==="payment"?"登記結算付款":state?.type==="share"?"共用旅程帳本":state?.type==="close-share"?"停止帳本共編？":state?.type==="join"?"加入共用旅程":state?.type==="select"?"我的旅程":"登入旅帳";
 return <div className="app-shell">
  {drawer&&<button aria-label="關閉導覽" className="drawer-backdrop" onClick={()=>setDrawer(false)}/>}
  <aside className={"sidebar "+(drawer?"open":"")}><div className="brand-row"><Logo/><button className="icon-button mobile-only" aria-label="關閉選單" onClick={()=>setDrawer(false)}><X size={20}/></button></div>
   <div className="side-select"><span className="side-label">目前旅程</span><button className="trip-select" onClick={()=>modal({type:"select"})}><span className="trip-select-icon"><MapPinned size={18}/></span><span>{trip.title}</span><ChevronDown size={15}/></button></div>
   <div className="side-label nav-label">帳本導覽</div><nav className="nav" aria-label="帳本導覽">{NAV.map(nav)}</nav>
   <div className="side-tools">{book.owner&&<button onClick={()=>modal({type:"settings"})}><Settings2 size={19}/>旅程設定</button>}{book.owner&&<button onClick={()=>modal({type:"share"})}><Share2 size={18}/>共用帳本</button>}</div>
   <div className="side-bottom"><button className="new-trip" onClick={startTrip}><Plus size={18}/>建立新旅程</button><div className="keeper"><Avatar name={memberName(trip,trip.keeper)}/><span><strong>{memberName(trip,trip.keeper)}</strong><small>公款保管人</small></span></div></div>
  </aside>
  <div className="content-area"><header className="topbar"><div className="mobile-brand"><button className="icon-button" aria-label="開啟選單" onClick={()=>setDrawer(true)}><Menu size={22}/></button><Logo/></div>
   <div className="breadcrumb"><Compass size={17}/><button onClick={()=>modal({type:"select"})}>我的旅程</button><ChevronRight size={14}/><b>{NAV.find(n=>n.id===tab)?.label}</b></div>
   <div className="header-actions">
    <button type="button" className="btn secondary header-export" aria-label="匯出圖片" disabled={auth==="loading"} onClick={()=>modal({type:"export"})}><ImageDown size={17}/><span>匯出<span className="export-suffix">圖片</span></span></button>
    <button className="btn secondary header-deposit" onClick={()=>modal({type:"deposit"})}><HandCoins size={17}/>登記收款</button><button className="btn primary" onClick={()=>modal({type:"expense"})}><Plus size={18}/>新增支出</button></div>
  </header><main className="main" id="main-content">
   {pageError&&<div className="page-error" role="status">{pageError}<button className="text-button" onClick={()=>loadBooks()}>重新連線</button></div>}
   {tab==="overview"&&<Overview book={book} stats={stats} preferredCurrency={preferredCurrency} chooseCurrency={chooseExpenseCurrency} go={go} showEntry={entry=>modal({type:"detail",entry})} deposit={()=>modal({type:"deposit"})}/>}
   {tab==="entries"&&<Entries key={book.id} trip={trip} showEntry={entry=>modal({type:"detail",entry})}/>}
   {tab==="fund"&&<Funds trip={trip} stats={stats} deposit={person=>modal({type:"deposit",person})} settings={book.owner?()=>modal({type:"settings"}):undefined} showEntry={entry=>modal({type:"detail",entry})}/>}
   {tab==="settle"&&<Settlements trip={trip} stats={stats} record={p=>modal({type:"payment",p})}/>}
   {demo&&<div className="demo-note"><Flag size={15}/><span>這是可試算的示範帳本。建立自己的旅程，即可儲存正式紀錄。</span><button className="text-button" onClick={startTrip}>建立旅程</button></div>}
  </main></div>
  <nav aria-label="行動版帳本導覽" className="bottom-nav">{NAV.map(n=><button key={n.id} aria-current={tab===n.id?"page":undefined} className={tab===n.id?"active":""} onClick={()=>go(n.id)}><n.icon size={20}/><span>{n.short}</span></button>)}</nav>
  {toast&&<div className="toast" role="status"><CheckCircle2 size={17}/>{toast}</div>}
  {state&&<Modal key={state.type} title={title} close={()=>modal(null)} className={state.type==="export"?"report-dialog":""}>
   {state.type==="export"&&<ReportDialog book={book}/>}
   {(state.type==="create"||state.type==="settings")&&<TripForm trip={state.type==="settings"?trip:undefined} submit={saveTrip} busy={busy} error={error} close={()=>modal(null)}/>}
   {state.type==="expense"&&<ExpenseForm trip={trip} preferredCurrency={preferredCurrency} entry={state.entry} busy={busy} error={error} close={()=>modal(null)} submit={entry=>mutate({type:"entry",entry,edit:!!state.entry})}/>}
   {state.type==="deposit"&&<DepositForm trip={trip} entry={state.entry} person={state.person} busy={busy} error={error} close={()=>modal(null)} submit={entry=>mutate({type:"entry",entry,edit:!!state.entry})}/>}
   {state.type==="detail"&&<div className="form-body"><div className="detail-summary"><CategoryIcon entry={state.entry}/><div><strong>{state.entry.title}</strong><span>{state.entry.date}</span></div><b>{money(state.entry.amount,cur)}</b></div>
    <dl className="key-values"><div><dt>{state.entry.kind==="deposit"?"繳款團員":"付款來源"}</dt><dd>{memberName(trip,state.entry.from)}</dd></div>
    {state.entry.to&&<div><dt>收款對象</dt><dd>{memberName(trip,state.entry.to)}</dd></div>}
    {state.entry.original&&state.entry.original.currency!==cur&&<div><dt>原幣與匯率</dt><dd>{state.entry.original.currency} {state.entry.original.value} × {state.entry.original.rate}</dd></div>}
    {state.entry.kind==="expense"&&<div><dt>分攤方式</dt><dd>{state.entry.mode==="custom"?"自訂金額":"平均分攤"}</dd></div>}
    {state.entry.shares?.map(s=><div key={s.id}><dt>{memberName(trip,s.id)}</dt><dd>{money(s.amount,cur)}</dd></div>)}
    {state.entry.note&&<div><dt>備註</dt><dd>{state.entry.note}</dd></div>}</dl>
    <div className="modal-actions"><button className="btn danger-quiet" onClick={()=>modal({type:"remove",entry:state.entry})}><Trash2 size={15}/>刪除</button>
    {state.entry.kind!=="transfer"&&<button className="btn primary" onClick={()=>modal({type:state.entry.kind==="deposit"?"deposit":"expense",entry:state.entry})}><Pencil size={15}/>編輯紀錄</button>}</div></div>}
   {state.type==="remove"&&<div className="form-body"><p>刪除「{state.entry.title}」{money(state.entry.amount,cur)} 後，公款餘額與團員分攤會重新計算。</p><ErrorBox message={error}/><div className="modal-actions"><button className="btn secondary" onClick={()=>modal(null)}>取消</button><button className="btn danger" disabled={busy} onClick={()=>mutate({type:"remove",id:state.entry.id})}>確認刪除</button></div></div>}
   {state.type==="payment"&&<div className="form-body"><p>請確認 {memberName(trip,state.p.from)} 已付給 <b>{memberName(trip,state.p.to)}</b> <b>{money(state.p.amount,cur)}</b>。</p><p className="form-hint">此操作會登記已付款並更新結算餘額。實際款項請自行交付。</p><ErrorBox message={error}/><div className="modal-actions"><button className="btn secondary" onClick={()=>modal(null)}>取消</button><button className="btn primary" disabled={busy} onClick={()=>mutate({type:"entry",edit:false,entry:{id:idFor(state.p),kind:"transfer",from:state.p.from,to:state.p.to,amount:inputMoney(state.p.amount,cur),currency:cur,date:today(),rate:"1",title:"結算"}})}>確認已付</button></div></div>}
   {state.type==="select"&&<div className="form-body"><div className="books-list">{[...books,{id:"demo",title:EXAMPLE.trip.title+"（示範）"}].map(b=><button key={b.id} disabled={busy} onClick={()=>select(b.id)}><BookOpen size={18}/><span>{b.title}</span>{book.id===b.id&&<Check size={17}/>}</button>)}</div><ErrorBox message={error}/><button className="btn primary" onClick={startTrip}><Plus size={17}/>建立新旅程</button></div>}
   {state.type==="signin"&&<div className="form-body"><p>登入後就能建立自己的旅程，同一個帳號可在手機和電腦使用同一本帳。</p><a className="btn primary" target="_top" href={signinUrl}>使用 ChatGPT 登入</a></div>}
   {state.type==="share"&&<div className="form-body">{demo?<><p>建立自己的旅程後，就能產生專屬的共編邀請連結。</p><button className="btn primary" onClick={startTrip}>建立旅程</button></>:<>
    <p>旅伴開啟邀請連結並登入後，就能和你一起記帳。如果網站目前設為私人，請先在網站分享設定允許該旅伴存取。</p>
    {invite&&<label>共編邀請連結<input readOnly value={invite} onFocus={e=>e.target.select()}/></label>}
    <div className="stack-actions">{invite?<button className="btn primary" onClick={async()=>{try{await navigator.clipboard.writeText(invite);setToast("已複製邀請連結")}catch{setError("請選取上方連結並手動複製。")}}}><Copy size={16}/>複製連結</button>:<button className="btn primary" disabled={busy} onClick={()=>task(async()=>{const {status,data}=await api("",{type:"invite",id:book.id});if(status>=400||!data.token)throw new Error(data.error);setInvite(window.location.origin+"/#join="+data.token)})}><Link2 size={16}/>產生新邀請連結</button>}
    <button className="text-button" onClick={()=>modal({type:"close-share"})}>停止共編</button></div><small className="muted">產生新連結後，舊邀請即失效。已加入的旅伴可繼續記帳。</small></>}<ErrorBox message={error}/></div>}
   {state.type==="close-share"&&<div className="form-body"><p>現有邀請連結會失效，已加入的共編者也會失去此帳本的存取權。</p><ErrorBox message={error}/><div className="modal-actions"><button className="btn secondary" onClick={()=>modal(null)}>取消</button><button className="btn danger" disabled={busy} onClick={()=>task(async()=>{const r=await api("",{type:"close-sharing",id:book.id});if(r.status>=400)throw new Error(r.data.error);closeAfter();setToast("已停止共編")})}>確認停止</button></div></div>}
   {state.type==="join"&&<div className="form-body"><p>接受後，這個旅程會加入「我的旅程」，你可以查看收款與分攤明細，也能和團員一起記帳。</p><ErrorBox message={error}/>{auth==="no"?<a className="btn primary" target="_top" href={signinUrl}>登入並繼續</a>:<button className="btn primary" disabled={busy||auth==="loading"} onClick={()=>task(async()=>{const {status,data}=await api("",{type:"join",token:state.token});if(status===401){setAuth("no");throw new Error("請先登入。")}if(status>=400||!data.book)throw new Error(data.error);++viewId.current;adopt(data.book);window.history.replaceState(null,"",window.location.pathname);closeAfter();go("overview");setToast("已加入旅程帳本")})}>加入共編</button>}</div>}
  </Modal>}
 </div>;
}
