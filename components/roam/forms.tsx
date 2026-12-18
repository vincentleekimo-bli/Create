"use client";
import { useState } from "react";
import { Check, Landmark, Plus, Trash2, UserRound, X } from "lucide-react";
import { CATEGORIES,FUND,convert,equalShares,inputMoney,money,today } from "@/lib/ledger";
import type { Entry,EntryInput,Trip,TripInput } from "@/lib/ledger";
import { Avatar, CurrencyOptions, ErrorBox } from "./ui";
import { DestinationField, useDestination } from "./destination";
type Shared={busy:boolean;error:string;close:()=>void};

function useTransactionAmount(base: string, entry?: Entry, preferred = base) {
  // Amounts on older records without original currency data are already in the trip currency.
  const [currency, setCurrency] = useState(entry ? entry.original?.currency ?? base : preferred);
  const [amount, setAmount] = useState(entry?.original?.value ?? (entry ? inputMoney(entry.amount, base) : ""));
  const [rate, setRate] = useState(entry?.original?.rate ?? "");
  function chooseCurrency(next: string) {
    setCurrency(next);
    setRate(next === entry?.original?.currency ? entry.original.rate : "");
  }
  let converted: number | undefined;
  let warning = "";
  if (amount && (currency === base || rate)) {
    try {
      converted = convert(amount, currency, rate, base);
    } catch (error) {
      warning = error instanceof Error ? error.message : "請確認金額與匯率。";
    }
  }
  return {base, currency, amount, rate, converted, warning, chooseCurrency, setAmount, setRate};
}

function AmountFields({value, kind}: {
  value: ReturnType<typeof useTransactionAmount>;
  kind: "deposit" | "expense";
}) {
  const {base, currency, amount, rate, converted, warning, chooseCurrency, setAmount, setRate} = value;
  return <>
    <div className="form-grid">
      <label>{kind === "deposit" ? "實收金額" : "支付金額"}
        <input required inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0"/>
      </label>
      <label>{kind === "deposit" ? "收款幣別" : "支付幣別"}
        <select value={currency} onChange={e => chooseCurrency(e.target.value)}><CurrencyOptions/></select>
      </label>
    </div>
    {currency !== base && <div className="exchange">
      <label>1 {currency} 兌多少 {base}？
        <input required inputMode="decimal" placeholder="輸入這筆的實際匯率" value={rate} onChange={e => setRate(e.target.value)}/>
      </label>
      <small aria-live="polite">{converted === undefined ? "輸入金額與匯率後，會顯示折合金額。" : "折合 " + money(converted, base) + "，儲存時固定匯率。"}</small>
    </div>}
    <ErrorBox message={warning}/>
  </>;
}

export function TripForm({trip,submit,busy,error,close,remove}:Shared & {trip?:Trip;submit:(s:TripInput)=>void;remove?:()=>void}){
 const [title,setTitle]=useState(trip?.title??"");
 const [destination, setDestination] = useState(trip?.destination ?? "");
 const results = useDestination(destination, trip, true);
 const [members,setMembers]=useState(()=>trip?.members.map(m=>({...m}))??[{id:crypto.randomUUID(),name:"我"},{id:crypto.randomUUID(),name:""}]);
 const [keeper,setKeeper]=useState(trip?.keeper??members[0].id);
 const [currency,setCurrency]=useState(trip?.currency??"TWD"),[target,setTarget]=useState(trip?inputMoney(trip.target,trip.currency):"");
 const [start,setStart]=useState(trip?.start??""),[end,setEnd]=useState(trip?.end??"");
 const recorded = new Set(trip?.entries.flatMap(e=>[e.from,e.to,...(e.shares??[]).map(s=>s.id)]));
 return <form onSubmit={e=>{e.preventDefault();submit({title,destination,cover:results.photo,members:members.filter(m=>m.name.trim()),keeper,currency,target,start,end})}} className="form-body">
  <label>旅程名稱<input required autoFocus maxLength={60} value={title} onChange={e=>setTitle(e.target.value)} placeholder="例如：德國家庭自駕"/></label>
  <DestinationField value={destination} change={setDestination} results={results}/>
  <div className="form-grid"><label>出發日期<input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label><label>結束日期<input type="date" value={end} min={start||undefined} onChange={e=>setEnd(e.target.value)}/></label></div>
  <div className="form-grid"><label>結算幣別<select value={currency} disabled={Boolean(trip?.entries.length)} onChange={e=>setCurrency(e.target.value)}><CurrencyOptions/></select></label>
  <label>每人預收目標（{currency}）<input inputMode="decimal" value={target} onChange={e=>setTarget(e.target.value)} placeholder="選填，例如 6000"/></label></div>
  {!!trip?.entries.length && <small>旅程已有紀錄，結算幣別已固定。每筆收款與支出仍可自選幣別。</small>}
  <fieldset><legend>旅程團員</legend><div className="roster-edit">{members.map((m,i)=><div key={m.id}><Avatar name={m.name||String(i+1)} index={i}/>
   <input aria-label={"團員 "+(i+1)+" 姓名"} value={m.name} maxLength={28} placeholder="團員姓名或暱稱" onChange={e=>setMembers(members.map(v=>v.id===m.id?{...v,name:e.target.value}:v))}/>
   <button type="button" className="icon-button" disabled={m.id===keeper||members.length===1||recorded.has(m.id)} aria-label={"移除團員 "+(i+1)} onClick={()=>setMembers(members.filter(v=>v.id!==m.id))}><X size={16}/></button>
  </div>)}</div><button type="button" className="text-button" disabled={members.length>=60} onClick={()=>setMembers([...members,{id:crypto.randomUUID(),name:""}])}><Plus size={16}/>新增團員</button>
  {!!trip?.entries.length && <small className="roster-note">已有帳務紀錄的團員可以改名，須保留在旅程中。</small>}</fieldset>
  <label>公款保管人<select value={keeper} onChange={e=>setKeeper(e.target.value)}>{members.filter(m=>m.name.trim()).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
  <ErrorBox message={error}/><div className="modal-actions trip-form-actions">
   {remove&&<button type="button" className="text-button remove-trip" disabled={busy} onClick={remove}><Trash2 size={16}/>刪除旅程</button>}
   <button type="button" className="btn secondary" disabled={busy} onClick={close}>取消</button>
   <button className="btn primary" disabled={busy}>{busy?"儲存中…":trip?"儲存變更":"建立旅程"}</button>
  </div>
 </form>;
}

export function DepositForm({trip,entry,person,submit,busy,error,close}:Shared & {trip:Trip;entry?:Entry;person?:string;submit:(p:EntryInput)=>void}){
 const [from,setFrom]=useState(entry?.from??person??trip.keeper);
 const transaction = useTransactionAmount(trip.currency, entry);
 const {amount, currency, rate} = transaction;
 const [date,setDate]=useState(entry?.date??today()),[note,setNote]=useState(entry?.note??"");
 const [id]=useState(()=>entry?.id??crypto.randomUUID());
 return <form className="form-body" onSubmit={e=>{e.preventDefault();submit({id,kind:"deposit",from,amount,date,note,title:"預收公款",currency,rate})}}>
  <p className="form-hint">每次實際收到款項時登記，可分次收款。</p>
  <div className="form-grid"><label>繳款團員<select autoFocus value={from} onChange={e=>setFrom(e.target.value)}>{trip.members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
  <label>收款日期<input required type="date" value={date} onChange={e=>setDate(e.target.value)}/></label></div>
  <AmountFields value={transaction} kind="deposit"/>
  <label>備註（選填）<input maxLength={240} value={note} onChange={e=>setNote(e.target.value)} placeholder="例如：第一期住宿預付款"/></label>
  <ErrorBox message={error}/><div className="modal-actions"><button type="button" className="btn secondary" onClick={close}>取消</button><button className="btn primary" disabled={busy}>{busy?"儲存中…":"儲存收款"}</button></div>
 </form>;
}

export function ExpenseForm({trip,entry,preferredCurrency,submit,busy,error,close}:Shared & {trip:Trip;entry?:Entry;preferredCurrency:string;submit:(p:EntryInput)=>void}){
 const [id]=useState(()=>entry?.id??crypto.randomUUID());
 const [title,setTitle]=useState(entry?.title??""),[category,setCategory]=useState<string>(entry?.category??"住宿");
 const transaction = useTransactionAmount(trip.currency, entry, preferredCurrency);
 const {amount, currency, rate} = transaction;
 const [date,setDate]=useState(entry?.date??today()),[from,setFrom]=useState(entry?.from??FUND),[note,setNote]=useState(entry?.note??"");
 const [people,setPeople]=useState(entry?.shares?.map(p=>p.id)??trip.members.map(m=>m.id));
 const [mode,setMode]=useState<"equal"|"custom">(entry?.mode??"equal");
 const [custom,setCustom]=useState<Record<string,string>>(Object.fromEntries((entry?.shares??[]).map(s=>[s.id,inputMoney(s.amount,trip.currency)])));
 const total = transaction.converted ?? 0;
 const selectedIds=trip.members.filter(m=>people.includes(m.id)).map(m=>m.id);
 const shares=people.length?equalShares(total,selectedIds):[];
 function pickCustom(){if(mode==="equal")setCustom(Object.fromEntries(shares.map(s=>[s.id,inputMoney(s.amount,trip.currency)])));setMode("custom")}
 return <form className="form-body" onSubmit={e=>{e.preventDefault();submit({id,kind:"expense",title,category,amount,currency,rate,date,from,note,people,mode,custom})}}>
  <label>支出名稱<input required autoFocus value={title} maxLength={80} onChange={e=>setTitle(e.target.value)} placeholder="例如：法蘭克福旅館訂金"/></label>
  <div className="form-grid"><label>支出分類<select value={category} onChange={e=>setCategory(e.target.value)}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label><label>付款日期<input required type="date" value={date} onChange={e=>setDate(e.target.value)}/></label></div>
  <AmountFields value={transaction} kind="expense"/>
  <fieldset><legend>誰先付款？</legend><div className="toggle-pair">
   <button type="button" aria-pressed={from===FUND} onClick={()=>setFrom(FUND)}><Landmark size={17}/>公款支付</button>
   <button type="button" aria-pressed={from!==FUND} onClick={()=>{if(from===FUND)setFrom(trip.keeper)}}><UserRound size={17}/>團員代墊</button></div>
   {from!==FUND&&<label className="within">代墊團員<select value={from} onChange={e=>setFrom(e.target.value)}>{trip.members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}</fieldset>
  <fieldset><legend>分攤給誰？</legend><div className="split-top"><span className="muted">{people.length} / {trip.members.length} 人參與</span><button type="button" className="text-button" onClick={()=>setPeople(people.length===trip.members.length?[]:trip.members.map(m=>m.id))}>{people.length===trip.members.length?"取消全選":"全選團員"}</button></div>
   <div className="person-pills">{trip.members.map(m=><button type="button" aria-pressed={people.includes(m.id)} key={m.id} onClick={()=>setPeople(people.includes(m.id)?people.filter(id=>id!==m.id):[...people,m.id])}>{people.includes(m.id)?<Check size={14}/>:<Plus size={14}/>} {m.name}</button>)}</div></fieldset>
  <fieldset><legend>分攤方式（{trip.currency}）</legend><div className="toggle-pair"><button type="button" aria-pressed={mode==="equal"} onClick={()=>setMode("equal")}>平均分攤</button><button type="button" aria-pressed={mode==="custom"} onClick={pickCustom}>自訂金額</button></div>
  {!!people.length&&<div className="allocation-list">{shares.map(s=><label key={s.id}><span>{trip.members.find(m=>m.id===s.id)?.name}</span>{mode==="custom"?<input required aria-label={(trip.members.find(m=>m.id===s.id)?.name??"")+" 的分攤金額（"+trip.currency+"）"} inputMode="decimal" value={custom[s.id]??""} onChange={e=>setCustom({...custom,[s.id]:e.target.value})} placeholder={trip.currency}/>:<b>{money(s.amount,trip.currency)}</b>}</label>)}</div>}</fieldset>
  <label>備註（選填）<input value={note} maxLength={240} onChange={e=>setNote(e.target.value)} placeholder="這筆費用的補充說明"/></label>
  <ErrorBox message={error}/><div className="modal-actions"><button type="button" className="btn secondary" onClick={close}>取消</button><button className="btn primary" disabled={busy}>{busy?"儲存中…":"儲存支出"}</button></div>
 </form>;
}
