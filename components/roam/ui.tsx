"use client";
import { useEffect,useRef } from "react";
import { ArrowLeftRight,Banknote,BedDouble,CarFront,HandCoins,Landmark,ReceiptText,ShoppingBag,Ticket,TrainFront,Utensils,X } from "lucide-react";
import type { Category, Entry, Trip } from "@/lib/ledger";
import { CURRENCIES, FUND, memberName, money } from "@/lib/ledger";

export const categoryStyles:Record<string,{icon:typeof Ticket;style:string}>={
  "住宿":{icon:BedDouble,style:"violet"},"租車":{icon:CarFront,style:"sky"},"餐飲":{icon:Utensils,style:"peach"},
  "交通":{icon:TrainFront,style:"sky"},"門票":{icon:Ticket,style:"gold"},"購物":{icon:ShoppingBag,style:"pink"},
  "其他":{icon:ReceiptText,style:"gray"},"deposit":{icon:HandCoins,style:"mint"},"transfer":{icon:ArrowLeftRight,style:"mint"},
};
export function CategoryIcon({entry}:{entry:Entry}){
  const style=categoryStyles[entry.kind==="expense"?entry.category as Category:entry.kind]??categoryStyles["其他"];
  const I=style.icon;return <span className={"item-icon "+style.style}><I size={20} strokeWidth={1.8}/></span>;
}
export function Avatar({name,index=0}:{name:string;index?:number}){
  const part=/^[a-z]/i.test(name)?name.slice(0,1).toUpperCase():Array.from(name).slice(-1)[0];
  return <span aria-hidden="true" className={"avatar a"+(index%5)}>{part}</span>;
}
export function Logo(){return <div className="brand"><span className="brand-mark"><img src="/apple-touch-icon.png?v=2" alt=""/></span><span>旅帳 <b>Roamfund</b></span></div>}
const currencyGroups = [
  ["常用幣別", ["TWD", "EUR", "USD", "VND", "JPY", "CNY", "INR", "IDR"]],
  ["亞洲其他地區", ["HKD", "MOP", "THB", "SGD", "KRW", "MYR", "PHP"]],
  ["歐洲其他地區", ["GBP", "CHF", "CZK", "PLN", "HUF", "SEK", "NOK", "DKK", "TRY"]],
  ["美洲與大洋洲", ["CAD", "AUD", "NZD"]],
  ["中東", ["AED", "QAR", "SAR"]],
] as const;

export function CurrencyOptions() {
  return currencyGroups.map(([group, codes]) => (
    <optgroup key={group} label={group}>
      {codes.map(code => <option key={code} value={code}>{code} · {CURRENCIES[code].label}</option>)}
    </optgroup>
  ));
}
export function Modal({title,children,close,className=""}:{title:string;children:React.ReactNode;close:()=>void;className?:string}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=ref.current;el?.showModal();return()=>el?.close()},[]);
  return <dialog ref={ref} aria-labelledby="rf-modal-title" className={"dialog "+className} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}}}>
    <div className="modal-head"><h2 id="rf-modal-title">{title}</h2><button type="button" className="icon-button" aria-label="關閉視窗" onClick={close}><X size={20}/></button></div>{children}</dialog>;
}
export function Source({trip,entry}:{trip:Trip;entry:Entry}){
 return <span className={"source "+(entry.from===FUND?"pooled":"personal")}>{entry.from===FUND?<Landmark size={14}/>:<Banknote size={14}/>}
   {entry.from===FUND?"公款":memberName(trip,entry.from)}{entry.kind==="expense"&&entry.from!==FUND?" 代墊":""}</span>;
}
export function EntryList({entries,trip,select}:{entries:Entry[];trip:Trip;select:(entry:Entry)=>void}){
  if(!entries.length)return <div className="empty"><ReceiptText size={27}/><strong>還沒有符合的紀錄</strong><span>新增一筆紀錄或調整篩選條件。</span></div>;
  return <div className="entry-list">{entries.map(e=><button type="button" key={e.id} className="entry-row" onClick={()=>select(e)}>
    <CategoryIcon entry={e}/><span className="entry-main"><strong>{e.title}</strong><small>{e.date.slice(5).replace("-","/")}<i/> {e.kind==="expense"?e.category:e.kind==="deposit"?"公款入帳":"結算轉帳"}</small></span>
    <Source trip={trip} entry={e}/>
    <span className={"row-amt "+(e.kind==="deposit"?"inflow":"")}>
      {e.kind==="deposit"?"+":""}{money(e.amount,trip.currency)}
      {e.original && e.original.currency !== trip.currency &&
        <small className="original-amount">{e.original.currency} {e.original.value}</small>}
    </span>
  </button>)}</div>;
}
export function ErrorBox({message}:{message:string}){return message?<p className="form-error" role="alert">{message}</p>:null}
export function dateRange(trip:Pick<Trip, "start" | "end">){
  const d=(v:string)=>v.replaceAll("-",".");
  if(trip.start&&trip.end)return d(trip.start)+" – "+(trip.start.slice(0,4)===trip.end.slice(0,4)?d(trip.end).slice(5):d(trip.end));
  if(trip.start)return d(trip.start)+" 出發";
  if(trip.end)return d(trip.end)+" 結束";
  return "日期未設定";
}
