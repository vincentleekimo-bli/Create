import type { Metadata } from "next";
import "./globals.css";
export const metadata:Metadata={title:"旅帳 Roamfund｜旅行分帳",description:"記錄旅程公款與個人代墊，依實際參與的人分攤每一筆支出。",icons:{icon:"/favicon.svg"}};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){
  return <html lang="zh-Hant"><body>{children}</body></html>;
}
