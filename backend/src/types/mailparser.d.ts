declare module 'mailparser' {
  export interface ParsedMail {
    from?: {
      value: Array<{ address: string; name?: string }>;
      text: string;
    };
    to?: {
      value: Array<{ address: string; name?: string }>;
      text: string;
    } | string;
    subject?: string;
    text?: string;
    html?: string;
    attachments?: Array<{
      filename?: string;
      contentType?: string;
      size?: number;
      contentId?: string;
      cid?: string;
      content?: Buffer;
    }>;
    date?: Date;
    messageId?: string;
  }

  export function simpleParser(source: Buffer | string): Promise<ParsedMail>;
  export type { ParsedMail };
}

