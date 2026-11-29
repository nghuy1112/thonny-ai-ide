import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent } from "react";
import { Check, Code, Copy, Paperclip, Send, Square, X } from "lucide-react";
import { IMAGE_TYPES, MAX_IMAGES, MAX_IMAGE_BYTES, type AiImage, type AiModels } from "../aiConfig";
import { askAssistant, copyCode } from "../utils/assistantClient";

type Attachment = AiImage & { name: string; id: string };
type Message = {
  id: string;
  kind: "user" | "code" | "diagnostic" | "error";
  text: string;
  model?: string;
  images?: Attachment[];
};
type Props = {
  visible: boolean;
  focusRequest: number;
  onClose: () => void;
  code: string;
  lastException: string | null;
  models: AiModels;
};

const dataUrl = (image: AiImage) => `data:${image.mimeType};base64,${image.data}`;

function readAttachment(file: File): Promise<Attachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được ảnh. Thử đính kèm lại."));
    reader.onload = () => resolve({
      name: file.name, id: crypto.randomUUID(), mimeType: file.type, data: String(reader.result).split(",")[1],
    });
    reader.readAsDataURL(file);
  });
}

export function AssistantPane({ visible, focusRequest, onClose, code, lastException, models }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [images, setImages] = useState<Attachment[]>([]);
  const [attachmentNotice, setAttachmentNotice] = useState("");
  const [isReading, setIsReading] = useState(false);
  const [pending, setPending] = useState(false);
  const [copyState, setCopyState] = useState<{ id: string; success: boolean } | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const readingRef = useRef(false);
  const lastTurn = useRef<{ question: string; answer: string } | undefined>(undefined);

  useEffect(() => {
    if (visible && focusRequest) input.current?.focus();
  }, [visible, focusRequest]);

  useEffect(() => {
    if (visible) end.current?.scrollIntoView({ block: "nearest" });
  }, [visible, messages, pending]);

  useEffect(() => () => activeRequest.current?.abort(), []);

  useEffect(() => {
    if (!copyState) return;
    const timer = setTimeout(() => setCopyState(null), 2000);
    return () => clearTimeout(timer);
  }, [copyState]);

  const attach = async (files: File[]) => {
    if (!files.length || readingRef.current) return;
    if (files.length + images.length > MAX_IMAGES || files.some(
      file => !IMAGE_TYPES.includes(file.type) || file.size === 0 || file.size > MAX_IMAGE_BYTES,
    )) {
      setAttachmentNotice("Tối đa 3 ảnh PNG, JPEG hoặc WebP, mỗi ảnh tối đa 4 MB.");
      return;
    }
    readingRef.current = true;
    setIsReading(true);
    setAttachmentNotice("");
    try {
      const added = await Promise.all(files.map(readAttachment));
      setImages(previous => [...previous, ...added]);
    } catch {
      setAttachmentNotice("Không đọc được ảnh. Thử đính kèm lại.");
    } finally {
      readingRef.current = false;
      setIsReading(false);
    }
  };

  const run = async (action: "chat" | "explain_code" | "explain_error") => {
    if (activeRequest.current || readingRef.current) return;
    const message = draft.trim();
    if (action === "chat" && !message && !images.length) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    const question = action === "chat" ? message : action === "explain_error" ? "Giải thích lỗi" : "Phân tích tệp đang mở";
    const next: Message = { id: crypto.randomUUID(), kind: "user", text: question, images: action === "chat" ? images : [] };
    setMessages(previous => [...previous, next]);
    setPending(true);
    if (action === "chat") {
      setDraft("");
      setImages([]);
      setAttachmentNotice("");
    }
    try {
      const result = await askAssistant({
        action, code, models, message, error: lastException ?? undefined,
        images: next.images?.map(({ mimeType, data }) => ({ mimeType, data })),
        history: action === "chat" ? lastTurn.current : undefined,
      }, controller.signal);
      if (controller.signal.aborted) return;
      const kind = action === "chat" ? "code" : "diagnostic";
      setMessages(previous => [...previous, { id: crypto.randomUUID(), kind, text: result.text, model: result.model }]);
      if (action === "chat") lastTurn.current = { question: question || "Problem in an image", answer: result.text };
    } catch (error) {
      if (!controller.signal.aborted) {
        const text = error instanceof Error ? error.message : "Không nhận được kết quả AI.";
        setMessages(previous => [...previous, { id: crypto.randomUUID(), kind: "error", text }]);
      }
      if (action === "chat") {
        setDraft(previous => previous || message);
        setImages(previous => previous.length ? previous : (next.images ?? []));
      }
    } finally {
      activeRequest.current = null;
      setPending(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run("chat");
  };

  const copy = async (message: Message) => {
    try {
      await copyCode(message.text);
      setCopyState({ id: message.id, success: true });
    } catch {
      setCopyState({ id: message.id, success: false });
    }
  };

  return (
    <section className={`${visible ? "flex" : "hidden"} flex-1 min-h-0 flex-col bg-[#fcfcfc] border border-[#d8d8d8]`} id="assistant-educator-pane" aria-label="Assistant">
      <div className="h-6 bg-[#eeeeee] border-b border-[#d8d8d8] flex items-center justify-between px-2 text-[11px] shrink-0">
        <span>Assistant</span>
        <div className="flex items-center gap-2">
          {lastException && <button type="button" disabled={pending} onClick={() => void run("explain_error")} className="text-[#9b2828] hover:underline disabled:opacity-50">Giải thích lỗi</button>}
          {code.trim() && <button type="button" disabled={pending} title="Phân tích tệp đang mở" aria-label="Phân tích tệp đang mở" onClick={() => void run("explain_code")} className="hover:text-blue-700 disabled:opacity-50"><Code size={13} /></button>}
          {messages.length > 0 && <button type="button" disabled={pending} onClick={() => { setMessages([]); lastTurn.current = undefined; }} className="text-[#666] hover:underline disabled:opacity-50">Xóa</button>}
          <button type="button" onClick={onClose} className="text-[#666] hover:text-black" aria-label="Đóng Assistant"><X size={12} /></button>
        </div>
      </div>

      <div className="flex-1 overflow-auto min-h-0 p-2 space-y-2 select-text" id="assistant-chat-history" role="log" aria-live="polite">
        {messages.map(message => (
          <div key={message.id} className={message.kind === "user" ? "ml-auto w-fit max-w-full border border-[#dbe3ee] bg-[#f0f4fa] px-2 py-1" : ""}>
            {message.kind === "code" ? (
              <div className="min-w-0 border border-[#dadada] bg-white">
                <div className="flex min-h-6 items-center justify-end bg-[#f2f2f2] border-b border-[#dadada] px-1.5">
                  <button type="button" onClick={() => void copy(message)} title={message.model} className="flex items-center gap-1 px-1 text-[11px] hover:bg-white" aria-label="Sao chép toàn bộ code">
                    {copyState?.id === message.id && copyState.success ? <Check size={12} /> : <Copy size={12} />}
                    {copyState?.id === message.id ? (copyState.success ? "Đã sao chép" : "Thử sao chép lại") : "Sao chép"}
                  </button>
                </div>
                <pre className="overflow-x-auto p-2 text-[12px] leading-[17px]"><code>{message.text}</code></pre>
              </div>
            ) : <div className={`whitespace-pre-wrap break-words text-[12px] ${message.kind === "error" ? "text-[#9b2828]" : ""}`}>{message.text}</div>}
            {message.images?.map(image => <img key={image.id} src={dataUrl(image)} alt={image.name} className="mt-1 max-h-40 max-w-full object-contain" />)}
          </div>
        ))}
        {pending && <div className="assistant-dots" role="status" aria-label="Đang tạo phản hồi"><span /><span /><span /></div>}
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="shrink-0 border-t border-[#d8d8d8] bg-[#f3f3f3] p-1.5">
        {attachmentNotice && <p role="alert" className="mb-1 text-[11px] text-[#a12626]">{attachmentNotice}</p>}
        {images.length > 0 && <div className="mb-1 flex gap-1">
          {images.map(image => (
            <div key={image.id} className="relative border border-[#c8c8c8] bg-white">
              <img src={dataUrl(image)} alt={image.name} className="h-12 w-14 object-contain" />
              <button type="button" onClick={() => setImages(previous => previous.filter(item => item.id !== image.id))} className="absolute right-0 top-0 bg-white p-0.5" aria-label={`Gỡ ảnh ${image.name}`}><X size={12} /></button>
            </div>
          ))}
        </div>}
        <div className="flex items-end gap-1">
          <input ref={picker} type="file" accept={IMAGE_TYPES.join(",")} multiple hidden onChange={event => { void attach(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
          <button type="button" disabled={isReading || pending} title="Đính kèm ảnh" aria-label="Đính kèm ảnh" onClick={() => picker.current?.click()} className="ide-ai-icon"><Paperclip size={13} /></button>
          <textarea ref={input} id="assistant-chat-input" aria-label="Nhập đề bài" placeholder="Nhập đề bài hoặc dán ảnh…" rows={1} maxLength={30_000}
            value={draft} onChange={event => setDraft(event.target.value)} readOnly={pending}
            onPaste={(event: ClipboardEvent<HTMLTextAreaElement>) => {
              const files = Array.from<File>(event.clipboardData.files).filter(file => file.type.startsWith("image/"));
              if (!pending && files.length) {
                if (!event.clipboardData.getData("text/plain")) event.preventDefault();
                void attach(files);
              }
            }}
            onKeyDown={event => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                void run("chat");
              }
            }}
            className="min-w-0 flex-1 min-h-[26px] max-h-40 resize-y border border-[#c8c8c8] bg-white px-1.5 py-1 text-[12px] leading-4 outline-none focus:border-[#286bd5]"
          />
          {pending
            ? <button type="button" onClick={() => activeRequest.current?.abort()} title="Dừng yêu cầu" aria-label="Dừng yêu cầu" className="ide-ai-icon"><Square size={12} /></button>
            : <button type="submit" disabled={isReading || (!draft.trim() && !images.length)} title="Gửi đề bài" aria-label="Gửi đề bài" className="ide-ai-icon"><Send size={13} /></button>}
        </div>
      </form>
    </section>
  );
}
