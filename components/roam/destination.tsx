"use client";
import {useEffect, useState} from "react";
import {Camera, MapPin, RefreshCw, X} from "lucide-react";
import {readPhoto, searchPhotos, type CoverPhoto} from "@/lib/cover";
import type {Trip} from "@/lib/ledger";

type Results = {place: string; photos: CoverPhoto[]; failed?: boolean};
const recent = new Map<string, CoverPhoto[]>();

export function useDestination(raw: string, trip?: Trip, editing = false) {
  const [composing, setComposing] = useState(false);
  const [choice, setChoice] = useState<{place:string; src:string}>();
  const [result, setResult] = useState<Results>();
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [retry, setRetry] = useState(0);
  const place = composing ? "" : raw.trim();
  const saved = place && place === trip?.destination ? readPhoto(trip.cover) : undefined;
  const needSearch = Boolean(place && (editing || !saved || unavailable.includes(saved.src)));
  const found = result?.place === place ? result : undefined;
  const candidates = found?.photos ?? recent.get(place) ?? [];
  const photos = (saved ? [saved, ...candidates.filter(p => p.src !== saved.src)] : candidates)
    .filter(p => !unavailable.includes(p.src));
  const selected = choice?.place === place ? photos.find(p => p.src === choice.src) : undefined;
  const photo = selected ?? photos[0];

  useEffect(() => {
    if (!needSearch || recent.has(place)) return;
    const controller = new AbortController();
    let closed = false;
    let timeout: number;
    const delay = window.setTimeout(async () => {
      timeout = window.setTimeout(() => controller.abort(), 16000);
      try {
        const items = await searchPhotos(place, controller.signal);
        if (closed) return;
        if (items.length) {
          if (recent.size >= 20) recent.delete(recent.keys().next().value!);
          recent.set(place, items);
        }
        setResult({place, photos: items});
      } catch {
        if (!closed) setResult({place, photos: [], failed: true});
      } finally {
        window.clearTimeout(timeout);
      }
    }, editing ? 650 : 0);
    return () => {
      closed = true;
      controller.abort();
      window.clearTimeout(delay);
      window.clearTimeout(timeout);
    };
  }, [place, editing, needSearch, retry]);

  return {
    place, photo, setComposing,
    loading: needSearch && !found && !recent.has(place),
    failed: found?.failed || candidates.some(p => unavailable.includes(p.src)),
    count: photos.length, index: photos.indexOf(photo),
    next() {
      const next = photos[(photos.indexOf(photo) + 1) % photos.length];
      if (next) setChoice({place, src: next.src});
    },
    retry() {
      recent.delete(place);
      setUnavailable([]);
      setResult(undefined);
      setRetry(n => n + 1);
    },
    skip() {
      if (photo) setUnavailable(prev => prev.includes(photo.src) ? prev : [...prev, photo.src]);
    }
  };
}

export function Credit({photo}: {photo: CoverPhoto}) {
  return <span className="photo-credit">
    <a href={"https://commons.wikimedia.org/wiki/File:" + encodeURIComponent(photo.file)}
      title={photo.file + " · " + photo.author + " · Wikimedia Commons"} target="_blank" rel="noreferrer">
      <Camera size={14}/><span>{photo.author}</span>
    </a>
    <a href={photo.terms} target="_blank" rel="noreferrer">{photo.license}</a>
  </span>;
}

export function DestinationField({value, change, results}: {
  value: string; change: (place: string) => void; results: ReturnType<typeof useDestination>;
}) {
  const {place, photo, loading, failed, count, index, setComposing} = results;
  return <div className="destination-field">
    <div className="destination-input">
      <label>目的地 <small>選填</small>
        <input autoComplete="off" value={value} maxLength={80} aria-describedby="destination-help"
          placeholder="輸入城市或景點，例如慕尼黑"
          onCompositionStart={() => setComposing(true)} onCompositionEnd={() => setComposing(false)}
          onChange={e => change(e.target.value)}/>
      </label>
      <MapPin size={18} aria-hidden="true"/>
      {value && <button type="button" aria-label="清除目的地，恢復預設封面" onClick={() => change("")}><X size={18}/></button>}
    </div>
    <div id="destination-help" role="status">
      {!place ? <small>輸入一個地名，自動從 Wikimedia 尋找封面照片。</small> :
        photo ? <div className="cover-preview">
          <img key={photo.src} referrerPolicy="no-referrer" src={photo.src} alt={place + "的封面預覽"} onError={results.skip}/>
          <Credit photo={photo}/>
          {count > 1 && <button type="button" onClick={results.next}>
            <RefreshCw size={15}/>換一張 <span>{index + 1} / {count}</span>
          </button>}
        </div> :
        loading ? <small>正在尋找當地照片…</small> :
          <div className="cover-hint"><small>{failed ? "暫時無法載入照片。" : "找不到合適的照片，可改用其他地名。"}將先使用預設封面。</small>
            <button type="button" className="text-button" onClick={results.retry}>重試</button></div>}
    </div>
  </div>;
}
