// Katalog host layanan; cocokkan batas domain, bukan substring URL.
// Keberadaan request ke host ini tidak membuktikan pengiriman prompt.
export const AI_CATALOG_VERSION = "2026-11-26";
export const AI_NOTICE_VERSION = "ai-metadata-v1";
export const AI_SERVICES = Object.freeze([
  { id: "openai", name: "ChatGPT / OpenAI", domains: ["chatgpt.com", "chat.openai.com", "api.openai.com", "platform.openai.com"], source: "https://help.openai.com/en/articles/9247338-network-recommendations-for-chatgpt-errors-on-web-and-apps" },
  { id: "anthropic", name: "Claude / Anthropic", domains: ["claude.ai", "api.anthropic.com", "platform.claude.com", "console.anthropic.com"], source: "https://platform.claude.com/docs/en/api/overview" },
  { id: "google_gemini", name: "Gemini / Google AI", domains: ["gemini.google.com", "aistudio.google.com", "generativelanguage.googleapis.com", "aiplatform.googleapis.com"], source: "https://ai.google.dev/api" },
  { id: "microsoft_copilot", name: "Microsoft Copilot", domains: ["copilot.microsoft.com"], source: "https://copilot.microsoft.com/" },
  { id: "github_copilot", name: "GitHub Copilot", domains: ["githubcopilot.com"], source: "https://docs.github.com/en/copilot/reference/copilot-allowlist-reference" },
  { id: "perplexity", name: "Perplexity", domains: ["perplexity.ai"], source: "https://docs.perplexity.ai/" },
  { id: "deepseek", name: "DeepSeek", domains: ["chat.deepseek.com", "api.deepseek.com"], source: "https://api-docs.deepseek.com/" },
  { id: "xai", name: "Grok / xAI", domains: ["grok.com", "api.x.ai"], source: "https://docs.x.ai/" },
  { id: "mistral", name: "Mistral / Le Chat", domains: ["chat.mistral.ai", "lechat.mistral.ai", "api.mistral.ai"], source: "https://docs.mistral.ai/" },
  { id: "openrouter", name: "OpenRouter", domains: ["openrouter.ai"], source: "https://openrouter.ai/docs/quickstart" },
  { id: "poe", name: "Poe", domains: ["poe.com"], source: "https://creator.poe.com/docs/" },
  { id: "qwen", name: "Qwen", domains: ["qwen.ai", "dashscope.aliyuncs.com", "dashscope-intl.aliyuncs.com", "dashscope-us.aliyuncs.com"], source: "https://qwen.ai/" },
  { id: "meta_ai", name: "Meta AI", domains: ["meta.ai"], source: "https://www.meta.ai/" }
]);

export const AI_REQUEST_TYPES = ["xmlhttprequest"]; // XHR dan Fetch, bukan WebSocket.
export const NETWORK_ORIGINS = ["http://*/*", "https://*/*"];

export function httpOrigin(raw) {
  try {
    const url = new URL(raw);
    return ["http:", "https:"].includes(url.protocol) ? url.origin : null;
  } catch { return null; }
}

export function classifyAiUrl(raw, services = AI_SERVICES) {
  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    const service = services.find(item => item.domains.some(domain => host === domain || host.endsWith(`.${domain}`)));
    return service ? { service_id: service.id, service_name: service.name, destination_host: host, destination_origin: url.origin } : null;
  } catch { return null; }
}

export function aiRequestFilter() {
  return { urls: [...new Set(AI_SERVICES.flatMap(service => service.domains.map(domain => `*://*.${domain}/*`)))], types: AI_REQUEST_TYPES };
}

// Allowlist properti; objek details mentah tidak pernah masuk storage/antrean.
export function aiRequestMetadata(details) {
  if (details?.incognito || !AI_REQUEST_TYPES.includes(details?.type)) return null;
  const destination = classifyAiUrl(details.url);
  const id = typeof details.requestId === "string" ? details.requestId : "";
  if (!destination || !id || id.length > 200 || !Number.isFinite(details.timeStamp)) return null;
  const stamp = new Date(details.timeStamp);
  if (!Number.isFinite(stamp.getTime())) return null;
  const initiator = details.initiator || details.originUrl || details.documentUrl;
  if (/^(chrome|moz)-extension:/iu.test(initiator || "")) return null;
  return {
    ...destination,
    browser_request_id: id,
    occurred_at: stamp.toISOString(),
    method: /^[A-Z]{1,20}$/u.test(details.method) ? details.method : "OTHER",
    resource_type: details.type,
    tab_id: Number.isInteger(details.tabId) && details.tabId >= 0 ? details.tabId : null,
    initiator_origin: httpOrigin(initiator),
    status_code: Number.isInteger(details.statusCode) && details.statusCode >= 100 && details.statusCode <= 599 ? details.statusCode : null,
    from_cache: typeof details.fromCache === "boolean" ? details.fromCache : null,
    error: typeof details.error === "string" ? (/^[A-Za-z0-9_:.-]{1,100}$/u.test(details.error) ? details.error : "NETWORK_ERROR") : null,
    redirect_origin: httpOrigin(details.redirectUrl),
    catalog_version: AI_CATALOG_VERSION
  };
}
