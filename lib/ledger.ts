import { readPhoto, type CoverPhoto } from "./cover.ts";

export const CURRENCIES: Record<string,{label:string;digits:number;symbol:string}> = {
  TWD:{label:"新台幣",digits:0,symbol:"NT$"}, EUR:{label:"歐元",digits:2,symbol:"€"},
  USD:{label:"美元",digits:2,symbol:"US$"}, VND:{label:"越南盾",digits:0,symbol:"₫"},
  JPY:{label:"日圓",digits:0,symbol:"¥"}, CNY:{label:"人民幣",digits:2,symbol:"CN¥"},
  THB:{label:"泰銖",digits:2,symbol:"฿"}, SGD:{label:"新加坡元",digits:2,symbol:"S$"},
  GBP:{label:"英鎊",digits:2,symbol:"£"}, KRW:{label:"韓元",digits:0,symbol:"₩"},
  HKD:{label:"港幣",digits:2,symbol:"HK$"}, MOP:{label:"澳門幣",digits:2,symbol:"MOP$"},
  INR:{label:"印度盧比",digits:2,symbol:"₹"}, IDR:{label:"印尼盾",digits:2,symbol:"Rp"},
  MYR:{label:"馬來西亞令吉",digits:2,symbol:"RM"}, PHP:{label:"菲律賓披索",digits:2,symbol:"₱"},
  AED:{label:"阿聯酋迪拉姆",digits:2,symbol:"AED"}, QAR:{label:"卡達里亞爾",digits:2,symbol:"QAR"},
  SAR:{label:"沙烏地里亞爾",digits:2,symbol:"SAR"}, AUD:{label:"澳幣",digits:2,symbol:"A$"},
  CAD:{label:"加幣",digits:2,symbol:"CA$"}, NZD:{label:"紐西蘭幣",digits:2,symbol:"NZ$"},
  CHF:{label:"瑞士法郎",digits:2,symbol:"CHF"}, SEK:{label:"瑞典克朗",digits:2,symbol:"SEK"},
  NOK:{label:"挪威克朗",digits:2,symbol:"NOK"}, DKK:{label:"丹麥克朗",digits:2,symbol:"DKK"},
  CZK:{label:"捷克克朗",digits:2,symbol:"Kč"}, HUF:{label:"匈牙利福林",digits:2,symbol:"Ft"},
  PLN:{label:"波蘭茲羅提",digits:2,symbol:"zł"}, TRY:{label:"土耳其里拉",digits:2,symbol:"₺"},
};
export const CATEGORIES = ["住宿","租車","餐飲","交通","門票","購物","其他"] as const;
export type Category = typeof CATEGORIES[number];
export const FUND = "fund";
const MAX_MINOR = 1_000_000_000_000;
export type Member = {id:string; name:string};
export type Allocation = {id:string; amount:number};
export type Entry = {
  id:string; kind:"deposit"|"expense"|"transfer"; date:string; title:string; amount:number;
  from:string; to?:string; category?:Category; shares?:Allocation[]; mode?:"equal"|"custom";
  original?:{currency:string; value:string; rate:string}; note:string;
};
type TripCover = {destination?:string; cover?:CoverPhoto};
export type Trip = TripCover & {
  title:string; currency:string; keeper:string; members:Member[]; target:number;
  start:string; end:string; entries:Entry[];
};
export type Book = {id:string; version:number; owner:boolean; trip:Trip};
export type TripItem = Pick<Book, "id" | "owner" | "version"> & Pick<Trip, "title" | "start" | "end"> & {count:number};
export function tripItem({id, owner, version, trip}: Book): TripItem {
  return {id, owner, version, title: trip.title, start: trip.start, end: trip.end, count: trip.entries.length};
}
export type TripInput = TripCover & {title:string;currency:string;keeper:string;members:Member[];target:string;start:string;end:string};
export type EntryInput = {id:string; kind:Entry["kind"]; title:string; amount:string; currency:string;rate:string;
  date:string;from:string;to?:string;category?:string;people?:string[];mode?:"equal"|"custom";custom?:Record<string,string>;note?:string};
export type Action = {type:"entry";entry:EntryInput;edit:boolean}|{type:"remove";id:string}|{type:"settings";settings:TripInput};
export type Payment = {from:string;to:string;amount:number};
export type Account = Member & {paidIn:number;advanced:number;owed:number;net:number};
export class LedgerError extends Error {}
function fail(message:string):never {throw new LedgerError(message)}
export function checkId(v:unknown): v is string {return typeof v==="string" && /^[A-Za-z0-9_-]{1,80}$/.test(v) && v!==FUND && !["constructor","toString","__proto__","prototype"].includes(v)}
function validCurrency(v:unknown): v is string {return typeof v==="string" && Object.hasOwn(CURRENCIES,v)}
function short(v:unknown,max:number,label:string,required=false){
  if(typeof v!=="string" || v.trim().length>max || (required && !v.trim())) fail("請確認"+label+"。");
  return v.trim();
}
function validDate(s:unknown,optional=false):string {
  if(optional && s==="") return "";
  if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))fail("請輸入有效日期。");
  const dt=new Date(s+"T12:00:00Z");
  if(!Number.isFinite(dt.getTime()) || dt.toISOString().slice(0,10)!==s)fail("請輸入有效日期。");
  return s;
}
function decimal(v:unknown,digits:number,description:string):bigint {
  if(typeof v!=="string"||v.length>24||!/^\d+(\.\d+)?$/.test(v))fail("請輸入有效的"+description+"。");
  const [whole,frac=""]=v.split(".");
  if(frac.length>digits)fail(description+"最多可輸入 "+digits+" 位小數。");
  return BigInt(whole+frac.padEnd(digits,"0"));
}
function bounded(value:bigint,allowZero=false) {
  if(value<BigInt(allowZero?0:1)||value>BigInt(MAX_MINOR))fail("金額超出可記錄範圍。");
  return Number(value);
}
export function parseMoney(value:string, currency:string, zero=false):number {
  if(!validCurrency(currency)) fail("請選擇幣別。");
  return bounded(decimal(value,CURRENCIES[currency].digits,"金額"),zero);
}
export function convert(value:string,currency:string,rate:string,base:string):number {
  if(!validCurrency(currency)||!validCurrency(base)) fail("請選擇幣別。");
  if(currency===base)return parseMoney(value,base);
  const n=decimal(value,CURRENCIES[currency].digits,"原幣金額"), r=decimal(rate,8,"匯率");
  if(n<=BigInt(0)||r<=BigInt(0))fail("金額與匯率必須大於零。");
  const div=BigInt(10**CURRENCIES[currency].digits)*BigInt(100000000);
  return bounded((n*r*BigInt(10**CURRENCIES[base].digits)+div/BigInt(2))/div);
}
export function inputMoney(amount:number,currency:string):string {
  return (amount/(10**CURRENCIES[currency].digits)).toFixed(CURRENCIES[currency].digits);
}
export function numbers(amount:number,currency:string):string{
  return (amount/(10**CURRENCIES[currency].digits)).toLocaleString("en-US",{maximumFractionDigits:CURRENCIES[currency].digits});
}
export function money(amount:number,currency:string):string{
  return (amount<0?"−":"")+CURRENCIES[currency].symbol+" "+numbers(Math.abs(amount),currency);
}
export function today() {
  const d=new Date();
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
}
export function createTrip(p:TripInput):Trip {
  if(!p||typeof p!=="object"||!validCurrency(p.currency))fail("請選擇結算幣別。");
  const title=short(p.title,60,"旅程名稱",true), start=validDate(p.start,true), end=validDate(p.end,true);
  if(start && end && start>end)fail("結束日期必須在出發日當天或之後。");
  if(!Array.isArray(p.members)||p.members.length<1||p.members.length>60) fail("每個旅程需有 1 至 60 位團員。");
  const members=p.members.map(m=>{
    if(!m||!checkId(m.id))fail("團員資料有誤。");
    return {id:m.id,name:short(m.name,28,"團員姓名",true)};
  });
  if(new Set(members.map(m=>m.name.toLowerCase())).size!==members.length||new Set(members.map(m=>m.id)).size!==members.length)fail("團員姓名或代號重複，請用暱稱區分。");
  if(!members.some(m=>m.id===p.keeper))fail("請指定公款保管人。");
  const destination=short(p.destination??"",80,"目的地");
  const cover=destination ? readPhoto(p.cover) : undefined;
  return {title,currency:p.currency,keeper:p.keeper,members,target:parseMoney(p.target||"0",p.currency,true),start,end,entries:[],
    ...(destination ? {destination,cover} : {})};
}
export function equalShares(amount:number, ids:string[]):Allocation[]{
  const each=Math.floor(amount/ids.length), extra=amount%ids.length;
  return ids.map((id,i)=>({id,amount:each+(i<extra?1:0)}));
}
export function makeEntry(trip:Trip,p:EntryInput):Entry{
  if(!p||!checkId(p.id))fail("紀錄代號有誤。");
  const members=trip.members.map(m=>m.id);
  const date=validDate(p.date),note=short(p.note??"",240,"備註");
  const kind=p.kind;
  if(!["expense","deposit","transfer"].includes(kind)) fail("請選擇紀錄類別。");
  if(!members.includes(p.from) && !(p.from===FUND && kind!=="deposit"))fail("請選擇有效付款人。");
  if(kind==="transfer" && p.currency!==trip.currency)fail("結算付款請使用旅程的結算幣別。");
  const amount=convert(p.amount,p.currency,p.rate,trip.currency);
  const base={id:p.id,kind,from:p.from,date,amount,note};
  if(kind==="transfer"){
    if(!p.to||!members.includes(p.to)||p.to===p.from)fail("付款與收款對象需要不同。");
    return {...base,title:p.from===FUND?"公款撥還":"團員結算",to:p.to};
  }
  const original = { currency: p.currency, value: p.amount, rate: p.currency === trip.currency ? "1" : p.rate };
  if(kind==="deposit")return {...base,title:"預收公款",to:FUND,original};
  if(!CATEGORIES.includes(p.category as Category))fail("請選擇支出分類。");
  if(!Array.isArray(p.people)||!p.people.length||new Set(p.people).size!==p.people.length||p.people.some(id=>!members.includes(id)))fail("請至少選擇一位有效的分攤團員。");
  const ids=members.filter(id=>p.people!.includes(id));
  if(p.mode!=="custom" && p.mode!=="equal")fail("請選擇分攤方式。");
  const shares=p.mode==="custom"?ids.map(id=>({id,amount:parseMoney(p.custom?.[id]??"",trip.currency,true)})):equalShares(amount,ids);
  if(shares.reduce((s,x)=>s+x.amount,0)!==amount)fail("自訂分攤金額的合計必須等於這筆支出。");
  return {...base,title:short(p.title,80,"支出名稱",true),category:p.category as Category,shares,mode:p.mode,original};
}
export function summarize(trip:Trip) {
  const people:Account[]=trip.members.map(m=>({...m,paidIn:0,advanced:0,owed:0,net:0}));
  const byId=new Map(people.map(m=>[m.id,m]));
  let cash=0, deposits=0, spent=0, advances=0, fundSpent=0, refunds=0;
  for(const e of trip.entries){
    if(e.kind==="deposit"){
      const m=byId.get(e.from)!; m.paidIn+=e.amount;m.net+=e.amount;cash+=e.amount;deposits+=e.amount;
    }else if(e.kind==="expense"){
      spent+=e.amount;
      if(e.from===FUND){cash-=e.amount;fundSpent+=e.amount;}
      else{const m=byId.get(e.from)!;m.advanced+=e.amount;m.net+=e.amount;advances+=e.amount;}
      for(const share of e.shares??[]){const m=byId.get(share.id)!;m.owed+=share.amount;m.net-=share.amount;}
    }else{
      if(e.from===FUND){cash-=e.amount;refunds+=e.amount;}else{byId.get(e.from)!.net+=e.amount;}
      byId.get(e.to!)!.net-=e.amount;
    }
  }
  const creditors=people.filter(m=>m.net>0).map(m=>({id:m.id,amount:m.net})).sort((a,b)=>b.amount-a.amount);
  const debtors=people.filter(m=>m.net<0).map(m=>({id:m.id,amount:-m.net})).sort((a,b)=>b.amount-a.amount);
  if(cash>0)debtors.unshift({id:FUND,amount:cash});
  const payments:Payment[]=[];let i=0;
  for(const payer of debtors){
    while(payer.amount>0 && i<creditors.length){
      const receiver=creditors[i],amount=Math.min(payer.amount,receiver.amount);
      payments.push({from:payer.id,to:receiver.id,amount});payer.amount-=amount;receiver.amount-=amount;
      if(!receiver.amount)i++;
    }
  }
  return {people,cash,spent,deposits,advances,fundSpent,refunds,payments};
}
export function applyAction(trip:Trip,a:Action):Trip{
  let updated:Trip;
  if(!a||typeof a!=="object")fail("更新內容有誤。");
  if(a.type==="settings"){
    const settings=createTrip(a.settings);
    // Older clients omit destination. Only an explicit empty value clears an existing cover.
    if(a.settings.destination===undefined && trip.destination)settings.destination=trip.destination;
    if(settings.destination && settings.destination===trip.destination && !settings.cover){
      settings.cover=trip.cover;
    }
    if(trip.entries.length && trip.currency!==settings.currency)fail("已有紀錄的旅程須沿用原結算幣別。");
    const ids=new Set(settings.members.map(m=>m.id));
    if(trip.entries.some(e=>[e.from,e.to,...(e.shares??[]).map(s=>s.id)].some(id=>id&&id!==FUND&&!ids.has(id))))fail("已有帳務紀錄的團員需要保留，可以修改姓名。");
    updated={...settings,entries:trip.entries};
  }else if(a.type==="entry"){
    const entry=makeEntry(trip,a.entry), exists=trip.entries.some(e=>e.id===entry.id);
    if(exists!==a.edit)fail(exists?"此筆紀錄已經存在。":"找不到要編輯的紀錄。");
    if(!a.edit && trip.entries.length>=1500)fail("這個旅程已達 1,500 筆紀錄。");
    if(entry.kind==="transfer" && !a.edit && !summarize(trip).payments.some(p=>p.from===entry.from&&p.to===entry.to&&p.amount===entry.amount))fail("結算建議已更新，請重新確認付款金額。");
    updated={...trip,entries:exists?trip.entries.map(e=>e.id===entry.id?entry:e):[...trip.entries,entry]};
  }else if(a.type==="remove"){
    if(!trip.entries.some(e=>e.id===a.id))fail("找不到這筆紀錄。");
    updated={...trip,entries:trip.entries.filter(e=>e.id!==a.id)};
  }else fail("更新方式有誤。");
  if(summarize(updated).cash<0)fail("公款餘額不足。請先登記收到的公款，或選擇實際代墊的團員。");
  return updated;
}
export function memberName(trip:Trip,id?:string){return id===FUND?"公款":trip.members.find(m=>m.id===id)?.name??"團員"}
export function recent(entries:Entry[]){return entries.map((entry,index)=>({entry,index})).sort((a,b)=>b.entry.date.localeCompare(a.entry.date)||b.index-a.index).map(v=>v.entry)}

/** Chronological rows for a whole-trip statement. Only fund movements change its running balance. */
export function reportData(trip: Trip) {
  const flows: {entry: Entry; change: number; balance: number}[] = [];
  const expenses: Entry[] = [], transfers: Entry[] = [];
  const totals = new Map<Category, number>();
  let balance = 0;
  for (const entry of recent(trip.entries).reverse()) {
    if (entry.kind === "deposit" || entry.from === FUND) {
      const change = entry.kind === "deposit" ? entry.amount : -entry.amount;
      balance += change;
      flows.push({entry, change, balance});
    }
    if (entry.kind === "expense") {
      const category = entry.category ?? "其他";
      totals.set(category, (totals.get(category) ?? 0) + entry.amount);
      expenses.push(entry);
    } else if (entry.kind === "transfer" && entry.from !== FUND) {
      transfers.push(entry);
    }
  }
  const categories = [...totals].sort((a, b) => b[1] - a[1]);
  return {stats: summarize(trip), flows, expenses, transfers, categories};
}
