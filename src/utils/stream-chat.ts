import { auth } from '../lib/firebase';
import { buildApiUrl } from '../lib/api';

export interface ChatCitation {
  type: string;
  title: string;
  source: string;
}

export interface ChatDonePayload {
  conversationId: string;
  assistantMessageId: string;
  reply: string;
  model: string;
  citations: ChatCitation[];
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    latencyMs: number;
  };
}

export async function streamTwinChat(options: {
  endpoint: '/api/public/chat/stream' | '/api/private/chat/stream';
  message: string;
  conversationId?: string;
  visitorName?: string;
  requireAuth?: boolean;
  onDelta: (text: string) => void;
  onDone: (payload: ChatDonePayload) => void;
  onError: (message: string) => void;
}): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (options.requireAuth) {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) {
      options.onError('Please sign in to use your private digital twin.');
      return;
    }
    const token = await user.getIdToken();
    headers['Authorization'] = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(buildApiUrl(options.endpoint), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        message: options.message,
        conversationId: options.conversationId,
        visitorName: options.visitorName,
      }),
    });
  } catch {
    options.onError('Network error. Please check your connection and try again.');
    return;
  }

  if (!response.ok || !response.body) {
    let errorMsg = `Request failed (${response.status}).`;
    try {
      const json = (await response.json()) as { error?: string };
      if (json.error) errorMsg = json.error;
    } catch {
      // Keep generic fallback
    }
    options.onError(errorMsg);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      const lines = part.split('\n');
      let eventName = 'message';
      let dataRaw = '';
      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataRaw += line.slice(5).trim();
        }
      }
      if (!dataRaw) continue;
      try {
        const parsed = JSON.parse(dataRaw);
        if (eventName === 'delta' && typeof parsed.text === 'string') {
          options.onDelta(parsed.text);
        } else if (eventName === 'done') {
          options.onDone(parsed as ChatDonePayload);
        } else if (eventName === 'error') {
          options.onError(String(parsed.error ?? 'Failed to generate response.'));
        }
      } catch {
        // Ignore malformed partial chunk
      }
    }
  }
}
