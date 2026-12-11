import { describe, expect, it, vi } from "vitest";
import { createTelegramClient, inboundFromUpdate } from "./telegram.js";

describe("telegram adapter", () => {
  it("sends a message and downloads the largest photo without leaking the token", async () => {
    const calls: string[] = [];
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(String(url));
      const body =
        init?.body === undefined ? {} : (JSON.parse(String(init.body)) as { method?: string });
      if (String(url).endsWith("/sendMessage")) {
        expect(body).toMatchObject({ chat_id: "555", disable_web_page_preview: true });
        expect(JSON.stringify(body)).toContain("http://127.0.0.1:5174/comprobantes?tab=revisar");
        return json({ ok: true, result: { message_id: 1 } });
      }
      if (String(url).endsWith("/getUpdates")) {
        return json({
          ok: true,
          result: [
            {
              update_id: 7,
              message: {
                message_id: 3,
                date: 1765454400,
                chat: { id: 555, type: "private" },
                from: { id: 555, username: "ada" },
                photo: [
                  { file_id: "small", file_size: 10 },
                  { file_id: "large", file_size: 200 },
                ],
              },
            },
          ],
        });
      }
      if (String(url).endsWith("/getFile")) {
        return json({ ok: true, result: { file_path: "photos/large.jpg", file_size: 200 } });
      }
      return new Response(Buffer.from([0xff, 0xd8, 0xff, 0x00]), { status: 200 });
    });
    const client = createTelegramClient({ token: "123456:SECRET", fetchImpl });
    await client.reply("555", {
      text: "Listo, recibimos el comprobante.",
      linkUrl: "http://127.0.0.1:5174/comprobantes?tab=revisar",
    });
    const updates = await client.getUpdates(0, AbortSignal.timeout(1000));
    const inbound = client.toInbound(updates[0] ?? {});
    const bytes = await inbound?.attachments[0]?.download();
    expect(bytes?.[0]).toBe(0xff);
    expect(inbound?.senderUsername).toBe("ada");
    expect(inbound?.chatType).toBe("private");
    expect(calls.some((url) => url.includes("/file/bot123456:SECRET/photos/large.jpg"))).toBe(true);
    expect(JSON.stringify(calls)).toContain("SECRET");
    fetchImpl.mockRejectedValueOnce(new Error("connect bot123456:SECRET failed"));
    const failed = await client.reply("555", { text: "hola" }).then(
      () => "",
      (error: unknown) => (error instanceof Error ? error.message : ""),
    );
    expect(failed).toMatch(/bot/);
    expect(failed).not.toContain("SECRET");
  });

  it("keeps an oversized document from being fetched", () => {
    const download = vi.fn(async () => Buffer.from("%PDF-1.4"));
    const inbound = inboundFromUpdate(
      {
        update_id: 1,
        message: {
          message_id: 2,
          date: 0,
          chat: { id: 1, type: "group" },
          from: { id: 9 },
          document: {
            file_id: "doc",
            file_name: "a.pdf",
            mime_type: "application/pdf",
            file_size: 11 * 1024 * 1024,
          },
        },
      },
      download,
    );
    expect(inbound?.chatType).toBe("group");
    expect(inbound?.attachments[0]?.sizeBytes).toBe(11 * 1024 * 1024);
    expect(download).not.toHaveBeenCalled();
  });
});

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}
