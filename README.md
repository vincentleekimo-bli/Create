# 旅帳 Roamfund

用繁體中文管理旅行預收公款、個人代墊與團員結算。手機和桌面瀏覽器共用同一本帳。

## 使用方式

1. 建立旅程，輸入團員、預收目標、保管人和結算幣別。
2. 以「登記收款」記下實際收到的公款，可以分次收取。
3. 新增支出，選公款或實際代墊人，勾選參與團員，平均或自訂金額分攤。外幣支出可輸入該筆匯率。
4. 在「旅程結算」確認公款要退給誰、哪些團員需要互付。交付款項後登記已付。

收款會增加公款餘額與繳款人的已付額。公款支付會減少公款餘額，個人代墊會增加代墊人的已付額。兩種支出都按該筆的分攤名單計算。結算撥還與團員互付會更新往來餘額。正式旅程從零開始，示範資料僅用於試算。

## 開發與驗證

需要 Node.js 22.13 以上、npm 與 Cloudflare D1。專案採 React、TypeScript 與 Vinext。正式帳本儲存在 D1，旅程擁有者可產生共編連結。Sites 代管登入，私人網站的共編者也須先獲得網站存取權。原始碼與 Git 紀錄均不含正式旅程資料。

```sh
npm ci
npm test
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_damp_giant_girl.sql
npm run dev
```

本機資料庫只需套用每個尚未執行的 migration 一次。發佈到 Sites 時由平台套用正式資料庫的 migration。程式將貨幣保存為最小記帳單位，台幣、日圓、越南盾與韓元以整數計，美元、歐元等保留兩位小數。外幣依該筆匯率四捨五入，平均分攤的尾差依團員順序分配。
