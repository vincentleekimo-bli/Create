import {FUND, memberName, numbers, reportData, today} from "./ledger";
import type {Entry, Trip} from "./ledger";
import {longPng} from "./long-png";

export type ReportOptions = {settlement: boolean; notes: boolean; demo: boolean};
export type ReportImage = {png: Blob; previews: Blob[]; width: number; height: number; filename: string};

const W = 1080, L = 48, R = W - L, INNER = R - L;
const ink = "#183b32", pine = "#0d493d", muted = "#51685f";
const credit = "#00765d", debit = "#a34526", line = "#d6e2da", wash = "#edf4ef";
const chart = ["#15745c", "#d49633", "#508397", "#bc6945", "#829e4b", "#8a78a2", "#838f8a"];
const font = (px: number, weight = 500) =>
  weight + " " + px + 'px Arial, "PingFang TC", "Microsoft JhengHei", "Noto Sans CJK TC", sans-serif';

function shareText(trip: Trip, entry: Entry) {
  const shares = entry.shares ?? [];
  if (!shares.length) return "";
  const groups = new Map<number, string[]>();
  for (const {id, amount} of shares) {
    if (!groups.has(amount)) groups.set(amount, []);
    groups.get(amount)!.push(memberName(trip, id));
  }
  if (groups.size === 1 && shares.length === trip.members.length) {
    return "全員 " + shares.length + " 人分攤，每人 " + numbers(shares[0].amount, trip.currency);
  }
  return "分攤　" + [...groups].map(([amount, names]) =>
    names.join("、") + (names.length > 1 ? " 各 " : " ") + numbers(amount, trip.currency)
  ).join("　／　");
}

type Cell = {text: string; color?: string; weight?: number; px?: number};
type Block = {start: number; end: number; draw: (y: number) => void};

// Measure the actual device fonts first. Each block can then be painted into
// the final bitmap or into intersecting strips with identical coordinates.
function layout(ctx: CanvasRenderingContext2D, trip: Trip, options: ReportOptions, date: string) {
  const {stats, expenses, flows, categories, transfers} = reportData(trip);
  const num = (amount: number) => numbers(amount, trip.currency);
  const person = (id?: string) => memberName(trip, id);
  const blocks: Block[] = [];
  let y = 0;
  function add(height: number, draw: Block["draw"]) {
    blocks.push({start: y, end: y + height, draw});
    y += height;
  }
  function rect(x: number, top: number, w: number, h: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(x, top, w, h);
  }
  function text(value: string, x: number, center: number, px: number, color = ink,
                weight = 500, align: CanvasTextAlign = "left", max = INNER) {
    ctx.font = font(px, weight);
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(value, x, center, max);
  }
  const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("zh-Hant") : null;
  function wrap(value: string, max: number, px: number, weight = 500) {
    ctx.font = font(px, weight);
    const clean = value.replace(/[\r\n\t]+/g, " ");
    if (ctx.measureText(clean).width <= max) return [clean];
    const chars = segmenter ? Array.from(segmenter.segment(clean), s => s.segment) : Array.from(clean);
    const lines: string[] = [];
    let current = "";
    for (const char of chars) {
      if (current && ctx.measureText(current + char).width > max) {
        lines.push(current.trimEnd());
        current = "";
      }
      if (current || char.trim()) current += char;
    }
    if (current) lines.push(current);
    return lines;
  }

  const title = wrap(trip.title, 860, 54, 700);
  const headH = 167 + 68 * title.length;
  const dates = [trip.start, trip.end].filter(Boolean).map(d => d.replaceAll("-", ".")).join(" – ")
    + (trip.start && !trip.end ? " 出發" : !trip.start && trip.end ? " 結束" : "");
  add(headH, top => {
    rect(0, top, W, headH, pine);
    // Two green mountain ridges and a sun echo the trip cover.
    ctx.fillStyle = "#f4c975";
    ctx.beginPath();
    ctx.arc(964, top + 88, 43, 0, Math.PI * 2);
    ctx.fill();
    const ridge = (color: string, points: [number, number][]) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(W, top + headH);
      for (const [x, offset] of points) ctx.lineTo(x, top + headH - offset);
      ctx.closePath();
      ctx.fill();
    };
    ridge("#276655", [[600,0],[764,75],[835,54],[934,135],[1030,79],[W,97]]);
    ridge("#175747", [[705,0],[863,67],[929,39],[1020,100],[W,65]]);
    text("旅帳   Roamfund", L, top + 47, 30, "#ffe0a2", 700);
    text(options.demo ? "示範帳本" : "旅費報表", 327, top + 47, 28, "#d6eae1", 600);
    title.forEach((s, i) => text(s, L, top + 114 + i * 68, 54, "#ffffff", 700, "left", 860));
    text([dates, trip.members.length + " 位團員", trip.currency + " 結算"].filter(Boolean).join("   ·   "),
      L, top + headH - 45, 29, "#e3f3ec", 500, "left", 865);
  });
  add(148, top => {
    rect(0, top, W, 148, "#e7f1e8");
    const metrics = [["已收公款", stats.deposits], ["公款餘額", stats.cash], ["旅程總支出", stats.spent]] as const;
    metrics.forEach(([label, value], i) => {
      const x = (i + .5) * W / 3;
      if (i) rect(i * W / 3, top + 33, 2, 82, "#c3d7ca");
      text(label, x, top + 43, 30, muted, 600, "center");
      text(num(value), x, top + 100, 47, pine, 700, "center", 328);
    });
  });

  function heading(label: string, summary: string) {
    add(104, top => {
      rect(L, top + 37, 8, 38, "#d59a41");
      text(label, L + 25, top + 58, 39, ink, 700);
      text(summary, R, top + 60, 28, muted, 500, "right", 635);
    });
  }
  function total(label: string, amount: number) {
    add(72, top => {
      rect(L, top, INNER, 72, "#e6f1ea");
      text(label, L + 16, top + 37, 30, pine, 700, "left", 610);
      text(num(amount), R - 16, top + 37, 34, pine, 700, "right", 328);
    });
  }
  function table(widths: number[], labels: string[], numeric: number[]) {
    let row = 0;
    const cols = widths.map((w, i) => {
      const right = numeric.includes(i);
      const start = L + widths.slice(0, i).reduce((sum, n) => sum + n, 0);
      return {x: start + (right ? w - 14 : 14), max: w - 28, align: right ? "right" as const : "left" as const};
    });
    add(62, top => {
      rect(L, top, INNER, 62, wash);
      cols.forEach(({x, align, max}, i) => text(labels[i], x, top + 32, 28, muted, 700, align, max));
    });
    return (input: (Cell | string)[], details: string[] = []) => {
      const cells = input.map((item, i) => {
        const cell = typeof item === "string" ? {text: item} : item;
        const px = cell.px ?? 31, weight = cell.weight ?? (numeric.includes(i) ? 600 : 500);
        const parts = numeric.includes(i) ? [cell.text] : wrap(cell.text, cols[i].max, px, weight);
        return {...cell, parts, px, weight};
      });
      const lines = details.filter(Boolean).flatMap(s => wrap(s, INNER - 44, 27));
      const mainH = Math.max(...cells.map(c => c.parts.length)) * 41;
      const h = 29 + mainH + (lines.length ? 7 + lines.length * 36 : 0);
      const stripe = row++ % 2;
      add(h, top => {
        if (stripe) rect(L, top, INNER, h, "#f8faf8");
        cells.forEach(({parts, color, weight, px}, i) => {
          const {x, max, align} = cols[i];
          parts.forEach((s, n) => text(s, x, top + 36 + n * 41, px, color, weight, align, max));
        });
        lines.forEach((s, n) => text(s, L + 20, top + mainH + 39 + n * 36, 27, muted, 500, "left", INNER - 44));
        rect(L, top + h - 1, INNER, 1, line);
      });
    };
  }
  const when = (entry: Entry) => ({text: entry.date.replaceAll("-", "/"), px: 28, color: muted});
  function details(e: Entry) {
    const fx = e.original;
    return [
      fx && fx.currency !== trip.currency ? "原幣　" + fx.currency + " " + fx.value + " × " + fx.rate : "",
      options.notes && e.note ? "備註　" + e.note : "",
    ];
  }

  if (categories.length) {
    heading("支出分類", expenses.length + " 筆支出  ·  " + trip.currency);
    categories.forEach(([name, value], i) => {
      const share = value / stats.spent;
      add(58, top => {
        text(name, L + 12, top + 29, 30, ink, 600);
        const bar = (length: number, color: string) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          // Keep rounded ends inside the proportional width, even for tiny shares.
          if (ctx.roundRect) ctx.roundRect(166, top + 17, length, 22, 11);
          else ctx.rect(166, top + 17, length, 22);
          ctx.fill();
        };
        bar(468, "#ecf1ee");
        bar(468 * share, chart[i % chart.length]);
        text((100 * share).toFixed(1) + "%", 764, top + 29, 28, muted, 500, "right", 112);
        text(num(value), R - 14, top + 29, 32, ink, 700, "right", 230);
      });
    });
  }

  heading("公款往來", "保管人　" + person(trip.keeper));
  if (flows.length) {
    const row = table([204, 322, 222, 236], ["日期", "項目", "收支", "結餘"], [2, 3]);
    for (const {entry: e, change, balance} of flows) {
      const label = e.kind === "deposit" ? person(e.from) + " 繳款" :
        e.kind === "transfer" ? "撥還給 " + person(e.to) : e.title;
      row([when(e), label, {text: (change > 0 ? "+" : "−") + num(Math.abs(change)),
        color: change > 0 ? credit : debit}, num(balance)], e.kind === "expense" ? [] : details(e));
    }
  } else add(68, top => text("尚無公款往來", L + 15, top + 34, 30, muted));
  total("公款支出 " + num(stats.fundSpent) + "　已撥還 " + num(stats.refunds) + "　｜　餘額", stats.cash);

  heading("支出明細", "公款 " + num(stats.fundSpent) + "  ·  代墊 " + num(stats.advances));
  if (expenses.length) {
    const row = table([204, 358, 192, 230], ["日期", "分類與項目", "付款方", "金額"], [3]);
    for (const e of expenses) {
      row([when(e), (e.category ?? "其他") + " · " + e.title, person(e.from), num(e.amount)],
        [shareText(trip, e), ...details(e)]);
    }
  } else add(68, top => text("尚無支出紀錄", L + 15, top + 34, 30, muted));
  total("旅程總支出（" + trip.currency + "）", stats.spent);

  if (options.settlement) {
    if (transfers.length) {
      heading("團員互付", "已付款，未計入旅程支出");
      const row = table([204, 272, 272, 236], ["日期", "付款人", "收款人", "金額"], [3]);
      for (const e of transfers) row([when(e), person(e.from), person(e.to), num(e.amount)], details(e));
    }
    heading("團員結算", "已計入公款撥還與團員互付");
    const row = table([212, 174, 170, 174, 254], ["團員", "已繳公款", "代墊", "應分攤", "結算餘額"], [1, 2, 3, 4]);
    for (const p of stats.people) {
      const outcome = p.net ? (p.net > 0 ? "應收 " : "應補 ") + num(Math.abs(p.net)) : "已結清";
      row([p.name, num(p.paidIn), num(p.advanced), num(p.owed),
        {text: outcome, color: p.net > 0 ? credit : p.net < 0 ? debit : muted, weight: 700}]);
    }
  }
  add(112, top => {
    text("旅帳   Roamfund", L, top + 53, 28, pine, 700);
    text(trip.currency + " 結算   ·   匯出於 " + date.replaceAll("-", "/"), R, top + 53, 27, muted, 500, "right");
  });
  return {blocks, height: y};
}

function asPng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(
    blob => blob?.size ? resolve(blob) : reject(new Error("無法產生圖片，請關閉其他分頁後重試。")), "image/png"
  ));
}

export async function renderReport(trip: Trip, options: ReportOptions, signal: AbortSignal): Promise<ReportImage> {
  const date = today();
  const safe = trip.title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_");
  const filename = safe + "_旅費明細_" + date + ".png";
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", {alpha: false});
  if (!ctx) throw new Error("目前瀏覽器無法產生圖片，請使用 Safari 或 Chrome。");
  const plan = layout(ctx, trip, options, date);
  const width = plan.height <= 6500 ? 1350 : plan.height <= 12000 ? W : 900;
  const scale = width / W, height = Math.ceil(plan.height * scale);
  function paint(start: number, rows: number) {
    signal.throwIfAborted();
    canvas.width = width;
    canvas.height = rows;
    ctx!.fillStyle = "#ffffff";
    ctx!.fillRect(0, 0, width, rows);
    ctx!.setTransform(scale, 0, 0, scale, 0, -start);
    for (const b of plan.blocks) {
      if (b.end * scale > start && b.start * scale < start + rows) b.draw(b.start);
    }
  }
  try {
    // Stay below mobile canvas area limits. Taller reports still download
    // as a single PNG, but are previewed in smaller pieces on this device.
    if (height < 15500 && width * height <= 13_000_000) {
      paint(0, height);
      const png = await asPng(canvas);
      return {png, previews: [png], width, height, filename};
    }
    const previews: Blob[] = [];
    async function* strips() {
      for (let start = 0; start < height; start += 2048) {
        const rows = Math.min(2048, height - start);
        paint(start, rows);
        previews.push(await asPng(canvas));
        yield ctx!.getImageData(0, 0, width, rows).data;
      }
    }
    const png = await longPng(width, height, strips());
    return {png, previews, width, height, filename};
  } finally {
    canvas.width = canvas.height = 1;
  }
}
