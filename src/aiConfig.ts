export const AI_MODELS = {
  gemini: [
    { id: "gemini-3.6-flash", label: "Gemini 3.6 Flash" },
    { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash" },
    { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite" },
  ],
  openai: [
    { id: "gpt-6.1-terra", label: "GPT-6.1 Terra" },
    { id: "gpt-5.4-mini", label: "GPT-5.4 mini" },
  ],
} as const;

export type AiProvider = keyof typeof AI_MODELS;
export type AiModels = { [P in AiProvider]: string };

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const MAX_IMAGES = 3;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export function resolveAiModels(value?: Partial<AiModels>): AiModels {
  return {
    gemini: AI_MODELS.gemini.find(model => model.id === value?.gemini)?.id ?? AI_MODELS.gemini[0].id,
    openai: AI_MODELS.openai.find(model => model.id === value?.openai)?.id ?? AI_MODELS.openai[0].id,
  };
}

export interface AiImage {
  mimeType: string;
  data: string;
}

export type AiRequest = {
  action: "stealth" | "chat" | "explain_error" | "explain_code";
  code?: string;
  error?: string;
  message?: string;
  images?: AiImage[];
  history?: { question: string; answer: string };
  models: AiModels;
};

export type AiResult = { text: string; language?: string; model: string };
