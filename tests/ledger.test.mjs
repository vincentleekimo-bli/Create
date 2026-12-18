import test from "node:test";
import assert from "node:assert/strict";
import {inflateSync, crc32} from "node:zlib";
import {longPng} from "../lib/long-png.ts";
import {readPhoto, searchPhotos} from "../lib/cover.ts";
import { reportData, createTrip, applyAction, convert, summarize, FUND, inputMoney, equalShares, makeEntry } from "../lib/ledger.ts";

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

test("報表依日期與同日登記順序列出公款，代墊和互付不更動公款", () => {
  const original = createTrip(settings);
  const trip = add(add(add(original,
    {...deposit("deposit","a","100"), date:"2027-01-03"}),
    expense("hotel", FUND, "60", ["a","b","c"], {date:"2027-01-03"})),
    expense("car","c","100",["a","b"], {date:"2027-01-01",category:"租車"}));
  const paid = settle(trip);
  for (const e of paid.entries) if (e.kind === "transfer") e.date = "2027-01-04";
  const input = structuredClone(paid);
  const result = reportData(paid);
  assert.deepEqual(result.expenses.map(e => e.id), ["car","hotel"]);
  assert.deepEqual(result.categories, [["租車",100],["住宿",60]]);
  assert.equal(result.stats.spent,160);
  assert.equal(result.stats.advances,100);
  assert.equal(result.stats.refunds,40);
  assert.equal(result.flows.length,3);
  assert.equal(result.flows.at(-1).balance,result.stats.cash);
  assert.deepEqual(result.flows.map(f=>f.balance),[100,40,0]);
  assert.deepEqual(result.transfers.map(e=>[e.from,e.to,e.amount]),[["b","c",40],["b","a",30]]);
  assert.deepEqual(input,paid);
});

test("外幣匯出保留原幣與匯率，按已記帳的折合金額分類，不受首頁五筆限制", () => {
  let trip=createTrip(settings);
  assert.deepEqual(reportData(trip).flows,[]);
  trip=add(trip,{...deposit("eur","a","120"),currency:"EUR",rate:"34"});
  for (let i=0; i<8; i++) {
    trip=add(trip,expense("lunch"+i,FUND,"100000",["a","b"],{currency:"VND",rate:"0.0012",category:"餐飲"}));
  }
  const r=reportData(trip);
  assert.deepEqual(r.categories,[["餐飲",960]]);
  assert.equal(r.flows[0].entry.original.rate,"34");
  assert.equal(r.expenses.length,8);
  assert.equal(r.flows.length,9);
  assert.deepEqual(r.expenses[0].original,{currency:"VND",value:"100000",rate:"0.0012"});
  assert.deepEqual(r.flows.map(f=>f.balance),[4080,3960,3840,3720,3600,3480,3360,3240,3120]);
});

test("長圖將分段像素合併成單張 PNG，檢查尺寸、校驗碼、每列內容和不完整輸入", async () => {
  async function* pixels() {
    yield new Uint8ClampedArray([12,34,56,255, 1,2,3,255]);
    yield new Uint8ClampedArray([50,60,70,255, 11,22,33,255, 101,201,100,255, 40,50,60,255]);
  }
  const file = await longPng(2,3,pixels());
  assert.equal(file.type,"image/png");
  const png = Buffer.from(await file.arrayBuffer());
  assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
  const parts = {};
  for(let i=8; i<png.length;) {
    const length=png.readUInt32BE(i);
    const kind=png.subarray(i+4,i+8).toString();
    parts[kind]=png.subarray(i+8,i+8+length);
    assert.equal(crc32(png.subarray(i+4,i+8+length)),png.readUInt32BE(i+8+length));
    i+=length+12;
  }
  assert.deepEqual(Object.keys(parts),["IHDR","IDAT","IEND"]);
  assert.equal(parts.IHDR.readUInt32BE(0),2);
  assert.equal(parts.IHDR.readUInt32BE(4),3);
  assert.deepEqual([...inflateSync(parts.IDAT)],[
    0,12,34,56,255,1,2,3,255,
    0,50,60,70,255,11,22,33,255,
    0,101,201,100,255,40,50,60,255
  ]);
  await assert.rejects(longPng(2,4,pixels()), /內容不完整/);
  await assert.rejects(longPng(3,3,pixels()), /列寬/);
});

test("編輯旅程保留舊帳、團員代號與分攤，已有帳務不能換結算幣或移除當事人", () => {
  let trip = add(createTrip(settings), deposit("cash","a","6000"));
  trip = add(trip, expense("hotel",FUND,"4000",["a","b"]));
  const edited = applyAction(trip,{type:"settings",settings:{
    ...settings,title:"修改後的旅程",start:"2027-05-01",end:"2027-05-20",keeper:"b",target:"7500",
    members:[members[0],{id:"b",name:"阿白"},{id:"new",name:"新團員"}],
  }});
  assert.equal(edited.title,"修改後的旅程");
  assert.equal(edited.target,7500);
  assert.equal(edited.keeper,"b");
  assert.equal(edited.end,"2027-05-20");
  assert.deepEqual(edited.entries,trip.entries);
  assert.equal(summarize(edited).cash,2000);
  assert.equal(summarize(edited).people[1].owed,2000);
  assert.throws(()=>applyAction(trip,{type:"settings",settings:{...settings,currency:"EUR"}}),/結算幣別/);
  assert.throws(()=>applyAction(trip,{type:"settings",settings:{...settings,members:[members[0]]}}),/團員/);
});

test("從旅程清單刪除指定旅程時核對建立者及版本，連同共編權限刪除，保留其他旅程", async () => {
  const {DatabaseSync} = await import("node:sqlite");
  const {readFileSync} = await import("node:fs");
  const {deleteTrip,listTrips} = await import("../lib/trip-store.ts");
  const sql = new DatabaseSync(":memory:");
  try {
    sql.exec("PRAGMA foreign_keys = ON");
    sql.exec(readFileSync(new URL("../drizzle/0000_damp_giant_girl.sql",import.meta.url),"utf8"));
    // Exercise the production SQL against a disposable, foreign-key-enforced database.
    const db = {
      prepare(text) {
        const stmt = sql.prepare(text);
        return {bind:(...args)=>({
          all:()=>({results:stmt.all(...args)}),
          run:()=>({meta:stmt.run(...args)}),
        })};
      },
      batch(statements) {
        sql.exec("BEGIN");
        try {
          const result=statements.map(s=>s.run());
          sql.exec("COMMIT");
          return result;
        } catch(e) {
          sql.exec("ROLLBACK");
          throw e;
        }
      },
    };
    const original = add(createTrip({...settings,start:"2027-01-11"}),deposit("one","a","100"));
    const insert = sql.prepare("INSERT INTO travel_books VALUES (?,?,3,?,'op',?)");
    for (const id of ["current","old","private"]) {
      insert.run(id,id==="private"?"other":"owner",JSON.stringify(original),"invite-"+id);
    }
    sql.exec("INSERT INTO travel_editors VALUES ('old','editor'),('current','editor'),('old','another')");
    const visible = await listTrips(db,"owner");
    assert.deepEqual(visible.map(v=>v.id),["old","current"]);
    assert.deepEqual(visible[0],{id:"old",title:settings.title,owner:true,version:3,start:"2027-01-11",end:"",count:1});
    assert.equal((await listTrips(db,"editor"))[0].owner,false);
    assert.equal((await listTrips(db,"visitor")).length,0);
    assert.equal(await deleteTrip(db,"old","editor",3),false);
    assert.equal(await deleteTrip(db,"old","owner",2),false);
    assert.equal((await listTrips(db,"another")).length,1);
    assert.equal(await deleteTrip(db,"old","owner",3),true);
    assert.equal(await deleteTrip(db,"old","owner",3),false);
    assert.deepEqual((await listTrips(db,"editor")).map(v=>v.id),["current"]);
    assert.equal((await listTrips(db,"another")).length,0);
    assert.equal(sql.prepare("SELECT id FROM travel_books WHERE invite_hash='invite-old'").get(),undefined);
    assert.equal(sql.prepare("SELECT body FROM travel_books WHERE id='current'").get().body,JSON.stringify(original));
    assert.equal(await deleteTrip(db,"current","owner",3),true);
    assert.deepEqual(await listTrips(db,"owner"),[]);
    assert.equal((await listTrips(db,"other")).length,1);
  } finally {
    sql.close();
  }
});

const examplePhoto={
  file:"City view.jpg", src:"https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/City_view.jpg/1280px-City_view.jpg",
  author:"Camera",license:"CC BY-SA 4.0",terms:"https://creativecommons.org/licenses/by-sa/4.0/"
};

test("設定、更換、清除封面與舊版設定相容，帳務保持不變",()=>{
  const trip=add(createTrip(settings),deposit("pay","a","1000"));
  assert.equal(trip.destination,undefined);
  const change=(t,patch)=>applyAction(t,{type:"settings",settings:{...settings,...patch}});
  const picked=change(trip,{destination:" 台北 ",cover:examplePhoto});
  assert.equal(picked.destination,"台北");
  assert.deepEqual(JSON.parse(JSON.stringify(picked)).cover,examplePhoto);
  const renamed=change(picked,{title:"新名稱"});
  assert.deepEqual(renamed.cover,examplePhoto);
  assert.equal(renamed.destination,"台北");
  assert.deepEqual(change(renamed,{destination:"台北"}).cover,examplePhoto);
  const another=change(renamed,{destination:"京都"});
  assert.equal(another.cover,undefined);
  const cleared=change(picked,{destination:"",cover:examplePhoto});
  assert.deepEqual(cleared,trip);
  assert.deepEqual(summarize(another),summarize(trip));
  assert.throws(()=>createTrip({...settings,destination:"長".repeat(81)}));
});

test("封面只允許 Wikimedia 圖片和明確授權，不保留額外欄位",()=>{
  assert.deepEqual(readPhoto({...examplePhoto,extra:"ignored"}),examplePhoto);
  for(const patch of [
    {src:"https://thumb.wikimedia.org.test/a.jpg"},{src:examplePhoto.src+"?ref=example"},
    {terms:"javascript:alert(1)"},{author:"<script>"},{license:"All rights reserved"},{file:"Seal.svg"}
  ]){
    assert.equal(createTrip({...settings,destination:"台北",cover:{...examplePhoto,...patch}}).cover,undefined);
  }
});

test("跳過同名非地點，先取全景照片，移除標記、直幅、地圖與未授權檔案",async t=>{
  const claim=value=>[{rank:"normal",mainsnak:{datavalue:{value}}}];
  const files=["View.jpg","City view.jpg","Tall.jpg","Other.jpg"];
  const pages=files.map((file,index)=>({title:"File:"+file,imageinfo:[{
    width:index===2?750:1280,height:780,mime:"image/jpeg",
    thumburl:examplePhoto.src.replaceAll("City_view",file.slice(0,-4).replace(" ","_"))+"?utm_source=source",
    extmetadata:{Artist:{value:"<a href='/user'>Camera</a>"},LicenseShortName:{value:index===3?"Unknown":examplePhoto.license},
      LicenseUrl:{value:examplePhoto.terms}}
  }]}));
  const responses=[
    {search:[{id:"Q1",label:"東京塔"},{id:"Q2",label:"東京鐵塔",match:{text:"東京塔"}}]},
    {entities:{Q1:{claims:{P18:claim("Movie.jpg")}}}},
    {entities:{Q2:{claims:{
      P625:claim({latitude:35.6,longitude:139.7}),P4291:claim(files[1]),P948:claim("Town map.jpg"),
      P5252:claim(files[2]),P18:claim(files[0]),P3451:claim(files[3])
    }}}},
    {query:{pages}}
  ];
  const signal=new AbortController().signal;
  const urls=[];
  t.mock.method(globalThis,"fetch",async (url,init)=>{
    assert.equal(init.credentials,"omit");
    assert.equal(init.referrerPolicy,"no-referrer");
    assert.equal(init.signal,signal);
    urls.push(new URL(url));
    return Response.json(responses.shift());
  });
  const photos=await searchPhotos("東京塔",signal);
  assert.deepEqual(photos.map(p=>p.file),[files[1],files[0]]);
  assert.deepEqual(photos[0],examplePhoto);
  assert.equal(urls[0].searchParams.get("search"),"東京塔");
  assert.equal(urls[3].hostname,"commons.wikimedia.org");
  assert.ok(!urls[3].searchParams.get("titles").includes("map"));
});

test("空白目的地不連網，沒有精確配對時不採用名稱相近的地點",async t=>{
  const fetcher=t.mock.method(globalThis,"fetch",async()=>Response.json({search:[{id:"Q1",label:"Yorkshire"}]}));
  const {signal}=new AbortController();
  assert.deepEqual(await searchPhotos(" ",signal),[]);
  assert.equal(fetcher.mock.callCount(),0);
  assert.deepEqual(await searchPhotos("York",signal),[]);
  assert.equal(fetcher.mock.callCount(),1);
});
