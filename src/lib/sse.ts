export function encodeSseEvent(event: string, data: unknown) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export type SseEvent = {
  event: string;
  data: unknown;
};

export async function readSseEvents(response: Response) {
  const text = await response.text();
  const events: SseEvent[] = [];

  for (const block of text.split("\n\n")) {
    if (!block.trim()) {
      continue;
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

    events.push({ event, data });
  }

  return events;
}
