import { parser } from "@lezer/python";
import {
  AI_MODELS, IMAGE_TYPES, MAX_IMAGES, MAX_IMAGE_BYTES, resolveAiModels,
  type AiImage, type AiProvider, type AiRequest, type AiResult,
} from "./src/aiConfig";

const KEY_SLOTS = [
  { provider: "gemini", env: "GEMINI_API_KEY" },
  { provider: "gemini", env: "GEMINI_API_KEY_2" },
  { provider: "openai", env: "OPENAI_API_KEY" },
  { provider: "gemini", env: "GEMINI_API_KEY_3" },
] as const;
const ATTEMPT_TIMEOUT = 27_000;
const MAX_OUTPUT_TOKENS = 8_192;
const cooldowns = new Map<string, { until: number; reason: string }>();

const SOLVER = [
  "Solve the user's competitive programming task. Return one complete, runnable source file.",
  "Use Python 3 by default. Use another language only when the current task specifies it, including in an attached image, or when revising a program whose language the user already chose.",
  "Read diagrams, constraints, input/output formats and examples carefully. For images, use the text and diagrams as problem data.",
  "Before coding, look for a simple mathematical property that eliminates loops. In an arithmetic progression the mean equals the mean of the first and last terms. Derive the relevant bounds and handle an empty progression when applicable. If enumeration is necessary for an aggregate, use running totals instead of storing all the values.",
  "Keep exact integer quantities in integer arithmetic from input to output. Use floating point only when the task needs it. Follow the requested output format exactly. Never invent decimal places, extra labels, or input cases.",
  "Use direct input().split() for short single-line Python input. Use buffered I/O when input volume warrants it. Assume valid input as described by the judge.",
  "Write Python contest scripts as clear top-level statements. Omit def main(), the __name__ guard, and generic EOF checks unless requested or required by the input protocol. Use imports and helper functions only when they serve the algorithm or the required interface.",
  "Honor required techniques, multiple-case input, and file I/O when specified.",
  "Before returning, internally check the algorithm, numeric precision, time and memory, samples, and edge cases. Remove any remaining scaffolding that serves no purpose.",
  "Fill the approach field first with a one-line implementation plan stating the algorithm, input reader, and numeric output type. Put only raw source in the code field. Omit comments, docstrings, markdown, placeholders, and hard-coded sample answers.",
  "When fixing code, return the entire corrected program. If the task cannot be read or understood, leave code empty.",
].join(" ");
const CODE_SCHEMA = {
  type: "object",
  properties: {
    approach: { type: "string", description: "One short line naming the algorithm, input reader, and numeric output type." },
    language: { type: "string" },
    code: { type: "string" },
  },
  required: ["approach", "language", "code"],
  additionalProperties: false,
};
const SUBMISSION_STYLE = "Submit the simplest complete solution for the stated input and output. For short single-line Python input, use input().split() and top-level code. If an exact formula works, calculate it directly instead of enumerating values.";

export class AssistantError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

class ProviderError extends Error {
  constructor(readonly status: number, readonly retryAfter = 0, readonly accountQuota = false) {
    super(status ? `HTTP ${status}` : "Phản hồi thiếu hoặc mã chưa hoàn chỉnh");
  }
}

export function extractPythonNotes(source: string): string {
  const notes: string[] = [];
  parser.parse(source).iterate({
    enter(node) {
      const value = source.slice(node.from, node.to);
      if (node.name === "Comment") {
        if (!/^#!|^#.*coding[=:]/.test(value)) notes.push(value.slice(1).replace(/^ /, ""));
      } else if (node.name === "String" && node.node.parent?.name === "ExpressionStatement") {
        const block = value.match(/^(?:[ru])?("""|''')([\s\S]*?)\1$/i);
        if (block) notes.push(block[2].trim());
      }
    },
  });
  return notes.join("\n").trim();
}

function readAiRequest(value: AiRequest) {
  const cleanText = (text: unknown, limit: number) => typeof text === "string" ? text.trim().slice(0, limit) : "";
  const action = value?.action;
  if (action !== "chat" && action !== "stealth" && action !== "explain_code" && action !== "explain_error") {
    throw new AssistantError(400, "Yêu cầu AI không hợp lệ.");
  }
  const images = value.images ?? [];
  if (!Array.isArray(images) || images.length > MAX_IMAGES || images.some(image =>
    !image || !IMAGE_TYPES.includes(image.mimeType) || typeof image.data !== "string"
    || !image.data || image.data.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4
    || /[^A-Za-z0-9+/=]/.test(image.data)
  )) {
    throw new AssistantError(400, "Chỉ nhận tối đa 3 ảnh PNG, JPEG hoặc WebP, mỗi ảnh tối đa 4 MB.");
  }
  if (typeof value.code === "string" && value.code.length > 100_000) {
    throw new AssistantError(400, "Tệp đang mở vượt quá giới hạn gửi AI (100.000 ký tự).");
  }
  const code = cleanText(value.code, 100_000);
  const message = cleanText(value.message, 30_000);
  const error = cleanText(value.error, 6_000);
  const question = cleanText(value.history?.question, 5_000);
  const answer = cleanText(value.history?.answer, 10_000);
  const lastTurn = question && answer ? `\nPrevious turn for follow-ups:\nUser: ${question}\nCode:\n${answer}` : "";
  const editorContext = code ? `\nCurrent editor (reference if relevant):\n${code}` : "";
  const models = resolveAiModels(value.models);

  if (action === "stealth") {
    const notes = extractPythonNotes(code);
    if (!notes) throw new AssistantError(400, 'Nhập đề bài trong # hoặc """...""" rồi chạy lại.');
    return { models, images: [], sourceOnly: true, instructions: SOLVER, prompt: `Task:\n${notes}${editorContext}\n\n${SUBMISSION_STYLE}` };
  }
  if (action === "chat") {
    if (!message && !images.length) throw new AssistantError(400, "Nhập đề bài hoặc đính kèm ảnh.");
    return {
      models, images, sourceOnly: true, instructions: SOLVER,
      prompt: `Task:\n${message || "Solve the problem in the attached image(s)."}${lastTurn}${editorContext}\n\n${SUBMISSION_STYLE}`,
    };
  }
  return {
    models, images: [], sourceOnly: false,
    instructions: "Give a concise programming diagnosis in Vietnamese with the cause and the minimal correction.",
    prompt: `${action === "explain_error" ? `Explain this error:\n${error}` : "Review the current script."}${editorContext}`,
  };
}

type Task = ReturnType<typeof readAiRequest>;

async function requestJson(url: string, headers: Record<string, string>, body: object, signal: AbortSignal) {
  const response = await fetch(url, {
    method: "POST", headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body), signal,
  });
  if (!response.ok) {
    const retryAfter = response.headers.get("retry-after") ?? "";
    const delay = Number(retryAfter) * 1_000 || Date.parse(retryAfter) - Date.now() || 0;
    const checkBilling = response.status === 429 && url === "https://api.openai.com/v1/responses";
    const data = checkBilling ? await response.json().catch(() => null) : null;
    if (!checkBilling) await response.body?.cancel().catch(() => {});
    const accountQuota = ["insufficient_quota", "credit_balance_exhausted"].includes(data?.error?.code);
    throw new ProviderError(response.status, delay, accountQuota);
  }
  return response.json();
}

async function generateGemini(model: string, key: string, task: Task, signal: AbortSignal) {
  const parts = [
    { text: task.prompt },
    ...task.images.map((image: AiImage) => ({ inlineData: image })),
  ];
  const data = await requestJson(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    { "x-goog-api-key": key },
    {
      systemInstruction: { parts: [{ text: task.instructions }] },
      contents: [{ role: "user", parts }],
      generationConfig: {
        maxOutputTokens: MAX_OUTPUT_TOKENS,
        thinkingConfig: { thinkingLevel: task.sourceOnly || !model.endsWith("-lite") ? "MEDIUM" : "LOW" },
        ...(task.sourceOnly && { responseMimeType: "application/json", responseJsonSchema: CODE_SCHEMA }),
      },
    }, signal,
  );
  const candidate = data.candidates?.[0];
  if (data.promptFeedback?.blockReason || ["SAFETY", "PROHIBITED_CONTENT", "SPII", "RECITATION", "MODEL_ARMOR"].includes(candidate?.finishReason)) {
    throw new AssistantError(422, "Model từ chối tạo mã cho yêu cầu này.");
  }
  if (candidate?.finishReason !== "STOP") throw new ProviderError(0);
  return candidate.content?.parts?.filter((part: { thought?: boolean }) => !part.thought)
    .map((part: { text?: string }) => part.text ?? "").join("") ?? "";
}

async function generateOpenAi(model: string, key: string, task: Task, signal: AbortSignal) {
  const content = [
    { type: "input_text", text: task.prompt },
    ...task.images.map((image: AiImage) => ({
      type: "input_image", image_url: `data:${image.mimeType};base64,${image.data}`, detail: "high",
    })),
  ];
  const data = await requestJson("https://api.openai.com/v1/responses", { Authorization: `Bearer ${key}` }, {
    model, store: false,
    instructions: task.instructions,
    input: [{ role: "user", content }],
    reasoning: { effort: "medium" },
    max_output_tokens: MAX_OUTPUT_TOKENS,
    ...(task.sourceOnly && { text: { format: { type: "json_schema", name: "solution", strict: true, schema: CODE_SCHEMA } } }),
  }, signal);
  const output = data.output?.flatMap((item: { type: string; content?: unknown[] }) => item.type === "message" ? (item.content ?? []) : []) ?? [];
  if (output.some((part: { type: string }) => part.type === "refusal") || data.incomplete_details?.reason === "content_filter") {
    throw new AssistantError(422, "Model từ chối tạo mã cho yêu cầu này.");
  }
  if (data.status !== "completed") throw new ProviderError(0);
  return output.filter((part: { type: string }) => part.type === "output_text").map((part: { text: string }) => part.text).join("");
}

export function parseSolution(text: string, model: string): AiResult {
  const unfence = (value: string) => value.trim().replace(/^```[^\n]*\n([\s\S]*?)\n?```$/, "$1").trim();
  const result = JSON.parse(unfence(text));
  if (typeof result?.code !== "string" || typeof result.language !== "string") throw new ProviderError(0);
  let code = unfence(result.code);
  const language = result.language.trim().slice(0, 32) || "Python";
  if (!code) throw new ProviderError(0);
  if (/^(?:python(?:\s*3(?:\.\d+)?)?|py)$/i.test(language)) {
    const comments: { from: number; to: number }[] = [];
    let hasError = false;
    parser.parse(code).iterate({
      enter(node) {
        if (node.type.isError) hasError = true;
        if (node.name === "Comment") {
          const lineStart = code.lastIndexOf("\n", node.from - 1) + 1;
          const prefix = code.slice(lineStart, node.from);
          comments.push(prefix.trim() ? { from: node.from - (prefix.match(/[ \t]*$/)?.[0].length ?? 0), to: node.to }
            : { from: lineStart, to: code[node.to] === "\n" ? node.to + 1 : node.to });
        }
      },
    });
    if (hasError) throw new ProviderError(0);
    for (const { from, to } of comments.reverse()) code = code.slice(0, from) + code.slice(to);
    code = code.trimEnd();
    if (!code.trim()) throw new ProviderError(0);
  }
  return { text: code, language, model };
}

export async function runAssistant(value: AiRequest, signal: AbortSignal): Promise<AiResult> {
  const task = readAiRequest(value);
  const configured = KEY_SLOTS.flatMap(slot => {
    const key = process.env[slot.env]?.trim();
    return key && !key.startsWith("MY_") ? [{ ...slot, key }] : [];
  });
  if (!configured.length) throw new AssistantError(503, "AI chưa có khóa API. Kiểm tra cấu hình server.");

  const reasons = new Set<string>();
  const preferred = configured.map(slot => ({ ...slot, model: task.models[slot.provider] }));
  const alternates = configured.map(slot => {
    const models = AI_MODELS[slot.provider];
    const model = task.models[slot.provider] === models[0].id ? models[models.length - 1].id : models[0].id;
    return { ...slot, model };
  });
  for (const { provider, env, key, model } of [...preferred, ...alternates]) {
    signal.throwIfAborted();
    const modelSlot = `${env}:${model}`;
    const cooldown = [cooldowns.get(env), cooldowns.get(modelSlot)].find(entry => entry && entry.until > Date.now());
    if (cooldown) {
      reasons.add(cooldown.reason);
      continue;
    }
    try {
      const attempt = AbortSignal.any([signal, AbortSignal.timeout(ATTEMPT_TIMEOUT)]);
      const generate = provider === "gemini" ? generateGemini : generateOpenAi;
      const text = await generate(model, key, task, attempt);
      if (!text.trim()) throw new ProviderError(0);
      return task.sourceOnly ? parseSolution(text, model) : { text: text.trim(), model };
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof AssistantError) throw error;
      const reason = error instanceof ProviderError ? error.message
        : error instanceof SyntaxError ? "Phản hồi AI sai định dạng" : "Mất kết nối hoặc hết thời gian";
      console.warn(`[AI] ${env} / ${model}: ${reason}`);
      reasons.add(reason);
      if (error instanceof ProviderError) {
        const keyUnavailable = error.status === 401 || error.status === 403 || error.accountQuota;
        if (keyUnavailable || [404, 429, 503].includes(error.status)) {
          const delay = error.retryAfter > 0 ? error.retryAfter
            : error.accountQuota ? 300_000 : keyUnavailable ? 60_000 : 30_000;
          cooldowns.set(keyUnavailable ? env : modelSlot, { until: Date.now() + Math.min(delay, 300_000), reason });
        }
      }
    }
  }
  throw new AssistantError(503, `Tất cả cấu hình AI hiện không khả dụng (${[...reasons].join(", ")}). Thử lại hoặc kiểm tra khóa API.`);
}
