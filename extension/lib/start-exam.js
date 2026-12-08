import { t } from "./i18n.js";
// Validate and prepare the monitor, then count down before creating a session.
export async function startExam(recorder, media, message, countdown = async () => {}) {
  await recorder.validateStart(message.identity, message.consent);
  const recordScreen = message.recordScreen === true;
  try {
    if (recordScreen && (await media("prepare")).phase !== "ready") throw new Error(t("media.selectFirst"));
    await countdown();
    // Sharing can be stopped using the browser's controls during the countdown.
    if (recordScreen && (await media("state")).phase !== "ready") throw new Error(t("media.selectFirst"));
  } catch (error) {
    await media("stop").catch(() => {});
    throw error;
  }
  let id;
  try { id = await recorder.start(message.identity, message.consent, { recordScreen }); }
  catch (error) { if (recordScreen) await media("stop").catch(() => {}); throw error; }
  if (recordScreen) {
    try { await media("start", { session: await recorder.session(id) }); }
    catch (error) {
      await media("stop").catch(() => {});
      await recorder.finish("screen_start_failed");
      throw new Error(t("media.startFailed", error.message));
    }
  }
  return id;
}
