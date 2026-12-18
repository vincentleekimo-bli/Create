// Only the destination field is used for lookup. A saved cover does not need a
// repeat search, and carries the attribution belonging to that exact file.
export type CoverPhoto = {
  file: string; src: string; author: string; license: string; terms: string;
};

const fileType = /\.(jpe?g|webp|png)$/i;
const thumbnail = /^https:\/\/(thumb|upload)\.wikimedia\.org\/wikipedia\/commons\/(?:thumb\/)?[a-f\d]\/[a-f\d]{2}\/[^/?#\\\s]+(?:\/[^/?#\\\s]+)?$/i;
const licensePage = /^https:\/\/creativecommons\.org\/(?:publicdomain\/(?:zero|mark)|licenses\/by(?:-sa)?)\/[1-4]\.[05](?:\/[a-z-]+)?(?:\/deed\.[a-z_-]+)?\/?$/i;
function clean(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit
    && !/[\u0000-\u001f<>]/.test(value);
}

// Used both for provider results and at the write boundary of the ledger.
export function readPhoto(value: unknown): CoverPhoto | undefined {
  if (!value || typeof value !== "object") return;
  const {file, src, author, license, terms} = value as Partial<CoverPhoto>;
  if (!clean(file, 260) || !fileType.test(file) || /[|/#\\]/.test(file)
    || !clean(src, 1800) || !thumbnail.test(src) || !fileType.test(src)
    || !clean(author, 420) || !clean(license, 32)
    || !/^(?:CC BY(?:-SA)? [1-4]\.[05](?: [a-z-]+)?|CC0|Public domain)$/i.test(license)
    || !clean(terms, 155) || !licensePage.test(terms)) return;
  return {file, src, author, license, terms};
}

// Exact aliases for ambiguous searches and common city/country combinations.
// Other destinations are resolved by Wikidata, including local spellings.
const knownPlaces = new Map<string, string>([
  ["巴伐利亞", "Q980"], ["巴伐利亞邦", "Q980"], ["德國", "Q183"],
  ["慕尼黑", "Q1726"], ["德國慕尼黑", "Q1726"], ["munich", "Q1726"], ["münchen", "Q1726"],
  ["台北", "Q1867"], ["台北市", "Q1867"], ["台灣台北", "Q1867"], ["taipei", "Q1867"],
  ["東京", "Q7473516"], ["日本東京", "Q7473516"], ["tokyo", "Q7473516"],
  ["京都", "Q34600"], ["日本京都", "Q34600"], ["日本大阪", "Q35765"], ["福岡", "Q26600"],
  ["胡志明", "Q1854"], ["胡志明市", "Q1854"], ["越南胡志明市", "Q1854"], ["西貢", "Q1854"],
  ["峇里島", "Q4648"], ["巴厘島", "Q4648"], ["巴黎", "Q90"], ["法國巴黎", "Q90"],
]);

type Hit = { id: string; label?: string; match?: {text?: string}; aliases?: string[] };
type Claim = {rank: string; mainsnak: {datavalue?: {value?: unknown}}};
type Claims = Record<string, Claim[]>;
type ImageInfo = {
  width: number; height: number; thumburl?: string; mime?: string;
  extmetadata?: Record<string, {value?: string}>;
};
type FilePage = {title: string; imageinfo?: ImageInfo[]};
type WikiResponse = {
  search?: Hit[];
  entities?: Record<string, {claims?: Claims}>;
  query?: {pages?: FilePage[]};
  error?: unknown;
};

function normalize(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/臺/g, "台").replace(/\s+/g, " ").trim();
}
function matches(hit: Hit, key: string) {
  return [hit.label, hit.match?.text, ...hit.aliases ?? []].some(name => {
    if (!name) return false;
    const n = normalize(name);
    return n === key || n.replace(/[市縣省州府都邦區]$/, "") === key;
  });
}
function plainText(html: string) {
  // Metadata contains links and formatting. Never insert it as HTML.
  return html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'").replace(/&amp;/gi, "&").replace(/\s+/g, " ").trim();
}
function fromCommons(page: FilePage) {
  const i = page.imageinfo?.[0], meta = i?.extmetadata;
  if (!i?.thumburl || i.width < 720 || i.width / i.height < 1.2 || !meta
    || !/^image\/(jpeg|webp|png)$/.test(i.mime ?? "") || meta.Restrictions?.value) return;
  const license = meta.LicenseShortName?.value;
  const author = plainText(meta.Attribution?.value || meta.Artist?.value || "");
  const terms = meta.LicenseUrl?.value?.replace(/^http:/, "https:") ||
    (license === "Public domain" ? "https://creativecommons.org/publicdomain/mark/1.0/" :
      license === "CC0" ? "https://creativecommons.org/publicdomain/zero/1.0/" : "");
  return readPhoto({file: page.title.replace(/^File:/, ""), src: i.thumburl.split("?")[0],
    author: author || (license === "Public domain" ? "作者未註明" : ""), license, terms});
}

function landscapes(claims: Claims) {
  function values(property: string) {
    return (claims[property] ?? []).filter(c => c.rank !== "deprecated").map(c => c.mainsnak.datavalue?.value);
  }
  // A geolocated place, not a film, person, team, or disambiguation page.
  if (!values("P625").some(v => v && typeof v === "object" && "latitude" in v && "longitude" in v
    && typeof v.latitude === "number" && typeof v.longitude === "number"
    && (!("globe" in v) || String(v.globe).endsWith("/Q2")))) return undefined;
  // Panorama, Wikivoyage banner, sunset, night view, then other representative photos.
  const files = ["P4291", "P948", "P5252", "P3451", "P18"].flatMap(prop =>
    values(prop).filter((name): name is string => typeof name === "string" && fileType.test(name)
      && !/map\b|satellite|locator|coat of arms|flag |montage|collage|placeholder|default banner|地圖|拼圖/i.test(name)
      && !/[|/#\\]/.test(name)).slice(0, 2));
  return [...new Set(files)].slice(0, 8);
}

async function request(host: "www.wikidata.org" | "commons.wikimedia.org", params: Record<string,string>, signal: AbortSignal) {
  const url = "https://" + host + "/w/api.php?" + new URLSearchParams({...params, format: "json", origin: "*"});
  const response = await fetch(url, {signal, credentials: "omit", referrerPolicy: "no-referrer"});
  if (!response.ok) throw new Error("無法取得相片");
  const data: WikiResponse = await response.json();
  if (data.error) throw new Error("無法取得相片");
  return data;
}

export async function searchPhotos(place: string, signal: AbortSignal): Promise<CoverPhoto[]> {
  const key = normalize(place);
  if (!key || key.length > 80) return [];
  const known = knownPlaces.get(key.replace(/[\s,·・]/g, ""));
  let ids: string[];
  if (known) ids = [known];
  else {
    const language = /[\u3040-\u30ff]/.test(key) ? "ja" : /[\u3400-\u9fff]/.test(key) ? "zh-tw" : "en";
    const results = await request("www.wikidata.org", {
      action: "wbsearchentities", search: place.trim(), language, uselang: "zh-tw", limit: "6"
    }, signal);
    ids = (results.search ?? []).filter(hit => /^Q\d+$/.test(hit.id) && matches(hit, key))
      .slice(0, 2).map(hit => hit.id);
  }
  // Try a second exact name only when the first result isn't a location.
  // Don't substitute a different city if the matching one lacks a photo.
  let files: string[] | undefined;
  for (const id of ids) {
    const data = await request("www.wikidata.org", {action: "wbgetentities", ids: id, props: "claims"}, signal);
    files = landscapes(data.entities?.[id]?.claims ?? {});
    if (files) break;
  }
  if (!files?.length) return [];
  const info = await request("commons.wikimedia.org", {
    action: "query", formatversion: "2", prop: "imageinfo",
    titles: files.map(name => "File:" + name).join("|"), iiurlwidth: "1280",
    iiprop: "url|size|extmetadata|mime", iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl|Attribution|Restrictions"
  }, signal);
  // Commons can return pages in arbitrary order. Retain our preference for panoramas.
  const photos = (info.query?.pages ?? []).map(fromCommons).filter((photo): photo is CoverPhoto => !!photo);
  const order = files.map(f => f.replace(/_/g, " "));
  return photos.sort((a,b) => order.indexOf(a.file) - order.indexOf(b.file));
}
