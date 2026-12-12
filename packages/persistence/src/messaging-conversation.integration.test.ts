/**
 * Telegram conversation state against PostgreSQL 18 (Bloque 2A).
 * Commands run as controlpyme_runtime, so the forced workspace RLS is what is tested.
 */
import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveHarnessConnectionString } from "./connection.js";
import {
  cancelActiveConversation,
  openConversation,
  readActiveConversation,
  readChatContext,
  readConversation,
  saveConversation,
} from "./messaging-conversation.js";

const runIntegration = process.env.PERSISTENCE_INTEGRATION === "1";

describe.runIf(runIntegration)("telegram conversations (PostgreSQL 18)", () => {
  let pool: pg.Pool;
  let runtime: pg.Pool;
  const workspaceA = randomUUID();
  const workspaceB = randomUUID();
  const userA = randomUUID();
  const identityA = randomUUID();
  const telegramId = `tg-${randomUUID()}`;
  const chat = `chat-${randomUUID()}`;
  const inOneHour = () => new Date(Date.now() + 60 * 60 * 1000);

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: resolveHarnessConnectionString(process.env) });
    runtime = runtimePool(pool);
    await pool.query(
      `INSERT INTO access.workspace (id, name, workos_organization_id)
       VALUES ($1, 'Chat A', $2), ($3, 'Chat B', $4)`,
      [workspaceA, `org-${workspaceA}`, workspaceB, `org-${workspaceB}`],
    );
    await pool.query(`INSERT INTO access."user" (id, workos_user_id, email) VALUES ($1, $2, $3)`, [
      userA,
      `wos-${userA}`,
      `${userA}@example.com`,
    ]);
    await pool.query(
      `INSERT INTO access.membership (workspace_id, user_id, role, status)
       VALUES ($1, $2, 'ACCOUNTANT', 'ACTIVE')`,
      [workspaceA, userA],
    );
    await pool.query(
      `INSERT INTO documents.messaging_identity (workspace_id, id, user_id, channel, external_user_id)
       VALUES ($1, $2, $3, 'telegram', $4)`,
      [workspaceA, identityA, userA, telegramId],
    );
  });

  afterAll(async () => {
    const ids = [workspaceA, workspaceB];
    await pool.query(
      "DELETE FROM documents.messaging_conversation WHERE workspace_id = ANY($1::uuid[])",
      [ids],
    );
    await pool.query(
      "DELETE FROM documents.messaging_identity WHERE workspace_id = ANY($1::uuid[])",
      [ids],
    );
    await pool.query("DELETE FROM access.membership WHERE workspace_id = ANY($1::uuid[])", [ids]);
    await pool.query('DELETE FROM access."user" WHERE id = $1', [userA]);
    await pool.query("DELETE FROM access.workspace WHERE id = ANY($1::uuid[])", [ids]);
    await pool.end();
  });

  it("resolves the chat context with the role of an active accountant", async () => {
    const context = await readChatContext(runtime, telegramId);
    expect(context).toMatchObject({ workspaceId: workspaceA, userId: userA, role: "ACCOUNTANT" });
    expect(await readChatContext(runtime, "tg-unknown")).toBeNull();
  });

  it("keeps one active conversation per chat and stores the draft and the created sale", async () => {
    const first = await openConversation(runtime, {
      workspaceId: workspaceA,
      externalChatId: chat,
      identityId: identityA,
      flowType: "sale_text",
      step: "awaiting_amount",
      draft: { customer: "Café Central" },
      expiresAt: inOneHour(),
    });
    const second = await openConversation(runtime, {
      workspaceId: workspaceA,
      externalChatId: chat,
      identityId: identityA,
      flowType: "sale_text",
      step: "awaiting_customer",
      draft: {},
      expiresAt: inOneHour(),
    });
    expect((await readConversation(runtime, { workspaceId: workspaceA, id: first.id }))?.step).toBe(
      "cancelled",
    );
    const saleId = randomUUID();
    const saved = await saveConversation(runtime, {
      workspaceId: workspaceA,
      id: second.id,
      patch: {
        step: "completed",
        draft: { amount: "45000000" },
        telegramMessageId: 321,
        createdEntity: { type: "sale", id: saleId },
      },
    });
    expect(saved).toMatchObject({
      userId: userA,
      step: "completed",
      draft: { amount: "45000000" },
      telegramMessageId: 321,
      createdEntityType: "sale",
      createdEntityId: saleId,
    });
    expect(
      await readActiveConversation(runtime, { workspaceId: workspaceA, externalChatId: chat }),
    ).toBeNull();
  });

  it("cancels an expired conversation when it is read and on request", async () => {
    const open = await openConversation(runtime, {
      workspaceId: workspaceA,
      externalChatId: chat,
      identityId: identityA,
      flowType: "sale_text",
      step: "awaiting_amount",
      draft: {},
      expiresAt: new Date(Date.now() + 1000),
    });
    const later = new Date(Date.now() + 60_000);
    expect(
      await readActiveConversation(runtime, {
        workspaceId: workspaceA,
        externalChatId: chat,
        now: later,
      }),
    ).toBeNull();
    expect((await readConversation(runtime, { workspaceId: workspaceA, id: open.id }))?.step).toBe(
      "cancelled",
    );
    const again = await openConversation(runtime, {
      workspaceId: workspaceA,
      externalChatId: chat,
      identityId: identityA,
      flowType: "sale_text",
      step: "awaiting_amount",
      draft: {},
      expiresAt: inOneHour(),
    });
    await cancelActiveConversation(runtime, { workspaceId: workspaceA, externalChatId: chat });
    expect((await readConversation(runtime, { workspaceId: workspaceA, id: again.id }))?.step).toBe(
      "cancelled",
    );
  });

  it("hides a conversation from another workspace and rejects a cross-tenant insert", async () => {
    const mine = await openConversation(runtime, {
      workspaceId: workspaceA,
      externalChatId: chat,
      identityId: identityA,
      flowType: "sale_text",
      step: "awaiting_amount",
      draft: {},
      expiresAt: inOneHour(),
    });
    expect(await readConversation(runtime, { workspaceId: workspaceB, id: mine.id })).toBeNull();
    await expect(
      openConversation(runtime, {
        workspaceId: workspaceB,
        externalChatId: chat,
        identityId: identityA,
        flowType: "sale_text",
        step: "awaiting_amount",
        draft: {},
        expiresAt: inOneHour(),
      }),
    ).rejects.toThrow();
  });
});

function runtimePool(owner: pg.Pool): pg.Pool {
  return {
    connect: async () => {
      const client = await owner.connect();
      const query = client.query.bind(client) as (...params: unknown[]) => Promise<pg.QueryResult>;
      const release = client.release.bind(client);
      client.query = ((...params: unknown[]) => {
        const first = params[0];
        const text =
          typeof first === "string"
            ? first
            : first !== null && typeof first === "object" && "text" in first
              ? String(first.text)
              : "";
        const callback = typeof params[params.length - 1] === "function";
        if (callback || !text.startsWith("BEGIN ISOLATION LEVEL")) {
          return query(...params);
        }
        return Promise.resolve(query(...params)).then(async (result) => {
          await query("SET LOCAL SESSION AUTHORIZATION controlpyme_runtime");
          return result;
        });
      }) as pg.PoolClient["query"];
      client.release = ((err?: Error | boolean) => {
        client.query = query as pg.PoolClient["query"];
        release(err);
      }) as pg.PoolClient["release"];
      return client;
    },
    query: (...params: unknown[]) => (owner.query as (...args: unknown[]) => unknown)(...params),
  } as unknown as pg.Pool;
}
