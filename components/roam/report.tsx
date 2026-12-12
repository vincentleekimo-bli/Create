"use client";

import {useEffect, useState} from "react";
import {Download, ImageDown, Share2, ZoomIn, ZoomOut} from "lucide-react";
import {FUND, type Book} from "@/lib/ledger";
import {renderReport} from "@/lib/report-image";
import {ErrorBox} from "./ui";

type Preview = {
  src: string[];
  download: string;
  file: File;
  canShare: boolean;
  width: number;
  height: number;
};

export function ReportDialog({book}: {book: Book}) {
  const [settlement, setSettlement] = useState(true);
  const [notes, setNotes] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [preview, setPreview] = useState<Preview>();
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [sharing, setSharing] = useState(false);
  const {trip} = book;
  const hasNotes = trip.entries.some(e => e.note && (settlement || e.kind !== "transfer" || e.from === FUND));

  useEffect(() => {
    const controller = new AbortController();
    const urls: string[] = [];
    const url = (blob: Blob) => {
      const value = URL.createObjectURL(blob);
      urls.push(value);
      return value;
    };
    setPreview(undefined);
    setError("");
    const frame = requestAnimationFrame(async () => {
      try {
        const result = await renderReport(trip, {settlement, notes, demo: book.id === "demo"}, controller.signal);
        if (controller.signal.aborted) return;
        const file = new File([result.png], result.filename, {type: "image/png"});
        const download = url(result.png);
        const src = result.previews.map(part => part === result.png ? download : url(part));
        let canShare = false;
        try {
          canShare = typeof navigator.share === "function" && !!navigator.canShare?.({files: [file]});
        } catch { /* A browser may allow downloading but not file sharing. */ }
        setPreview({file, download, src, canShare, width: result.width, height: result.height});
      } catch (reason) {
        if (!controller.signal.aborted) setError(reason instanceof Error && /[\u3400-\u9fff]/.test(reason.message)
          ? reason.message : "圖片產生失敗，請重試或使用最新版 Safari 或 Chrome。");
      }
    });
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
      urls.forEach(value => URL.revokeObjectURL(value));
    };
  }, [trip, book.id, settlement, notes, retry]);

  async function share() {
    if (!preview || sharing) return;
    setSharing(true);
    setError("");
    try {
      await navigator.share({files: [preview.file]});
    } catch (reason) {
      if (!(reason instanceof Error && reason.name === "AbortError")) {
        setError("這台裝置無法直接分享圖片，請先下載 PNG。");
      }
    } finally {
      setSharing(false);
    }
  }

  return <>
    <div className="report-options">
      <div className="report-options-line">
        <strong>整趟旅程 · {trip.entries.length} 筆紀錄</strong>
        <button type="button" className="text-button" disabled={!preview} aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
          {zoom ? <ZoomOut size={17}/> : <ZoomIn size={17}/>}
          {zoom ? "符合寬度" : "放大預覽"}
        </button>
      </div>
      <div className="report-choices">
        <label><input type="checkbox" checked={settlement} onChange={e => setSettlement(e.target.checked)}/>團員結算</label>
        {hasNotes && <label><input type="checkbox" checked={notes} onChange={e => setNotes(e.target.checked)}/>顯示備註</label>}
      </div>
    </div>
    <div className="report-view" tabIndex={0} aria-label="帳務圖片預覽" role="region" aria-busy={!preview && !error}>
      {preview ? <div className={"report-paper" + (zoom ? " enlarged" : "")}>
        {preview.src.map((src, index) =>
          <img key={src} src={src} alt={index ? "" : trip.title + "的公款往來與支出明細預覽"}
            onError={() => setError("無法顯示預覽，請下載完整 PNG 查看。")}/>)}
      </div> : <div className="report-empty" role="status">
        <ImageDown size={34}/>
        {error ? <button type="button" className="btn secondary" onClick={() => setRetry(retry + 1)}>重新產生</button> : "正在產生圖片…"}
      </div>}
    </div>
    <div className="report-footer">
      <ErrorBox message={error}/>
      {preview && <p>{preview.width} × {preview.height} px　·　{preview.src.length > 1
        ? "預覽分段顯示，下載為一張長圖" : "可長按圖片儲存或分享"}</p>}
      <div className="report-buttons">
        {preview ? <a className={"btn " + (preview.canShare ? "secondary" : "primary")} href={preview.download} download={preview.file.name}>
          <Download size={18}/>下載 PNG
        </a> : <button type="button" className="btn primary" disabled><Download size={18}/>下載 PNG</button>}
        {preview?.canShare && <button type="button" className="btn primary" disabled={sharing} onClick={share}>
          <Share2 size={17}/>分享圖片
        </button>}
      </div>
    </div>
  </>;
}
