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
