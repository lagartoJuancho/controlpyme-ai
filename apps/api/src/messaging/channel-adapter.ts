/** What every chat channel adapter sends. Kept apart so the flows do not import the intake. */

export type OutboundMessage = {
  readonly text: string;
  readonly linkUrl?: string;
};

export type InlineButton = {
  readonly text: string;
  readonly callbackData: string;
};

export type OutboundPrompt = {
  readonly text: string;
  readonly buttons?: readonly (readonly InlineButton[])[];
  readonly linkUrl?: string;
};

export type MessagingChannelAdapter = {
  readonly channel: "telegram";
  reply(targetExternalId: string, message: OutboundMessage): Promise<void>;
  /** Sends a message with optional inline buttons. Returns the Telegram message id. */
  prompt(targetExternalId: string, message: OutboundPrompt): Promise<number | null>;
  /** Replaces the text and the buttons of an earlier message. */
  edit(targetExternalId: string, messageId: number, message: OutboundPrompt): Promise<void>;
  answerCallback(callbackQueryId: string, text?: string): Promise<void>;
};
