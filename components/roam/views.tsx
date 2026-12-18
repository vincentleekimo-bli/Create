"use client";
import {useState} from "react";
import { ArrowLeftRight, Banknote, BookOpen, CalendarDays, Check, CheckCheck, ChevronDown, CircleDollarSign, Flag, HandCoins, Landmark, ListChecks, NotebookTabs, Plus, ReceiptText, Search, Users, Wallet } from "lucide-react";
import {CURRENCIES,FUND,memberName,money,numbers,recent,summarize} from "@/lib/ledger";
import type {Book,Entry,Payment,Trip} from "@/lib/ledger";
import {Avatar,CurrencyOptions,EntryList,dateRange} from "./ui";
import {Credit, useDestination} from "./destination";
export type TabName="overview"|"entries"|"fund"|"settle";
type Stats=ReturnType<typeof summarize>;
type HeroActions = {preferredCurrency: string; chooseCurrency: (currency: string) => void; manage: () => void};
export function Hero({book, preferredCurrency, chooseCurrency,manage}:{book:Book} & HeroActions){
 const t=book.trip;
 const {photo, skip, loading} = useDestination(t.destination ?? "", t);
 return <section className="hero" aria-label="目前旅程">
  <img src="/alpine-lake.webp" className="cover" alt=""/>
  {photo && <img key={photo.src} src={photo.src} referrerPolicy="no-referrer" className="cover place-cover" alt="" onError={skip}/>}
  <div className="cover-shade"/>
  <div className="hero-content"><span className="trip-badge"><Flag size={13}/>{book.id==="demo"?"示範旅程":"旅行帳本"}{t.destination && " · " + t.destination}
    {t.destination && !photo && !loading && " · 預設封面"}</span>
  <h1>{t.title}</h1><div className="hero-meta"><span><CalendarDays size={16}/>{dateRange(t)}</span><span><Users size={17}/>{t.members.length} 位團員</span><span><CircleDollarSign size={16}/>{t.currency} 結算</span>
  {photo && <Credit photo={photo}/>}</div></div>
  <button className="manage-trips-button" onClick={manage}><BookOpen size={16}/>管理旅程</button>
  <label className="currency-stamp">
    <span>預設支出幣別</span><strong>{preferredCurrency}</strong><ChevronDown size={15}/>
    <select aria-label="預設支出幣別" value={preferredCurrency} onChange={e => chooseCurrency(e.target.value)}>
      <CurrencyOptions/>
    </select>
  </label></section>;
}
export function StatCards({trip,stats}:{trip:Trip;stats:Stats}){
 const currency=trip.currency,expenseCount=trip.entries.filter(e=>e.kind==="expense").length;
 const cards=[{title:"公款餘額",icon:Wallet,val:stats.cash,text:"已收公款 "+money(stats.deposits,currency),c:"balance"},
 {title:"旅程總支出",icon:ReceiptText,val:stats.spent,text:expenseCount+" 筆支出紀錄",c:"expenses"},
 {title:"團員代墊總額",icon:HandCoins,val:stats.advances,text:stats.people.filter(p=>p.advanced>0).length+" 位團員曾代墊",c:"advances"}];
 return <div className="stats-grid">{cards.map(card=><section className={"stat-card "+card.c} key={card.title}>
  <div className="stat-top"><span className="stat-symbol"><card.icon size={19} strokeWidth={1.8}/></span><h2>{card.title}</h2></div>
  <strong className="stat-value"><small>{CURRENCIES[currency].symbol}</small>{numbers(card.val,currency)}</strong><p>{card.text}</p></section>)}</div>;
}
function FundProgress({trip,stats}:{trip:Trip;stats:Stats}){
 const goal=trip.target*trip.members.length;
 const credited=stats.people.reduce((s,m)=>s+Math.min(m.paidIn,trip.target),0);
 const pct=goal?Math.min(100,Math.floor(credited*100/goal)):0;
 return <div className="progress-wrap"><div className="progress-title"><span>{goal?"收款完成度":"目前已收"}</span><strong>{goal?pct+"%":money(stats.deposits,trip.currency)}</strong></div>
  {goal>0&&<div className="progress-bar" role="progressbar" aria-label="收款完成度" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{width:pct+"%"}}/></div>}
  <p>{goal?("每人目標 "+money(trip.target,trip.currency)):"尚未設定每人預收目標"}</p></div>;
}
function PersonProgress({trip,person,index}:{trip:Trip;person:Stats["people"][number];index:number}){
 const done=trip.target>0&&person.paidIn>=trip.target;
 return <div className="fund-person"><Avatar name={person.name} index={index}/><strong>{person.name}</strong><span className={"pay-state "+(done?"done":person.paidIn?"partial":"unpaid")}>{done&&<Check size={12}/>} {done?"已繳齊":person.paidIn?"已收款":"未繳款"}</span></div>;
}
export function Overview({book,stats,go,showEntry,deposit,preferredCurrency,chooseCurrency,manage}:{book:Book;stats:Stats;go:(t:TabName)=>void;showEntry:(e:Entry)=>void;deposit:()=>void} & HeroActions){
 const trip=book.trip;
 return <><Hero book={book} preferredCurrency={preferredCurrency} chooseCurrency={chooseCurrency} manage={manage}/><StatCards trip={trip} stats={stats}/><div className="overview-grid">
  <section className="panel records-preview"><div className="panel-head"><h2><NotebookTabs size={20}/>最近紀錄</h2><button className="text-button" onClick={()=>go("entries")}>查看全部</button></div>
  <EntryList trip={trip} entries={recent(trip.entries).slice(0,5)} select={showEntry}/></section>
  <section className="panel fund-preview"><div className="panel-head"><h2><Landmark size={20}/>公款收款進度</h2><button className="text-button" onClick={()=>go("fund")}>明細</button></div>
  <FundProgress trip={trip} stats={stats}/><div className="member-preview">{stats.people.slice(0,4).map((p,i)=><PersonProgress key={p.id} person={p} index={i} trip={trip}/>)}</div>
  <button className="fund-action" onClick={deposit}><Plus size={16}/>登記收款</button></section></div></>;
}
export function Entries({trip,showEntry}:{trip:Trip;showEntry:(e:Entry)=>void}){
 const [filter,setFilter]=useState("all"),[search,setSearch]=useState("");
 const subset=recent(trip.entries).filter(e=>(filter==="all"||e.kind===filter)&&(!search||[e.title,e.category,e.note,memberName(trip,e.from),e.to?memberName(trip,e.to):"",...(e.shares??[]).map(s=>memberName(trip,s.id))].join(" ").toLowerCase().includes(search.trim().toLowerCase())));
 return <><div className="page-title"><div><h1>帳務明細</h1><p>{trip.title} · {trip.entries.length} 筆紀錄</p></div></div><section className="panel list-panel"><div className="toolbar"><div className="chips">{[["all","全部"],["expense","支出"],["deposit","收公款"],["transfer","結算"]].map(([k,v])=><button key={k} className={filter===k?"chosen":""} onClick={()=>setFilter(k)}>{v}</button>)}</div>
  <label className="search"><Search size={16}/><input aria-label="搜尋紀錄" placeholder="搜尋項目或團員" value={search} onChange={e=>setSearch(e.target.value)}/></label></div>
  <EntryList entries={subset} trip={trip} select={showEntry}/></section></>;
}
export function Funds({trip,stats,deposit,settings,showEntry}:{trip:Trip;stats:Stats;deposit:(id?:string)=>void;settings?:()=>void;showEntry:(e:Entry)=>void}){
 const cur=trip.currency;
 return <><div className="page-title"><div><h1>公款管理</h1><p>{trip.title} · 公款由 {memberName(trip,trip.keeper)} 保管</p></div><button className="btn secondary" onClick={()=>deposit()}><Plus size={16}/>登記收款</button></div>
  <div className="overview-grid fund-view"><section className="panel"><div className="panel-head"><h2><Users size={20}/>團員繳款</h2>{settings&&<button className="text-button" onClick={settings}>設定目標</button>}</div><FundProgress trip={trip} stats={stats}/>
  <div className="member-funding">{stats.people.map((m,i)=><div className="funding-row" key={m.id}><Avatar name={m.name} index={i}/><span className="entry-main"><strong>{m.name}</strong><small>{trip.target?(m.paidIn>=trip.target?"已達預收目標":"尚差 "+money(trip.target-m.paidIn,cur)):"未設定目標"}</small></span><b>{money(m.paidIn,cur)}</b><button className="mini-btn" onClick={()=>deposit(m.id)}>收款</button></div>)}</div></section>
  <section className="panel cash-detail"><div className="panel-head"><h2><Wallet size={20}/>公款收支</h2></div><dl className="key-values"><div><dt>累計收到公款</dt><dd>{money(stats.deposits,cur)}</dd></div><div><dt>已用公款支出</dt><dd>{money(stats.fundSpent,cur)}</dd></div><div><dt>結算已撥還</dt><dd>{money(stats.refunds,cur)}</dd></div><div className="total-line"><dt>公款餘額</dt><dd>{money(stats.cash,cur)}</dd></div></dl></section></div>
  <section className="panel lower-panel"><div className="panel-head"><h2><Landmark size={20}/>公款往來紀錄</h2></div><EntryList trip={trip} entries={recent(trip.entries).filter(e=>e.kind==="deposit"||e.from===FUND)} select={showEntry}/></section></>;
}
export function Settlements({trip,stats,record}:{trip:Trip;stats:Stats;record:(p:Payment)=>void}){
 const cur=trip.currency;
 return <><div className="page-title"><div><h1>旅程結算</h1><p>{trip.title} · 以 {cur} 結算</p></div></div>
  <section className="panel"><div className="panel-head"><h2><ArrowLeftRight size={20}/>建議付款</h2><span className="count-tag">{stats.payments.length} 筆待結算</span></div>
  <p className="panel-note">先分配剩餘公款，再由應補款的團員直接付給應收款的人。實際交付款項後再登記。</p>
  {stats.payments.length?<div className="payment-list">{stats.payments.map(p=><div className="payment-row" key={p.from+"-"+p.to}><span className={"item-icon "+(p.from===FUND?"mint":"sky")}>{p.from===FUND?<Landmark size={20}/>:<Banknote size={20}/>}</span>
   <span className="entry-main"><strong>{p.from===FUND?"公款":memberName(trip,p.from)} <span className="to-word">付給</span> {memberName(trip,p.to)}</strong><small>{p.from===FUND?"由 "+memberName(trip,trip.keeper)+" 從公款撥還":"團員之間付款"}</small></span>
   <b>{money(p.amount,cur)}</b><button className="mini-btn" onClick={()=>record(p)}>登記已付</button></div>)}</div>:<div className="empty"><CheckCheck size={30}/><strong>{trip.entries.length?"所有款項已結清":"目前沒有待結算款項"}</strong></div>}</section>
  <section className="panel lower-panel"><div className="panel-head"><h2><ListChecks size={20}/>每人分攤明細</h2></div><div className="table-scroll"><table><thead><tr><th>團員</th><th>已繳公款</th><th>個人代墊</th><th>應分攤</th><th>結算餘額</th></tr></thead><tbody>{stats.people.map((p,i)=><tr key={p.id}><th><span className="table-person"><Avatar name={p.name} index={i}/>{p.name}</span></th><td>{money(p.paidIn,cur)}</td><td>{money(p.advanced,cur)}</td><td>{money(p.owed,cur)}</td><td className={p.net>0?"positive":p.net<0?"negative":"muted"}>{p.net>0?"應收 ":p.net<0?"應補 ":"已結清"}{p.net!==0&&money(Math.abs(p.net),cur)}</td></tr>)}</tbody></table></div></section></>;
}
