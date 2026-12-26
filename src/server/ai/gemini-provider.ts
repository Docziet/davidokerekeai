import { GoogleGenAI } from '@google/genai';
import { EMBEDDING_DIMENSIONS } from '../../db/schema.ts';
import type {
  AIProvider,
  GenerateTextRequest,
  GenerateTextResult,
} from './provider.ts';

const ALLOWED_MODELS = new Set([
  'gemini-helium',
  'gemini-3.5-flash-lite',
]);

function normalizeModel(model: string | undefined): string {
  if (model && ALLOWED_MODELS.has(model)) return model;
  return 'gemini-helium';
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function buildConversationInput(request: GenerateTextRequest) {
  const recentHistory = request.history.slice(-10);
  if (recentHistory.length === 0) {
    return request.userMessage;
  }

  return [
    ...recentHistory.map((turn) => ({
      type: turn.role === 'user' ? ('user_input' as const) : ('model_output' as const),
      content: [{ type: 'text' as const, text: turn.content }],
    })),
    {
      type: 'user_input' as const,
      content: [{ type: 'text' as const, text: request.userMessage }],
    },
  ];
}

export class GeminiProvider implements AIProvider {
  readonly name = 'gemini';
  private client: GoogleGenAI | null = null;

  private getClient(): GoogleGenAI {
    const apiKey = process.env['GEMINI_API_KEY'];
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured in server environment variables.');
    }
    if (!this.client) {
      this.client = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
    }
    return this.client;
  }

  isConfigured(): boolean {
    return Boolean(process.env['GEMINI_API_KEY']);
  }

  async generateText(request: GenerateTextRequest): Promise<GenerateTextResult> {
    const started = Date.now();
    const ai = this.getClient();
    const model = normalizeModel(request.model);
    const input = buildConversationInput(request);
    const thinkingLevel = request.thinkingLevel ?? 'low';

    const interaction = await ai.interactions.create({
      model,
      input,
      system_instruction: request.systemInstruction,
      generation_config: { thinking_level: thinkingLevel },
      store: false,
    });

    const text = interaction.output_text?.trim() ?? '';
    const promptTokens = estimateTokens(
      request.systemInstruction +
        request.history.map((h) => h.content).join('\n') +
        request.userMessage
    );
    const completionTokens = estimateTokens(text);

    return {
      text,
      interactionId: interaction.id,
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
      latencyMs: Date.now() - started,
    };
  }

  async streamText(
    request: GenerateTextRequest,
    onDelta: (chunk: string) => void
  ): Promise<GenerateTextResult> {
    const started = Date.now();
    const ai = this.getClient();
    const model = normalizeModel(request.model);
    const input = buildConversationInput(request);
    const thinkingLevel = request.thinkingLevel ?? 'low';

    const stream = await ai.interactions.create({
      model,
      input,
      system_instruction: request.systemInstruction,
      generation_config: { thinking_level: thinkingLevel },
      stream: true,
      store: false,
    });

    let fullText = '';
    let interactionId: string | undefined;

    for await (const event of stream) {
      if (event.event_type === 'interaction.created' || event.event_type === 'interaction.completed') {
        interactionId = event.interaction.id;
      } else if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        fullText += event.delta.text;
        onDelta(event.delta.text);
      }
    }

    const promptTokens = estimateTokens(
      request.systemInstruction +
        request.history.map((h) => h.content).join('\n') +
        request.userMessage
    );
    const completionTokens = estimateTokens(fullText);

    return {
      text: fullText.trim(),
      interactionId,
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
      latencyMs: Date.now() - started,
    };
  }

  async embedText(text: string): Promise<number[] | null> {
    if (!this.isConfigured() || !text.trim()) return null;
    try {
      const ai = this.getClient();
      const result = await ai.models.embedContent({
        model: 'gemini-embedding-2',
        contents: [text.slice(0, 6000)],
        config: { outputDimensionality: EMBEDDING_DIMENSIONS },
      });
      const values = result.embeddings?.[0]?.values;
      if (!values || values.length !== EMBEDDING_DIMENSIONS) {
        return null;
      }
      return values;
    } catch (error) {
      console.warn('Embedding generation skipped or unavailable:', error instanceof Error ? error.message : error);
      return null;
    }
  }
}

let defaultProvider: AIProvider | null = null;

export function getAIProvider(): AIProvider {
  if (!defaultProvider) {
    defaultProvider = new GeminiProvider();
  }
  return defaultProvider;
}
