// Penyimpanan, rekaman, dan OAuth opsional ada di sini.
// Build membaca .env dan menerapkan OAuth pada config.js hasil build; source ini tetap menjadi default.
// Client ID adalah identifier publik. Jangan masukkan client secret/private key.
export const CONFIG = Object.freeze({
  aiRequestLogging: true,
  maxPendingAiRequests: 100,
  heartbeatMinutes: 0.5,
  // Alarm bisa terlambat saat perangkat tidur. Jeda ini TIDAK dianggap
  // sebagai durasi pasti meninggalkan Chrome.
  interruptionAfterMs: 90_000,
  storageBudgetBytes: 8 * 1024 * 1024,
  // Cadangan untuk kejadian storage_paused, akhir sesi, dan status unduhan.
  storageReserveBytes: 128 * 1024,
  storageWarningRatio: 0.75,
  stripQueryAndFragment: true,
  drive: {
    chrome: { clientId: "", redirectUri: "" },
    firefox: { clientId: "", redirectUri: "" }
  },
  videoBudgetBytes: 512 * 1024 * 1024,
  videoReserveBytes: 32 * 1024 * 1024,
  videoBitsPerSecond: 750_000,
  videoChunkMs: 5000,
  maxTitleLength: 1000,
  maxUrlLength: 8192
});
