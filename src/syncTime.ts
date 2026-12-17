import { UserSettings } from "./models/settings";

const TIME_SYNC_TIMEOUT_MS = 5000;

export async function syncTimeWithGoogle(): Promise<string> {
  await UserSettings.updateItems();

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TIME_SYNC_TIMEOUT_MS);

  try {
    const response = await fetch("https://www.google.com/generate_204", {
      method: "HEAD",
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
    });

    const date = response.headers.get("date");
    if (!date) {
      return "updateFailure";
    }

    const serverTime = new Date(date).getTime();
    const clientTime = Date.now();
    const offset = Math.round((serverTime - clientTime) / 1000);

    if (Math.abs(offset) <= 300) {
      // within 5 minutes
      UserSettings.items.offset = offset;
      await UserSettings.commitItems();
      return "updateSuccess";
    }

    return "clock_too_far_off";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return "updateFailure";
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}
