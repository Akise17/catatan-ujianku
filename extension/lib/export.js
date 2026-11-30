import { t, translator } from "./i18n.js";
const COLUMNS = [
  "session_id", "nama", "nim", "kode_ujian", "started_at", "ended_at",
  "sequence", "event_id", "at", "type", "status", "url", "title", "tab_id", "window_id",
  "inactive_started_at", "inactive_ended_at", "inactive_duration_ms",
  "interruption_from", "interruption_to", "interruption_duration_ms", "certainty", "details", "browser_family",
  "ai_service", "request_id", "request_origin", "request_domain", "request_method", "request_outcome",
  "request_started_at", "request_finished_at", "request_duration_ms", "request_http_status", "request_error",
  "request_tab_id", "request_tab_context", "request_initiator_origin", "request_from_cache", "request_interruption_reason"
];

export function exportDocument(session) {
  // Stable exports/retry sizes: notes use the language saved at session start.
  const t = translator(session.language || "id");
  return {
    schema_version: 1,
    session_id: session.id,
    identity: session.identity,
    ...(session.language ? { language: session.language, end_reason: session.end_reason || null, record_screen_requested: !!session.record_screen_requested } : {}),
    browser: session.browser || { family: "chrome", name: "Chrome" },
    started_at: session.started_at,
    ended_at: session.ended_at,
    time_zone: session.time_zone,
    status: session.status,
    url_policy: session.url_policy,
    screen_recordings: session.screen_recordings || [],
    screen_note: t("export.screenNote"),
    network_policy: session.network_policy || { enabled: false },
    ai_request_summary: { total_requests: session.ai_request_count || 0, services: Object.values(session.ai_services || {}) },
    network_note: t("export.networkNote"),
    timing_note: t("export.timingNote", session.browser?.name || "Chrome"),
    events: session.events
  };
}

function csvCell(value) {
  let text = value == null ? "" : String(value);
  // Nama/judul berasal dari pengguna/website: cegah formula spreadsheet.
  if (/^[\s\uFEFF]*[=+\-@]/u.test(text) || /^[\t\r]/u.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export function toCsv(session) {
  const rows = session.events.map(event => ({
    session_id: session.id,
    browser_family: session.browser?.family || "chrome",
    ...session.identity,
    started_at: session.started_at,
    ended_at: session.ended_at,
    sequence: event.sequence,
    event_id: event.event_id,
    at: event.at,
    type: event.type,
    status: event.status,
    ...event.active_tab,
    inactive_started_at: event.inactive_started_at,
    inactive_ended_at: event.inactive_ended_at,
    inactive_duration_ms: event.inactive_duration_ms,
    interruption_from: event.interruption?.from,
    interruption_to: event.interruption?.to,
    interruption_duration_ms: event.interruption?.duration_ms,
    certainty: event.interruption?.certainty || event.certainty,
    details: JSON.stringify(event.details || {}),
    ai_service: event.network?.service_name,
    request_id: event.network?.request_id,
    request_origin: event.network?.destination_origin,
    request_domain: event.network?.destination_host,
    request_method: event.network?.method,
    request_outcome: event.network?.outcome,
    request_started_at: event.network?.started_at,
    request_finished_at: event.network?.finished_at,
    request_duration_ms: event.network?.duration_ms,
    request_http_status: event.network?.status_code,
    request_error: event.network?.error,
    request_tab_id: event.network?.tab_id,
    request_tab_context: event.network?.tab_context,
    request_initiator_origin: event.network?.initiator_origin,
    request_from_cache: event.network?.from_cache,
    request_interruption_reason: event.network?.interruption_reason
  }));
  return "\uFEFF" + [COLUMNS.map(csvCell).join(","), ...rows.map(row => COLUMNS.map(key => csvCell(row[key])).join(","))].join("\r\n") + "\r\n";
}

export function makeExport(session, format) {
  if (!["json", "csv"].includes(format)) throw new Error(t("export.invalidFormat"));
  const safe = value => String(value).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
  const stamp = session.started_at.replace(/[:.]/g, "-");
  return {
    filename: `UTS/${safe(session.identity.nim)}_${safe(session.identity.kode_ujian)}_${stamp}_${session.id}.${format}`,
    mime: format === "json" ? "application/json" : "text/csv",
    content: format === "json" ? JSON.stringify(exportDocument(session), null, 2) + "\n" : toCsv(session)
  };
}
