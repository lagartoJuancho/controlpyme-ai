/**
 * Called by the extraction worker after a receipt is processed. A receipt that
 * came by Telegram opens its triage in the uploader's chat. Any other receipt,
 * an unlinked uploader, or a receipt the web already confirmed does nothing.
 */
import type { CatalogRead } from "@controlpyme/persistence";
import { triageReceipt } from "./receipt-flow.js";
import type { MessagingChannelAdapter } from "./channel-adapter.js";

export function createReceiptNotifier(input: {
  catalog: CatalogRead;
  adapter: MessagingChannelAdapter;
  publicWebUrl: string;
}): (scope: { workspaceId: string; documentId: string }) => Promise<void> {
  return async (scope) => {
    const triage = await input.catalog.readDocumentTriage(scope.workspaceId, scope.documentId);
    if (triage === null || triage.channel !== "telegram" || triage.actorUserId === null) {
      return;
    }
    const chat = await input.catalog.readUserChat({
      workspaceId: scope.workspaceId,
      userId: triage.actorUserId,
    });
    if (chat === null) {
      return;
    }
    await triageReceipt(
      {
        catalog: input.catalog,
        adapter: input.adapter,
        publicWebUrl: input.publicWebUrl,
        now: new Date(),
        chatId: chat.externalChatId,
        sender: {
          workspaceId: scope.workspaceId,
          userId: triage.actorUserId,
          identityId: chat.identityId,
          role: chat.role,
        },
        updateKey: `receipt:${scope.documentId}`,
      },
      scope.documentId,
    );
  };
}
