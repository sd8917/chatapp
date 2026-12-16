/**
 * GIF and sticker search through KLIPY (https://docs.klipy.com). The key stays on the server; the
 * browser calls /api/gifs/* and gets back a small, stable shape. Results are cached in memory,
 * because a testing key allows only 100 requests an hour.
 */
import crypto from 'crypto';
import { config } from '../config.js';
import { logger } from '../logger.js';
import { HttpError } from '../errors.js';

const log = logger.child({ module: 'gifs' });

export type GifKind = 'gifs' | 'stickers';

export interface GifItem {
  id: string;
  title: string;
  /** Animated file to send (medium size, ~300 px). */
  url: string;
  /** Small animated version for the picker grid and quotes. */
  previewUrl: string;
  width: number;
  height: number;
}

export interface GifPage {
  items: GifItem[];
  hasNext: boolean;
}

type KlipyFile = { url?: string; width?: number; height?: number };
type KlipyItem = {
  id?: number | string;
  slug?: string;
  title?: string;
  type?: string;
  file?: Partial<Record<'hd' | 'md' | 'sm' | 'xs', Partial<Record<'gif' | 'webp' | 'mp4' | 'jpg' | 'png', KlipyFile>>>>;
};

/** KLIPY serves media from static.klipy.com, static1.klipy.com, … over HTTPS. */
export function isKlipyMediaUrl(raw: string): boolean {
  if (raw.length > 1000) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && /^static\d*\.klipy\.com$/.test(u.hostname);
  } catch {
    return false;
  }
}

export const gifsEnabled = (): boolean => Boolean(config.klipy.apiKey);

function pick(item: KlipyItem, size: 'md' | 'sm' | 'xs' | 'hd', kind: GifKind): KlipyFile | undefined {
  const f = item.file?.[size];
  // stickers have transparency: webp keeps it and is much smaller than gif
  return kind === 'stickers' ? (f?.webp ?? f?.gif) : (f?.gif ?? f?.webp);
}

/** Turns one KLIPY result into our shape, or null if it's an ad or missing files. */
export function toGifItem(item: KlipyItem, kind: GifKind = 'gifs'): GifItem | null {
  if (item.type === 'ad') return null;
  const main = pick(item, 'md', kind) ?? pick(item, 'hd', kind);
  const preview = pick(item, 'sm', kind) ?? pick(item, 'xs', kind) ?? main;
  if (!main?.url || !preview?.url || !isKlipyMediaUrl(main.url) || !isKlipyMediaUrl(preview.url)) return null;
  return {
    id: String(item.slug ?? item.id ?? ''),
    title: String(item.title ?? '').slice(0, 200),
    url: main.url,
    previewUrl: preview.url,
    width: Number(main.width) || 200,
    height: Number(main.height) || 200,
  };
}

const cache = new Map<string, { at: number; page: GifPage }>();
const MAX_CACHE = 500;

/** KLIPY asks for a stable, anonymous id per user (used for their recommendations). */
const customerId = (userId: string) =>
  crypto.createHmac('sha256', config.jwtSecret).update(`klipy:${userId}`).digest('hex').slice(0, 32);

export async function searchGifs(opts: {
  kind: GifKind;
  query: string;
  page: number;
  userId: string;
  locale?: string;
}): Promise<GifPage> {
  if (!gifsEnabled()) throw new HttpError('GIF search is not set up on this server', 503);
  const query = opts.query.trim().slice(0, 100);
  const page = Math.min(Math.max(1, Math.floor(opts.page) || 1), 50);
  const locale = /^[a-z]{2}(-[A-Z]{2})?$/.test(opts.locale ?? '') ? opts.locale! : '';
  const cacheKey = `${opts.kind}|${query.toLowerCase()}|${page}|${locale}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < config.klipy.cacheMs) return hit.page;

  const endpoint = query ? 'search' : 'trending';
  const params = new URLSearchParams({
    page: String(page),
    per_page: '24',
    customer_id: customerId(opts.userId),
    content_filter: 'medium',
  });
  if (query) params.set('q', query);
  if (locale) params.set('locale', locale);
  const url = `https://api.klipy.com/api/v1/${encodeURIComponent(config.klipy.apiKey)}/${opts.kind}/${endpoint}?${params}`;

  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  } catch (err) {
    log.warn('klipy.unreachable', { err });
    throw new HttpError("Couldn't reach GIF search. Try again.", 502);
  }
  if (res.status === 429) throw new HttpError('GIF search is busy. Try again in a few minutes.', 429);
  if (!res.ok) {
    log.warn('klipy.error', { status: res.status });
    throw new HttpError("GIF search isn't working right now.", 502);
  }
  const body = (await res.json()) as { data?: { data?: KlipyItem[]; has_next?: boolean } };
  const items = (body.data?.data ?? []).map((i) => toGifItem(i, opts.kind)).filter((i): i is GifItem => i != null);
  const result: GifPage = { items, hasNext: Boolean(body.data?.has_next) };

  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
  cache.set(cacheKey, { at: Date.now(), page: result });
  return result;
}
