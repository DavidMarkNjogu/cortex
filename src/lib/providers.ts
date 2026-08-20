/* =====================================================================
   AI TOOLKIT — Provider Registry (BOOK)
   Ported near-verbatim from code.gs v4 §1
   ===================================================================== */

import type { ProviderConfig } from './types';

export const BOOK: Record<string, ProviderConfig> = {
  gemini:      { label: 'Google Gemini',  shape: 'google', prefix: 'AIza', free: true,
                 base: 'https://generativelanguage.googleapis.com/v1beta', get: 'aistudio.google.com/apikey' },
  groq:        { label: 'Groq',           shape: 'openai', prefix: 'gsk_', free: true,
                 base: 'https://api.groq.com/openai/v1', get: 'console.groq.com/keys' },
  openrouter:  { label: 'OpenRouter',     shape: 'openai', prefix: 'sk-or-', free: true,
                 base: 'https://openrouter.ai/api/v1', get: 'openrouter.ai/keys' },
  cerebras:    { label: 'Cerebras',       shape: 'openai', prefix: 'csk-', free: true,
                 base: 'https://api.cerebras.ai/v1', get: 'cloud.cerebras.ai' },
  nvidia:      { label: 'NVIDIA NIM',     shape: 'openai', prefix: 'nvapi-', free: true,
                 base: 'https://integrate.api.nvidia.com/v1', get: 'build.nvidia.com' },
  together:    { label: 'Together AI',    shape: 'openai', prefix: 'tgp_', free: true,
                 base: 'https://api.together.xyz/v1', get: 'api.together.ai' },
  huggingface: { label: 'Hugging Face',   shape: 'openai', prefix: 'hf_', free: true,
                 base: 'https://router.huggingface.co/v1', get: 'huggingface.co/settings/tokens' },
  mistral:     { label: 'Mistral',        shape: 'openai', prefix: '', free: true,
                 base: 'https://api.mistral.ai/v1', get: 'console.mistral.ai' },
  deepseek:    { label: 'DeepSeek',       shape: 'openai', prefix: 'sk-', free: false,
                 base: 'https://api.deepseek.com/v1', get: 'platform.deepseek.com' },
  openai:      { label: 'OpenAI',         shape: 'openai', prefix: 'sk-proj-', free: false,
                 base: 'https://api.openai.com/v1', get: 'platform.openai.com' },
  fireworks:   { label: 'Fireworks AI',   shape: 'openai', prefix: 'fw_', free: true,
                 base: 'https://api.fireworks.ai/inference/v1', get: 'fireworks.ai/account/api-keys' },
  chutes:      { label: 'Chutes AI',      shape: 'openai', prefix: 'cpk_', free: true,
                 base: 'https://llm.chutes.ai/v1', get: 'chutes.ai' },
  sambanova:   { label: 'SambaNova',      shape: 'openai', prefix: '', free: true,
                 base: 'https://api.sambanova.ai/v1', get: 'cloud.sambanova.ai' },
  nebius:      { label: 'Nebius AI Studio', shape: 'openai', prefix: '', free: true,
                 base: 'https://api.studio.nebius.com/v1', get: 'studio.nebius.com' },
  deepinfra:   { label: 'DeepInfra',      shape: 'openai', prefix: '', free: true,
                 base: 'https://api.deepinfra.com/v1/openai', get: 'deepinfra.com/dash/api_keys' },
  hyperbolic:  { label: 'Hyperbolic',     shape: 'openai', prefix: '', free: true,
                 base: 'https://api.hyperbolic.xyz/v1', get: 'app.hyperbolic.xyz' },
  scaleway:    { label: 'Scaleway',       shape: 'openai', prefix: '', free: true,
                 base: 'https://api.scaleway.ai/v1', get: 'console.scaleway.com' },
  cohere:      { label: 'Cohere',         shape: 'openai', prefix: '', free: true,
                 base: 'https://api.cohere.ai/compatibility/v1', get: 'dashboard.cohere.com/api-keys' },
  ai21:        { label: 'AI21 Labs',      shape: 'openai', prefix: '', free: true,
                 base: 'https://api.ai21.com/studio/v1', get: 'studio.ai21.com' },
  cloudflare:  { label: 'Cloudflare Workers AI', shape: 'openai', prefix: '', free: true,
                 base: 'https://api.cloudflare.com/client/v4/accounts/{account}/ai/v1',
                 needsAccount: true, get: 'dash.cloudflare.com/profile/api-tokens' },
  github:      { label: 'GitHub Models',  shape: 'openai', prefix: 'github_pat_', free: true,
                 base: 'https://models.github.ai/inference', get: 'github.com/settings/tokens' },
  nscale:      { label: 'Nscale',         shape: 'openai', prefix: '', free: true,
                 base: 'https://inference.api.nscale.com/v1', get: 'console.nscale.com' },
  siliconflow: { label: 'SiliconFlow',    shape: 'openai', prefix: '', free: true,
                 base: 'https://api.siliconflow.com/v1', get: 'siliconflow.com' },
  llm7:        { label: 'LLM7 (no key needed)', shape: 'openai', prefix: '', free: true,
                 base: 'https://api.llm7.io/v1', get: 'llm7.io' },
};

export function splitAccountKey(raw: string, force?: boolean) {
  const s = (raw || '').trim();
  const i = s.indexOf(':');
  if (i < 1) return { account: '', key: s };
  if (!force && i < 8) return { account: '', key: s };
  return { account: s.slice(0, i).trim(), key: s.slice(i + 1).trim() };
}

export function detectProvider(key: string): string {
  const k = (key || '').trim();
  let best = '', len = -1;
  for (const id in BOOK) {
    const p = BOOK[id].prefix;
    if (p && k.startsWith(p) && p.length > len) { best = id; len = p.length; }
  }
  return best;
}

export function baseFor(b: ProviderConfig, account?: string): string {
  return b.needsAccount ? b.base.split('{account}').join(account || '') : b.base;
}

export function chatUrl(b: ProviderConfig, model: string, key: string, account?: string): string {
  return b.shape === 'google'
    ? `${b.base}/models/${model}:generateContent?key=${key}`
    : `${baseFor(b, account)}/chat/completions`;
}

export function modelsUrl(b: ProviderConfig, key: string, account?: string): string {
  return b.shape === 'google'
    ? `${b.base}/models?key=${key}`
    : `${baseFor(b, account)}/models`;
}

export function providerChoices() {
  return Object.entries(BOOK).map(([id, b]) => ({
    id, label: b.label, free: b.free, get: b.get,
    prefix: b.prefix || '', needsAccount: b.needsAccount === true,
  }));
}
