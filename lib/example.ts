import {applyAction,createTrip,FUND} from "./ledger";
import type {Book,EntryInput} from "./ledger";

const members=[{id:"vincent",name:"Vincent"},{id:"an",name:"小安"},{id:"zhe",name:"阿哲"},{id:"yi",name:"怡君"}];
const people=members.map(m=>m.id);
let trip=createTrip({title:"巴伐利亞自駕之旅",currency:"TWD",keeper:"vincent",members,target:"6000",start:"2027-06-12",end:"2027-06-18"});
const base={date:"2027-06-01",currency:"TWD",rate:"1",title:"",note:""};
const entries:EntryInput[]=[
  ...people.slice(0,3).map((from,i)=>({...base,id:"demo-pay-"+i,kind:"deposit" as const,amount:"6000",from})),
  {...base,id:"demo-hotel",kind:"expense",title:"山景旅館訂金",date:"2027-06-05",category:"住宿",from:FUND,amount:"7200",people,mode:"equal"},
  {...base,id:"demo-car",kind:"expense",title:"自駕租車訂金",date:"2027-06-08",category:"租車",from:FUND,amount:"3600",people,mode:"equal"},
  {...base,id:"demo-dinner",kind:"expense",title:"慕尼黑晚餐",date:"2027-06-12",category:"餐飲",from:"an",amount:"1560",people,mode:"equal"},
  {...base,id:"demo-ticket",kind:"expense",title:"新天鵝堡門票",date:"2027-06-13",category:"門票",from:"zhe",amount:"840",people:["vincent","zhe"],mode:"equal"},
];
for(const entry of entries)trip=applyAction(trip,{type:"entry",entry,edit:false});
export const EXAMPLE:Book={id:"demo",owner:true,version:1,trip};
