export const COUNTDOWN_KEY = "uts:start-countdown";

// The background owns the timer, so closing the popup does not skip the delay.
// Session storage lets a reopened popup display the current step. It is cleared
// on worker initialization; an interrupted countdown never creates an exam.
export async function startCountdown(api, { wait = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  try {
    for (const remaining of [3, 2, 1]) {
      await api.storage.session.set({ [COUNTDOWN_KEY]: { remaining } });
      await api.action.setBadgeBackgroundColor({ color: "#17624d" }).catch(() => {});
      await api.action.setBadgeText({ text: String(remaining) }).catch(() => {});
      await wait(1000);
    }
  } finally {
    await api.storage.session.remove(COUNTDOWN_KEY);
    await api.action.setBadgeText({ text: "" }).catch(() => {});
  }
}
