export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface GenerateTextRequest {
  model: string;
  systemInstruction: string;
  history: ConversationTurn[];
  userMessage: string;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
  previousInteractionId?: string;
}

export interface GenerateTextResult {
  text: string;
  interactionId?: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
}

export interface AIProvider {
  readonly name: string;
  isConfigured(): boolean;
  generateText(request: GenerateTextRequest): Promise<GenerateTextResult>;
  streamText(
    request: GenerateTextRequest,
    onDelta: (chunk: string) => void
  ): Promise<GenerateTextResult>;
  embedText(text: string): Promise<number[] | null>;
}
