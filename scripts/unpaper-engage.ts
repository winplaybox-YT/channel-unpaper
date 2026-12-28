import fs from "node:fs";
import { BLOCKED_PHRASES, blocked, tone } from "../channels/moderation";

export type Platform = "youtube" | "instagram" | "facebook";
export const PLATFORMS: Platform[] = ["youtube", "instagram", "facebook"];

export interface EngageComment {
  platform: Platform;
  id: string;
  text: string;
  author: string;
  /** Comment time, ms since epoch. */
  at: number;
  postId: string;
  /** Video / post title or caption (used to keep the reply on topic). */
  topic: string;
  /** True when our own channel / account / Page already replied under this comment. */
  repliedByUs: boolean;
}

export type SkipReason = "abuse" | "hate" | "spam" | "link" | "politics" | "negative" | "empty";
export interface Skipped { comment: EngageComment; reason: SkipReason; match?: string | undefined }

export const MIN_AGE_MIN = Number(process.env.UNPAPER_ENGAGE_MIN_AGE_MIN ?? 30);
export const WINDOW_DAYS = 7;
export const CAP_PER_RUN = 25;
export const OUR_CHANNEL_ID = "UCkrJQ_LWZNAeT3TRDp30SMw";
export const OUR_PAGE_ID = "61596651637282";

// ---------- filters ----------

export const isOldEnough = (c: Pick<EngageComment, "at">, now = Date.now(), minAgeMin = MIN_AGE_MIN) => Number.isFinite(c.at) && now - c.at >= minAgeMin * 60_000;
export const inWindow = (c: Pick<EngageComment, "at">, now = Date.now(), days = WINDOW_DAYS) => Number.isFinite(c.at) && now - c.at <= days * 86_400_000;

const HATE = /\b(nigg\w*|retard\w*|faggot|kafir|katua|katwa|mulla|jihadi|chamar|bhangi|terrorist (?:hai|ho|log)|go back to pakistan|pakistan chale jao|anti[- ]?national)\b/i;
const POLITICS = /\b(modi|bjp|congress|rahul gandhi|pappu|kejriwal|aap party|yogi|owaisi|rss|sanghi|andh ?bhakt|bhakt(?:s|on)?|librandu|chamcha|godi media|feku|election|chunav|vote (?:do|karo|for)|left ?wing|right ?wing|hindu[- ]muslim|khalistan|urban naxal|tukde tukde|presstitute)\b/i;
const LINK = /(https?:\/\/|www\.|\b[\w-]+\.(?:com|in|net|org|io|ly|me|xyz|link|site|shop|app)\b|t\.me\/|wa\.me|bit\.ly)/i;
const SPAM = /(sub4sub|sub ?4 ?sub|follow ?back|check (?:out )?my (?:channel|page|profile)|visit my|promot(?:e|ion)|dm (?:me|karo)|inbox|earn (?:money|\$|₹)|paise kamao|work from home|investment|crypto|bitcoin|forex|trading|betting|satta|casino|giveaway|whatsapp|telegram|link in bio|(.)\2{9,})/i;

/** The spam half of channels/moderation BLOCKED_PHRASES (everything from "free followers" on); the rest is abuse. */
const SPAM_PHRASES = new Set(BLOCKED_PHRASES.slice(Math.max(0, BLOCKED_PHRASES.indexOf("free followers"))));

/** Why a comment must not get a reply (logged for the owner instead), or null when it is fine to engage. */
export function screen(text: string): { reason: SkipReason; match?: string | undefined } | null {
  const t = text.trim();
  if (!t) return { reason: "empty" };
  if (HATE.test(t)) return { reason: "hate" };
  if (LINK.test(t)) return { reason: "link", match: LINK.exec(t)?.[0] };
  if (SPAM.test(t)) return { reason: "spam", match: SPAM.exec(t)?.[0] };
  const bad = blocked(t);
  if (bad) {
    // channels/moderation also lists spam phrases ("whatsapp", "loan"...): those are spam, not abuse.
    return { reason: SPAM_PHRASES.has(bad) ? "spam" : "abuse", match: bad };
  }
  if (POLITICS.test(t)) return { reason: "politics", match: POLITICS.exec(t)?.[0] };
  if (tone(t) === "negative") return { reason: "negative" };
  return null;
}

export interface Selection {
  toReply: EngageComment[];
  skipped: Skipped[];
  /** Younger than MIN_AGE_MIN: picked up by a later run. */
  waiting: number;
  alreadyReplied: number;
  /** Eligible but over the per-run cap: picked up by a later run. */
  overCap: number;
  tooOld: number;
}

/** Pure selection: window, age >= 30 min, not already replied by us, screened, capped (oldest first). */
export function selectComments(comments: EngageComment[], now = Date.now(), cap = CAP_PER_RUN): Selection {
  const out: Selection = { toReply: [], skipped: [], waiting: 0, alreadyReplied: 0, overCap: 0, tooOld: 0 };
  const seen = new Set<string>();
  const eligible: EngageComment[] = [];
  for (const c of comments) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    if (!inWindow(c, now)) { out.tooOld++; continue; }
    if (c.repliedByUs) { out.alreadyReplied++; continue; }
    if (!isOldEnough(c, now)) { out.waiting++; continue; }
    const s = screen(c.text);
    if (s) { out.skipped.push({ comment: c, reason: s.reason, match: s.match }); continue; }
    eligible.push(c);
  }
  eligible.sort((a, b) => a.at - b.at);
  const n = Math.max(0, cap);
  out.toReply = eligible.slice(0, n);
  out.overCap = eligible.length - out.toReply.length;
  return out;
}

export interface PlatformClient {
  platform: Platform;
  list(since: number): Promise<EngageComment[]>;
}

async function get<T>(url: string, token: string): Promise<T> {
  const res = await fetch(url, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`Comment API returned HTTP ${res.status}`);
  return await res.json() as T;
}

const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_API_VERSION ?? "v25.0"}`;
const graph = <T>(path: string, token: string) => get<T>(`${GRAPH}/${path}`, token);

interface YouTubeReply { snippet?: { authorChannelId?: { value?: string }; publishedAt?: string } }
interface YouTubeThread {
  snippet?: { videoId?: string; totalReplyCount?: number; topLevelComment?: { id?: string; snippet?: { videoId?: string; publishedAt?: string; textOriginal?: string; textDisplay?: string; authorDisplayName?: string; authorChannelId?: { value?: string } } } };
  replies?: { comments?: YouTubeReply[] };
}
type YouTubeToken = { access_token?: string; token?: string; refresh_token?: string; client_id?: string; client_secret?: string };

async function youtubeToken(tokenJson: string, clientJson?: string): Promise<string> {
  const t: YouTubeToken = JSON.parse(tokenJson);
  if (!t.refresh_token) {
    const access = t.access_token ?? t.token;
    if (!access) throw new Error("YouTube access credential missing");
    return access;
  }
  const conf: YouTubeToken & { installed?: YouTubeToken; web?: YouTubeToken } = clientJson ? JSON.parse(clientJson) : {};
  const c = t.client_id && t.client_secret ? t : conf.installed ?? conf.web ?? conf;
  if (!c.client_id || !c.client_secret) throw new Error("YouTube OAuth client missing");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", body: new URLSearchParams({ client_id: c.client_id, client_secret: c.client_secret, refresh_token: t.refresh_token, grant_type: "refresh_token" }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`YouTube authentication returned HTTP ${res.status}`);
  const data = await res.json() as { access_token?: string };
  if (!data.access_token) throw new Error("YouTube OAuth access credential missing");
  return data.access_token;
}

function youtubePlatform(tokenJson: string): PlatformClient {
  return {
    platform: "youtube",
    list: async (since) => {
      const token = await youtubeToken(tokenJson, process.env.YT_TOKEN_UNPAPER_SHORT_CLIENT || process.env.YT_CLIENT_SECRET_JSON);
      const list = <T>(route: string, query: Record<string, string>) =>
        get<{ items?: T[]; nextPageToken?: string }>(`https://www.googleapis.com/youtube/v3/${route}?${new URLSearchParams(query)}`, token);
      const me = (await list<{ id: string }>("channels", { part: "id", mine: "true" })).items?.[0]?.id;
      if (me !== OUR_CHANNEL_ID) throw new Error("YouTube credential does not match Unpaper");
      const out: EngageComment[] = [];
      let pageToken: string | undefined;
      for (let page = 0; page < 5; page++) {
        const result: { items?: YouTubeThread[]; nextPageToken?: string } = await list<YouTubeThread>("commentThreads", { part: "snippet,replies", allThreadsRelatedToChannelId: me, maxResults: "100", order: "time", textFormat: "plainText", ...(pageToken ? { pageToken } : {}) });
        const items = result.items ?? [];
        for (const t of items) {
          const top = t.snippet?.topLevelComment, s = top?.snippet;
          if (!top?.id || !s || s.authorChannelId?.value === me) continue;
          const at = Date.parse(s.publishedAt ?? "");
          if (at < since) continue;
          let replies = t.replies?.comments ?? [];
          if ((t.snippet?.totalReplyCount ?? 0) > replies.length) replies = (await list<YouTubeReply>("comments", { part: "snippet", parentId: top.id, maxResults: "100" })).items ?? replies;
          out.push({ platform: "youtube", id: top.id, text: s.textOriginal ?? s.textDisplay ?? "", author: s.authorDisplayName ?? "", at, postId: s.videoId ?? t.snippet?.videoId ?? "", topic: "", repliedByUs: replies.some((r) => r.snippet?.authorChannelId?.value === me) });
        }
        const last = items.at(-1)?.snippet?.topLevelComment?.snippet?.publishedAt;
        pageToken = result.nextPageToken;
        if (!pageToken || !last || Date.parse(last) < since) break;
      }
      return out;
    },
  };
}
interface IgComment { id: string; text?: string; username?: string; timestamp: string; replies?: { data?: { username?: string }[] } }
function instagramPlatform(igUserId: string, token: string): PlatformClient {
  return {
    platform: "instagram",
    list: async (since) => {
      const me = String((await graph<{ username?: string }>(`${igUserId}?fields=username`, token)).username ?? "").toLowerCase();
      const media = (await graph<{ data?: { id: string; caption?: string; timestamp?: string }[] }>(`${igUserId}/media?fields=id,caption,timestamp&limit=25`, token)).data ?? [];
      const out: EngageComment[] = [];
      for (const m of media) {
        const comments = (await graph<{ data?: IgComment[] }>(`${m.id}/comments?fields=id,text,username,timestamp,replies{username}&limit=50`, token)).data ?? [];
        for (const c of comments) {
          if ((c.username ?? "").toLowerCase() === me) continue;
          const at = Date.parse(c.timestamp);
          if (at < since) continue;
          out.push({ platform: "instagram", id: c.id, text: c.text ?? "", author: c.username ?? "", at, postId: m.id, topic: m.caption ?? "", repliedByUs: (c.replies?.data ?? []).some((r) => (r.username ?? "").toLowerCase() === me) });
        }
      }
      return out;
    },
  };
}

interface FbComment { id: string; message?: string; from?: { id?: string; name?: string }; created_time: string; comments?: { data?: { from?: { id?: string } }[] } }
function facebookPlatform(pageId: string, token: string): PlatformClient {
  return {
    platform: "facebook",
    list: async (since) => {
      const posts = (await graph<{ data?: { id: string; message?: string }[] }>(`${pageId}/posts?fields=id,message,created_time&limit=25`, token)).data ?? [];
      const out: EngageComment[] = [];
      for (const p of posts) {
        const comments = (await graph<{ data?: FbComment[] }>(`${p.id}/comments?fields=id,message,from{id,name},created_time,comments.limit(25){from{id}}&filter=toplevel&order=reverse_chronological&limit=50`, token)).data ?? [];
        for (const c of comments) {
          if (c.from?.id === pageId) continue;
          const at = Date.parse(c.created_time);
          if (at < since) continue;
          out.push({ platform: "facebook", id: c.id, text: c.message ?? "", author: c.from?.name ?? "", at, postId: p.id, topic: p.message ?? "", repliedByUs: (c.comments?.data ?? []).some((r) => r.from?.id === pageId) });
        }
      }
      return out;
    },
  };
}

export async function reportPlatform(client: PlatformClient, now = Date.now()) {
  const comments = await client.list(now - WINDOW_DAYS * 86_400_000);
  const selected = selectComments(comments, now);
  return { platform: client.platform, scanned: comments.length, selected: selected.toReply.length, waiting: selected.waiting,
    alreadyReplied: selected.alreadyReplied, overCap: selected.overCap, tooOld: selected.tooOld,
    skipped: Object.fromEntries([...new Set(selected.skipped.map(({ reason }) => reason))].map((reason) => [reason, selected.skipped.filter((s) => s.reason === reason).length])) };
}

async function main() {
  if ((process.env.PUBLISH_MODE || "dry") !== "dry") throw new Error("Only dry mode is supported");
  const yt = process.env.YT_TOKEN_UNPAPER_SHORT, ig = process.env.META_UNPAPER_SHORT_IG_USER_ID;
  const page = process.env.META_UNPAPER_SHORT_PAGE_ID, meta = process.env.META_UNPAPER_SHORT_PAGE_TOKEN;
  const clients = [yt ? youtubePlatform(yt) : null, ig && meta ? instagramPlatform(ig, meta) : null, page === OUR_PAGE_ID && meta ? facebookPlatform(page, meta) : null];
  const reports = await Promise.all(clients.map(async (client, i) => {
    if (!client) return { platform: PLATFORMS[i], status: "skipped: credentials unavailable or account mismatch" };
    try { return { status: "ok", ...await reportPlatform(client) }; }
    catch { process.exitCode = 1; return { platform: client.platform, status: "error: comment read failed" }; }
  }));
  const report = ["## Unpaper engagement (dry; no comments changed)", "", "~~~json", JSON.stringify(reports, null, 2), "~~~", ""].join("\n");
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
}
if (require.main === module) main().catch((e: Error) => { console.error(e.message); process.exitCode = 1; });
