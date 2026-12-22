import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface AiAttachmentInput {
  mimeType: string;
  base64Data: string;
}

export interface AiChatTurn {
  role: "user" | "model";
  content: string;
  attachments?: AiAttachmentInput[];
}

export const formatMessagesForAi = (
  messages: { message: string; isAi: boolean; username: string }[],
): AiChatTurn[] => {
  const turns: AiChatTurn[] = [];

  for (const msg of messages) {
    if (msg.username === "System" || !msg.message.trim()) continue;

    const role: "user" | "model" = msg.isAi ? "model" : "user";

    // Gemini requires conversation history to start with a "user" turn
    if (turns.length === 0 && role !== "user") continue;

    // Merge consecutive turns of the same role so roles strictly alternate
    const lastTurn = turns[turns.length - 1];
    if (lastTurn && lastTurn.role === role) {
      lastTurn.content += `\n\n${msg.message.trim()}`;
    } else {
      turns.push({ role, content: msg.message.trim() });
    }
  }

  return turns;
};

export const resolveAttachmentsForAi = async (
  attachments: { url: string; mimeType: string }[],
  signal?: AbortSignal,
): Promise<AiAttachmentInput[]> => {
  return Promise.all(
    attachments.map(async (att) => {
      const response = await fetch(att.url, { signal });
      if (!response.ok) {
        throw new Error(`Failed to fetch attachment (${response.status})`);
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      return {
        mimeType: att.mimeType,
        base64Data: buffer.toString("base64"),
      };
    }),
  );
};

export async function* streamAiReply(
  history: AiChatTurn[],
  signal?: AbortSignal,
): AsyncGenerator<string> {
  const response = await ai.models.generateContentStream({
    model: "gemini-3.5-flash-lite",
    contents: history.map((turn) => {
      const parts: Array<
        { text: string } | { inlineData: { data: string; mimeType: string } }
      > = [];

      if (turn.content.trim()) {
        parts.push({ text: turn.content });
      }

      for (const att of turn.attachments ?? []) {
        parts.push({
          inlineData: {
            data: att.base64Data,
            mimeType: att.mimeType,
          },
        });
      }

      return { role: turn.role, parts };
    }),
    config: {
      systemInstruction:
        "You are a helpful, concise AI assistant embedded in a real-time chat app.",
      abortSignal: signal,
    },
  });

  for await (const chunk of response) {
    if (signal?.aborted) break;
    if (chunk.text) {
      yield chunk.text;
    }
  }
}

