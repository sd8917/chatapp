/**
 * AI custom moments: Gemini writes a one-off animated scene (HTML + CSS, no JavaScript)
 * from a short description. Only users whose email is listed in AI_MOMENT_EMAILS may generate.
 *
 * Generated HTML is untrusted: it is cleaned here before it is returned or stored, and the
 * client plays it inside a sandboxed iframe (scripts disabled, no network, isolated origin).
 */
import { config } from '../config.js';
import { HttpError } from '../errors.js';
import { logger } from '../logger.js';

const log = logger.child({ module: 'ai-moments' });

export const PHOTO_PLACEHOLDER = '{{PHOTO}}';
export const MAX_SCENE_BYTES = 60_000;

/** True when AI moments are configured AND this user's email is on the allowlist. */
export function canUseAiMoments(user: { email?: string | null } | null | undefined): boolean {
  const email = user?.email?.trim().toLowerCase();
  return !!config.gemini.apiKey && !!email && config.gemini.allowedEmails.includes(email);
}

const SYSTEM_INSTRUCTION = `You are an award-winning motion designer who creates short, emotional, full-screen animated scenes for a couples' chat app.

Output ONE complete HTML document and nothing else (no markdown fences, no explanation).

Hard rules:
- Pure HTML + CSS + inline SVG only. NO <script>, NO event-handler attributes (onload, onclick…), NO <iframe>, <object>, <embed>, <form>, <link>, <meta http-equiv>, <base>.
- NO external resources at all: no http(s) URLs, no @import, no web fonts. Use system font stacks (e.g. "Segoe Script", cursive for handwriting; system-ui for UI).
- Fill the viewport exactly: html, body { margin:0; width:100%; height:100%; overflow:hidden }. It must look beautiful on a 360px-wide phone and on a 1440px desktop — size everything with vw/vh/vmin/clamp().
- Choreograph a 6–9 second story with @keyframes and animation-delay (entrances, a reveal, a climax), then rest on a gorgeous final frame (animation-fill-mode: both/forwards). Gentle looping ambient motion (twinkles, floating hearts, petals) after that is welcome.
- Use rich, layered visuals: gradients, glows, SVG shapes and paths, particles made of many small animated elements. Make it feel cinematic and heartfelt, not like a template.
- The climax must show the given message in large, beautiful, readable type, with the sender and recipient names in smaller text.
- Text must stay readable: strong contrast, text-shadow where needed, never overflow the screen on phones.
- Add @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: .01ms !important; animation-delay: 0s !important; animation-iteration-count: 1 !important } } so it jumps to the final frame.
- Keep the whole document under 35 KB.`;

function buildPrompt(opts: { idea: string; message: string; fromName: string; toName: string; withPhoto: boolean }) {
  const photoRule = opts.withPhoto
    ? `A photo of the couple is provided. Include EXACTLY ONE <img src="${PHOTO_PLACEHOLDER}" alt=""> (that literal src) and make it a centrepiece of the story (for example inside a heart, a locket, a balloon, a polaroid or a moon), with object-fit: cover.`
    : 'There is no photo; do not include any <img> element.';
  return [
    `Scene idea from the sender: ${JSON.stringify(opts.idea)}`,
    `Message to show at the climax (verbatim): ${JSON.stringify(opts.message)}`,
    `From: ${JSON.stringify(opts.fromName)} — To: ${JSON.stringify(opts.toName)}`,
    photoRule,
  ].join('\n');
}

/** Pulls the HTML document out of the model's reply (it sometimes wraps it in ``` fences). */
export function extractHtml(raw: string): string {
  let text = raw.trim();
  const fenced = text.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (fenced) text = fenced[1].trim();
  const start = text.search(/<!doctype html|<html[\s>]/i);
  if (start > 0) text = text.slice(start);
  const end = text.toLowerCase().lastIndexOf('</html>');
  if (end !== -1) text = text.slice(0, end + '</html>'.length);
  return text;
}

/**
 * Removes anything that could run code or reach the network. The client's sandbox already
 * blocks these; this is the second layer, and keeps stored scenes clean.
 */
export function sanitizeSceneHtml(html: string): string {
  let out = html;
  // whole elements that must never appear
  // …including everything between their opening and closing tags
  out = out.replace(/<(script|iframe|object|embed|form|frameset|applet|audio|video|noscript|template|portal)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  out = out.replace(/<\/?(script|iframe|object|embed|form|link|base|frame|frameset|applet|audio|video|source|track|portal)\b[^>]*>/gi, '');
  out = out.replace(/<meta\b[^>]*http-equiv[^>]*>/gi, '');
  // event handlers: onclick=, onload=, … (quoted or not)
  out = out.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  // dangerous URL schemes anywhere
  out = out.replace(/(javascript|vbscript)\s*:/gi, 'blocked:');
  out = out.replace(/data\s*:\s*text\/html/gi, 'blocked:');
  // no external loading: @import and remote url(…)
  out = out.replace(/@import[^;]*;?/gi, '');
  out = out.replace(/url\(\s*(['"]?)\s*(https?:)?\/\/[^)]*\)/gi, 'none');
  // src/href/xlink:href pointing anywhere except the photo placeholder or an in-page #anchor
  out = out.replace(/\s(src|href|xlink:href|srcset|action|formaction|poster|background)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi, (m, attr, _q, d, s, u) => {
    const value = (d ?? s ?? u ?? '').trim();
    const name = String(attr).toLowerCase();
    if (name === 'src' && value === PHOTO_PLACEHOLDER) return m;
    if ((name === 'href' || name === 'xlink:href') && value.startsWith('#')) return m;
    return '';
  });
  return out.trim();
}

interface GeminiPart {
  text?: string;
  thought?: boolean;
}
interface GeminiResponse {
  candidates?: Array<{ content?: { parts?: GeminiPart[] }; finishReason?: string }>;
  promptFeedback?: { blockReason?: string };
  error?: { message?: string; status?: string };
}

/** Asks Gemini for a scene and returns cleaned HTML. */
export async function generateMomentScene(opts: {
  idea: string;
  message: string;
  fromName: string;
  toName: string;
  withPhoto: boolean;
  userId: string;
}): Promise<string> {
  const { apiKey, model } = config.gemini;
  const started = Date.now();
  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
        contents: [{ role: 'user', parts: [{ text: buildPrompt(opts) }] }],
        generationConfig: { temperature: 1, maxOutputTokens: 32768 },
      }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (err) {
    log.error('ai.request_failed', { userId: opts.userId, err });
    throw new HttpError('Could not reach Gemini. Check the server’s internet connection and try again.', 502);
  }

  const data = (await res.json().catch(() => ({}))) as GeminiResponse;
  if (!res.ok) {
    log.warn('ai.gemini_error', { userId: opts.userId, status: res.status, gemini: data.error?.status, message: data.error?.message });
    if (res.status === 400 && /api key/i.test(data.error?.message ?? '')) throw new HttpError('Gemini rejected the API key. Check GEMINI_API_KEY in server/.env.', 502);
    if (res.status === 401 || res.status === 403) throw new HttpError('Gemini rejected the API key. Check GEMINI_API_KEY in server/.env.', 502);
    if (res.status === 404) throw new HttpError(`Gemini model "${model}" was not found. Set GEMINI_MODEL in server/.env.`, 502);
    if (res.status === 429) throw new HttpError('Gemini is busy or the free quota is used up. Try again in a minute.', 429);
    throw new HttpError('Gemini could not create the animation. Please try again.', 502);
  }

  if (data.promptFeedback?.blockReason) {
    throw new HttpError('Gemini declined that description. Try describing the scene differently.', 422);
  }
  const candidate = data.candidates?.[0];
  const text = (candidate?.content?.parts ?? [])
    .filter((p) => p.text && !p.thought)
    .map((p) => p.text)
    .join('');
  if (!text) {
    const reason = candidate?.finishReason;
    throw new HttpError(
      reason === 'SAFETY' ? 'Gemini declined that description. Try describing the scene differently.' : 'Gemini returned an empty animation. Please try again.',
      reason === 'SAFETY' ? 422 : 502
    );
  }

  const html = sanitizeSceneHtml(extractHtml(text));
  if (!/<(html|body|svg|div)\b/i.test(html)) throw new HttpError('Gemini returned something that isn’t an animation. Please try again.', 502);
  if (Buffer.byteLength(html) > MAX_SCENE_BYTES) throw new HttpError('That animation came out too large. Try a simpler description.', 502);

  log.info('ai.scene_generated', { userId: opts.userId, model, ms: Date.now() - started, bytes: Buffer.byteLength(html), withPhoto: opts.withPhoto });
  return html;
}
