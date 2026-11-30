import { TRANSLATIONS } from "./translations.js";

export const DEFAULT_LANGUAGE = "en";
export const LANGUAGE_KEY = "uts:language";
export const LANGUAGES = ["en", "id"];
let language = DEFAULT_LANGUAGE;
export const getLanguage = () => language;
export function setLanguage(value) { language = LANGUAGES.includes(value) ? value : DEFAULT_LANGUAGE; return language; }
const escapeRegex = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Resolve previously saved app messages at display time without changing logs.
// Unknown text (for example browser errors or user data) is preserved verbatim.
const exact = new Map();
const patterns = [];
for (const [locale, catalog] of Object.entries(TRANSLATIONS)) for (const [key, value] of Object.entries(catalog)) {
  if (!/\{\d+\}/.test(value)) exact.set(value, key);
  else {
    const positions = [];
    const source = value.split(/(\{\d+\})/).map(part => /^\{\d+\}$/.test(part)
      ? (positions.push(Number(part.slice(1, -1))), "([\\s\\S]*?)") : escapeRegex(part)).join("");
    patterns.push({ key, locale, positions, expression: new RegExp(`^${source}$`) });
  }
}
function format(locale, key, values, depth = 0) {
  const template = TRANSLATIONS[locale]?.[key] ?? TRANSLATIONS.en[key];
  if (template === undefined) return TRANSLATIONS[locale]["common.translationMissing"].replace("{0}", key);
  return template.replace(/\{(\d+)\}/g, (_match, index) => String(values[Number(index)] ?? ""));
}
function resolve(text, locale, depth = 0) {
  if (!text || depth > 5) return text;
  const key = exact.get(text);
  if (key) return format(locale, key, [], depth);
  for (const pattern of patterns) {
    const match = pattern.expression.exec(text);
    if (!match) continue;
    const values = [];
    pattern.positions.forEach((position, index) => { values[position] = match[index + 1]; });
    const nested = { "drive.httpError": [0, 2], "background.attention": [0], "background.recoveryFailed": [0], "media.startFailed": [0], "media.logMetadataFailed": [0], "recorder.unsaved": [0] };
    for (const index of nested[pattern.key] || []) values[index] = resolve(values[index], locale, depth + 1);
    return format(locale, pattern.key, values, depth);
  }
  return text;
}
export const t = (key, ...values) => format(language, key, values);
export const translator = locale => (key, ...values) => format(LANGUAGES.includes(locale) ? locale : DEFAULT_LANGUAGE, key, values);
export const translateStored = text => resolve(String(text || ""), language);
export async function initializeI18n(api) {
  const saved = await api.storage.local.get(LANGUAGE_KEY);
  setLanguage(saved[LANGUAGE_KEY]);
  api.storage.onChanged?.addListener((changes, area) => {
    if (area === "local" && changes[LANGUAGE_KEY]) setLanguage(changes[LANGUAGE_KEY].newValue);
  });
}
export function translateDocument(root = document, ...values) {
  root.documentElement.lang = language;
  for (const element of root.querySelectorAll("[data-i18n]")) element.textContent = t(element.dataset.i18n, ...values);
  for (const attribute of ["aria-label", "placeholder"]) for (const element of root.querySelectorAll(`[data-i18n-${attribute}]`)) element.setAttribute(attribute, t(element.getAttribute(`data-i18n-${attribute}`), ...values));
}
