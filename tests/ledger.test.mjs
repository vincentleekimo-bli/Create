import test from "node:test";
import assert from "node:assert/strict";
import { createTrip, applyAction, convert, summarize, FUND, inputMoney, equalShares, makeEntry } from "../lib/ledger.ts";

const members=[{id:"a",name:"阿安"},{id:"b",name:"小白"},{id:"c",name:"小陳"}];
const settings={title:"測試旅程",members,keeper:"a",currency:"TWD",target:"6000",start:"",end:""};
const base={date:"2027-01-01",currency:"TWD",rate:"1",amount:"6000",from:"a",note:""};
const deposit=(id,from,amount)=>({...base,kind:"deposit",id,from,amount,title:"預收公款"});
const expense=(id,from,amount,people,extra={})=>({...base,kind:"expense",id,from,amount,people,title:"旅館",category:"住宿",mode:"equal",...extra});
const add=(t,e)=>applyAction(t,{type:"entry",entry:e,edit:false});
const payment=(p,id,currency)=>({...base,id,kind:"transfer",from:p.from,to:p.to,amount:inputMoney(p.amount,currency),title:"結算",currency});
function settle(t){let i=0;while(summarize(t).payments.length){const p=summarize(t).payments[0];t=add(t,payment(p,"transfer-"+(++i),t.currency));assert.ok(i<100)}return t}

test("預收、公款、指定人代墊與退款結算互不重計",()=>{
 let t=createTrip(settings);for(const e of [deposit("pay-a","a","6000"),deposit("pay-b","b","6000"),expense("hotel",FUND,"9000",["a","b","c"]),expense("food","b","1500",["b","c"])])t=add(t,e);
 const s=summarize(t);assert.equal(s.cash,3000);assert.equal(s.spent,10500);assert.equal(s.advances,1500);
 assert.deepEqual(s.people.map(p=>p.net),[3000,3750,-3750]);
 assert.equal(s.people.reduce((sum,x)=>sum+x.net,0),s.cash);
 const done=summarize(settle(t));assert.equal(done.cash,0);assert.ok(done.people.every(p=>p.net===0));assert.equal(done.spent,10500);
});
test("分攤尾差有固定順序，合計與原交易相符",()=>{
 assert.deepEqual(equalShares(100,["a","b","c"]).map(x=>x.amount),[34,33,33]);
 const t=createTrip(settings);const e=makeEntry(t,expense("x","a","1",["c","b","a"]));
 assert.deepEqual(e.shares.map(s=>s.amount),[1,0,0]);assert.throws(()=>add(t,expense("dup","a","20",["a","a"])));
});
test("外幣依輸入匯率只換算一次，自訂分攤依結算幣別",()=>{
 let t=createTrip(settings);const x=expense("ticket","a","15.25",["a","c"],{currency:"EUR",rate:"35.4",mode:"custom",custom:{a:"300",c:"240"}});
 t=add(t,x);assert.equal(t.entries[0].amount,540);assert.equal(t.entries[0].original.rate,"35.4");
 assert.deepEqual(summarize(t).people.map(p=>p.owed),[300,0,240]);assert.throws(()=>makeEntry(t,{...x,custom:{a:"1",c:"1"}}));
 assert.equal(convert("1","VND","1.005","USD"),101); assert.throws(()=>convert("1.1","VND","1","USD"));
});
test("支出修正、刪除與既有分攤",()=>{
 let t=createTrip(settings);t=add(t,deposit("one","a","100"));t=add(t,expense("hotel",FUND,"70",["a","b"]));
 const newSettings={...settings,members:[...members,{id:"d",name:"丁"}]};t=applyAction(t,{type:"settings",settings:newSettings});
 assert.equal(t.entries[1].shares.length,2);assert.equal(summarize(t).cash,30);
 assert.throws(()=>applyAction(t,{type:"remove",id:"one"}));assert.throws(()=>applyAction(t,{type:"settings",settings:{...settings,currency:"EUR"}}));
 assert.throws(()=>applyAction(t,{type:"settings",settings:{...settings,members:[members[0]]}}));
 t=applyAction(t,{type:"entry",edit:true,entry:expense("hotel",FUND,"60",["b"])});assert.equal(summarize(t).cash,40);
 t=applyAction(t,{type:"remove",id:"hotel"});assert.equal(summarize(t).cash,100);
});
test("部分繳款、重複紀錄、餘額不足與已付建議",()=>{
 let t=createTrip(settings);t=add(t,deposit("one","a","31"));t=add(t,deposit("two","a","19"));
 assert.equal(summarize(t).people[0].paidIn,50);assert.throws(()=>add(t,deposit("two","a","19")));
 assert.throws(()=>add(t,expense("over",FUND,"51",["a"])));const p=summarize(t).payments[0];
 t=add(t,payment(p,"done",t.currency));assert.throws(()=>add(t,payment(p,"again",t.currency)));
});
test("多種團員組合與不同幣別在結算後收支歸零",()=>{
 for(const currency of ["TWD","EUR","VND"]){for(let i=1;i<=50;i++){
  let t=createTrip({...settings,currency});const addIn=(e)=>{t=add(t,{...e,currency})};
  addIn(deposit("aa","a",String(i*11)));addIn(deposit("bb","b",String(i*3)));
  addIn(expense("hh",FUND,String(i*7),["a","b","c"]));addIn(expense("yy","c",String(i*31),i%2?["b","c"]:["a"]));
  const s=summarize(settle(t));assert.equal(s.cash,0);assert.ok(s.people.every(x=>x.net===0));
 }}
});

test("外幣公款、代墊與支出按各自匯率入帳，編輯不會換算兩次", () => {
  const inr = {...deposit("inr", "a", "1000.50"), currency:"INR", rate:"0.4"};
  let trip = add(createTrip(settings), inr);
  trip = add(trip, {...deposit("usd", "b", "10"), currency:"USD", rate:"32"});
  trip = add(trip, expense("lunch", FUND, "50000", ["a", "b"], {currency:"IDR", rate:"0.002"}));
  trip = add(trip, expense("cab", "c", "5", ["b","c"], {currency:"EUR", rate:"34"}));
  const stats = summarize(trip);
  assert.equal(stats.deposits, 720);
  assert.equal(stats.cash, 620);
  assert.equal(stats.spent, 270);
  assert.equal(stats.advances, 170);
  assert.deepEqual(trip.entries[0].original, {currency:"INR", value:"1000.50", rate:"0.4"});
  const edited = applyAction(trip, {type:"entry", edit:true, entry:{...inr, note:"已核對"}});
  assert.equal(summarize(edited).cash, 620);
  assert.equal(edited.entries[1].original.rate, "32");
  const done = summarize(settle(edited));
  assert.equal(done.cash, 0);
  assert.ok(done.people.every(person => person.net === 0));
});

test("舊版公款、錯誤匯率與跨幣別結算", () => {
  const old = createTrip(settings);
  old.entries.push({id:"original", kind:"deposit", date:"2026-12-01", title:"預收公款",
    amount:600, from:"a", to:FUND, note:""});
  const next = add(old, {...deposit("new", "b", "11.25"), currency:"CHF", rate:"40"});
  assert.equal(summarize(next).cash, 1050);
  assert.equal(next.entries[0].original, undefined);
  for (const rate of ["", "0", "-1", "1.000000001"]) {
    assert.throws(() => add(old, {...deposit("invalid", "c", "50"), currency:"EUR", rate}));
  }
  assert.throws(() => add(old, {...deposit("invalid", "c", "50"), currency:"XXX", rate:"1"}));
  assert.throws(() => add(old, {...payment(summarize(old).payments[0],"invalid","TWD"),currency:"EUR"}));
});

test("新幣別支援建帳、收款和分攤，金額精確到最小單位", () => {
  const codes = ["HKD","MOP","INR","IDR","MYR","PHP","AED","QAR","SAR","AUD",
    "CAD","NZD","CHF","SEK","NOK","DKK","CZK","HUF","PLN","TRY"];
  for (const currency of codes) {
    let trip = createTrip({...settings, currency, target:"15.01"});
    trip = add(trip, {...deposit("cash","a","15.01"), currency});
    trip = add(trip, expense("tickets",FUND,"5.01",["a","b"],{currency}));
    assert.equal(summarize(trip).cash, 1000);
    assert.deepEqual(trip.entries[1].shares.map(s => s.amount), [251,250]);
    assert.equal(summarize(settle(trip)).cash, 0);
  }
});
