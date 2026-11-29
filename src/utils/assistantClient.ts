import type { AiRequest, AiResult } from "../aiConfig";

declare global {
  interface Window {
    thonnyClipboard?: { write(code: string): Promise<void> };
  }
}

export async function askAssistant(request: AiRequest, signal: AbortSignal): Promise<AiResult> {
  let response: Response;
  try {
    response = await fetch("/api/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.any([signal, AbortSignal.timeout(130_000)]),
    });
  } catch {
    throw new Error("Kết nối AI gián đoạn hoặc hết thời gian. Thử gửi lại.");
  }
  const data = await response.json().catch(() => null);
  if (response.ok && data?.success && typeof data.text === "string") return data;
  throw new Error(typeof data?.text === "string" ? data.text : "Server AI không phản hồi đúng. Thử gửi lại.");
}

export async function copyCode(code: string) {
  if (window.thonnyClipboard) {
    await window.thonnyClipboard.write(code);
    return;
  }
  try {
    await navigator.clipboard.writeText(code);
    return;
  } catch {
    const focused = document.activeElement;
    const field = document.createElement("textarea");
    field.value = code;
    field.setAttribute("readonly", "");
    field.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none;";
    document.body.append(field);
    field.select();
    try {
      if (!document.execCommand("copy")) throw new Error("Clipboard unavailable");
    } finally {
      field.remove();
      if (focused instanceof HTMLElement) focused.focus({ preventScroll: true });
    }
  }
}
