import { t } from "./i18n.js";
// Prepare/validate the full monitor before creating an exam session.
export async function startExam(recorder, media, message) {
  await recorder.validateStart(message.identity, message.consent);
  const recordScreen = message.recordScreen === true;
  try {
    if (recordScreen && (await media("prepare")).phase !== "ready") throw new Error(t("media.selectFirst"));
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
