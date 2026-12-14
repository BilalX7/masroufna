import { RequestError as ExpenseError } from "./request-error.ts";

const maxAudioBytes = 1024 * 1024;
const audioExtensions = new Map([
  ["audio/webm", "webm"], ["audio/mp4", "m4a"], ["audio/ogg", "ogg"], ["audio/wav", "wav"],
]);

async function readClip(request: Request): Promise<ArrayBuffer> {
  const reader = request.body?.getReader();
  if (!reader) throw new ExpenseError("request");

  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxAudioBytes) {
        await reader.cancel();
        throw new ExpenseError("request", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (bytes === 0) throw new ExpenseError("request");

  const clip = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    clip.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return clip.buffer;
}

export async function transcribeExpense(request: Request, apiKey: string | undefined): Promise<{ transcript: string }> {
  const key = apiKey?.trim();
  if (!key) throw new ExpenseError("unavailable", 503);

  const type = request.headers.get("Content-Type")?.split(";", 1)[0].trim().toLowerCase() ?? "";
  const extension = audioExtensions.get(type);
  if (!extension) throw new ExpenseError("request", 415);
  const clip = await readClip(request);

  const form = new FormData();
  form.set("model", "gpt-transcribe");
  form.set("file", new Blob([clip], { type }), `expense.${extension}`);
  form.set("prompt", "A short household expense entry in Lebanese Arabic, English, or both. Preserve the spoken amounts and currencies in the original languages.");
  form.append("languages[]", "ar");
  form.append("languages[]", "en");
  for (const keyword of ["ليرة لبنانية", "دولار", "بنزين", "كهرباء لبنان", "EDL"]) form.append("keywords[]", keyword);

  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new ExpenseError("unavailable", 502);
  }
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("text" in result) || typeof result.text !== "string") {
    throw new ExpenseError("unavailable", 502);
  }
  return { transcript: result.text.trim() };
}
