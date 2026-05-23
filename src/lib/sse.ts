export function encodeSseEvent(event: string, data: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export type SseEvent = {
  event: string;
  data: unknown;
};

export async function readSseEvents(
  response: Response,
  options?: {
    onEvent?: (event: SseEvent) => void | Promise<void>;
  },
) {
  if (!options?.onEvent || !response.body) {
    const text = await response.text();
    return parseSseText(text, options?.onEvent);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const events: SseEvent[] = [];

  while (true) {
    const { done, value } = await reader.read();

    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });

    while (true) {
      const boundary = buffer.indexOf("\n\n");

      if (boundary === -1) {
        break;
      }

      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const event = parseSseBlock(block);

      if (event) {
        events.push(event);
        await options.onEvent(event);
      }
    }
  }

  if (buffer.trim()) {
    const event = parseSseBlock(buffer);

    if (event) {
      events.push(event);
      await options.onEvent(event);
    }
  }

  return events;
}

function parseSseBlock(block: string): SseEvent | null {
  if (!block.trim()) {
    return null;
  }

  let event = "message";
  let data: unknown = null;

  for (const line of block.split("\n")) {
    if (line.startsWith("event: ")) {
      event = line.slice(7);
    }

    if (line.startsWith("data: ")) {
      data = JSON.parse(line.slice(6));
    }
  }

  return { event, data };
}

function parseSseText(
  text: string,
  onEvent?: (event: SseEvent) => void | Promise<void>,
) {
  const events: SseEvent[] = [];

  for (const block of text.split("\n\n")) {
    const event = parseSseBlock(block);

    if (event) {
      events.push(event);
      void onEvent?.(event);
    }
  }

  return events;
}
