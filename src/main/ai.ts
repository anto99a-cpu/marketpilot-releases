import { json } from './http.ts'
import { UserError } from './repo.ts'
import type { Secrets } from './secrets.ts'

export type TextProvider = 'gemini' | 'anthropic' | 'openai'
const GEMINI = process.env.MP_GEMINI_URL ?? 'https://generativelanguage.googleapis.com/v1beta'
export const DEFAULT_BASE: Record<TextProvider, string> = { gemini: GEMINI, anthropic: 'https://api.anthropic.com/v1', openai: 'https://api.openai.com/v1' }
interface GeminiModel { name: string; displayName?: string; supportedGenerationMethods?: string[] }

/** Les modèles sont toujours lus depuis l'API : aucun identifiant n'est codé en dur. */
export async function listModels(s: Secrets, p: TextProvider, purpose: 'texte' | 'image', baseUrl?: string | null): Promise<{ id: string; label: string }[]> {
  if (p === 'gemini') {
    const r = await json<{ models?: GeminiModel[] }>('Google Gemini', `${GEMINI}/models?pageSize=1000`, { headers: { 'x-goog-api-key': s.require('gemini', 'Google Gemini') } })
    return (r.models ?? []).filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .filter((m) => /image|banana/i.test(`${m.name} ${m.displayName ?? ''}`) === (purpose === 'image'))
      .map((m) => ({ id: m.name.replace(/^models\//, ''), label: m.displayName ?? m.name }))
  }
  if (purpose === 'image') throw new UserError('Ce fournisseur n’est pas pris en charge pour les images.')
  const r = await json<{ data?: { id: string; display_name?: string }[] }>(p === 'anthropic' ? 'Anthropic' : 'API compatible OpenAI', `${base(p, baseUrl)}/models${p === 'anthropic' ? '?limit=100' : ''}`, { headers: headers(s, p) })
  return (r.data ?? []).map((m) => ({ id: m.id, label: m.display_name ?? m.id }))
}
const base = (p: TextProvider, b?: string | null) => (p === 'openai' && b ? b : DEFAULT_BASE[p]).replace(/\/+$/, '')
function headers(s: Secrets, p: TextProvider): Record<string, string> {
  if (p === 'anthropic') return { 'x-api-key': s.require('anthropic', 'Anthropic'), 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }
  const k = s.get('openai')
  return { 'content-type': 'application/json', ...(k ? { authorization: `Bearer ${k}` } : {}) }
}

export async function chat(s: Secrets, c: { provider: TextProvider; model: string; baseUrl?: string | null }, system: string, messages: { role: 'user' | 'assistant'; text: string }[]): Promise<string> {
  let out: string | undefined
  if (c.provider === 'gemini') {
    const r = await json<GeminiResponse>('Google Gemini', `${GEMINI}/models/${encodeURIComponent(c.model)}:generateContent`, { method: 'POST', timeout: 120000,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': s.require('gemini', 'Google Gemini') },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: messages.map((m) => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.text }] })) }) })
    out = r.candidates?.[0]?.content?.parts?.map((x) => x.text ?? '').join('')
  } else if (c.provider === 'anthropic') {
    const r = await json<{ content?: { type: string; text?: string }[]; stop_reason?: string }>('Anthropic', `${base('anthropic')}/messages`, { method: 'POST', timeout: 180000, headers: headers(s, 'anthropic'),
      body: JSON.stringify({ model: c.model, max_tokens: 8000, system, messages: messages.map((m) => ({ role: m.role, content: m.text })) }) })
    out = r.content?.filter((x) => x.type === 'text').map((x) => x.text).join('')
    if (r.stop_reason === 'max_tokens') out += '\n\n[Réponse tronquée]'
  } else {
    const r = await json<{ choices?: { message?: { content?: string } }[] }>('API compatible OpenAI', `${base('openai', c.baseUrl)}/chat/completions`, { method: 'POST', timeout: 180000, headers: headers(s, 'openai'),
      body: JSON.stringify({ model: c.model, messages: [{ role: 'system', content: system }, ...messages.map((m) => ({ role: m.role, content: m.text }))] }) })
    out = r.choices?.[0]?.message?.content
  }
  if (!out?.trim()) throw new UserError('L’IA n’a renvoyé aucun texte (réponse vide ou bloquée).')
  return out
}

interface GeminiResponse { candidates?: { content?: { parts?: { text?: string; inlineData?: { mimeType: string; data: string } }[] }; finishReason?: string }[]; promptFeedback?: { blockReason?: string } }
export async function generateImage(s: Secrets, model: string, prompt: string, refs: { mime: string; data: Buffer }[]): Promise<{ mime: string; data: Buffer }> {
  const r = await json<GeminiResponse>('Google Gemini', `${GEMINI}/models/${encodeURIComponent(model)}:generateContent`, { method: 'POST', timeout: 240000,
    headers: { 'content-type': 'application/json', 'x-goog-api-key': s.require('gemini', 'Google Gemini') },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [...refs.map((x) => ({ inlineData: { mimeType: x.mime, data: x.data.toString('base64') } })), { text: prompt }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } }) })
  const parts = r.candidates?.[0]?.content?.parts ?? []
  const img = parts.find((x) => x.inlineData)?.inlineData
  if (!img) throw new UserError(`Aucune image renvoyée. ${r.promptFeedback?.blockReason ?? r.candidates?.[0]?.finishReason ?? ''} ${parts.map((x) => x.text ?? '').join(' ').slice(0, 300)}`.trim())
  return { mime: img.mimeType, data: Buffer.from(img.data, 'base64') }
}
