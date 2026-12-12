"use client";

import {BookOpen, Check, Pencil, Plus, Trash2} from "lucide-react";
import type {TripItem} from "@/lib/ledger";
import {dateRange, ErrorBox} from "./ui";

type PickerProps = {
  items: TripItem[];
  notice?: string;
  selected: string;
  busy: boolean;
  error: string;
  open: (id: string) => void;
  edit: (item: TripItem) => void;
  remove: (item: TripItem) => void;
  create: () => void;
};

function TripInfo({item}: {item: TripItem}) {
  return <span className="trip-info">
    <strong>{item.title}</strong>
    <small>{dateRange(item)} · {item.count} 筆紀錄</small>
  </span>;
}

export function TripPicker({items, notice, selected, busy, error, open, edit, remove, create}: PickerProps) {
  return <div className="form-body trip-picker">
    {notice && !error && <p className="trip-notice" role="status"><Check size={17}/>{notice}</p>}
    <ErrorBox message={error}/>
    <div className="trip-list" aria-busy={busy}>
      {items.map(item => {
        const demo = item.id === "demo";
        const chosen = item.id === selected;
        return <section className={"trip-card" + (chosen ? " chosen" : "")} key={item.id}>
          <button className="open-trip" disabled={busy} aria-current={chosen ? "true" : undefined}
            onClick={() => open(item.id)}>
            <TripInfo item={item}/>
            {chosen && <span className="current-trip"><Check size={16}/>目前</span>}
          </button>
          <div className="manage-trip">
            <span>{demo ? "示範旅程" : item.owner ? "我建立的" : "共編旅程"}</span>
            {item.owner ? <>
              <button disabled={busy} aria-label={"編輯「" + item.title + "」"} onClick={() => edit(item)}>
                <Pencil size={16}/>編輯
              </button>
              <button className="remove-trip" disabled={busy} aria-label={(demo ? "移除" : "刪除") + "「" + item.title + "」"}
                onClick={() => remove(item)}><Trash2 size={16}/>{demo ? "移除" : "刪除"}</button>
            </> : <small>由建立者管理</small>}
          </div>
        </section>;
      })}
      {!items.length && <p className="muted">{busy ? "讀取旅程中…" : "目前沒有旅程。"}</p>}
    </div>
    <button className="btn primary" disabled={busy} onClick={create}><Plus size={18}/>建立新旅程</button>
    {!items.some(item => item.id === "demo") &&
      <button className="text-button" disabled={busy} onClick={() => open("demo")}><BookOpen size={16}/>查看示範旅程</button>}
  </div>;
}

export function DeleteTripDialog({item, busy, error, cancel, confirm}: {
  item: TripItem; busy: boolean; error: string; cancel: () => void; confirm: () => void;
}) {
  const demo = item.id === "demo";
  return <div className="form-body">
    <div className="trip-to-delete"><TripInfo item={item}/></div>
    <p>{demo ? "將清除這個分頁的示範修改。之後可重新開啟原始範例，正式旅程不受影響。"
      : "這趟旅程的公款、支出、分攤和結算紀錄都會永久刪除。共編者將無法存取，邀請連結也會失效。此操作無法復原。"}</p>
    <ErrorBox message={error}/>
    <div className="modal-actions">
      <button className="btn secondary" autoFocus disabled={busy} onClick={cancel}>取消</button>
      <button className="btn danger" disabled={busy} onClick={confirm}>
        <Trash2 size={16}/>{busy ? "處理中…" : demo ? "確認移除" : "確認刪除"}
      </button>
    </div>
  </div>;
}
