import Imap from 'imap';
import { simpleParser, ParsedMail } from 'mailparser';

export interface IMAPConfig {
  host: string;
  port: number;
  secure: boolean;
  auth: {
    user: string;
    pass: string;
  };
  mailbox?: string; // Default: 'INBOX'
}

export interface EmailMessage {
  uid: number;
  messageId: string;
  from: {
    name?: string;
    address: string;
  };
  to: string[];
  subject: string;
  date: Date;
  text?: string;
  html?: string;
  attachments: Array<{
    filename: string;
    contentType: string;
    size: number;
    contentId?: string;
    cid?: string;
    content?: Buffer;
  }>;
  raw: string;
}

export class IMAPService {
  private config: IMAPConfig;
  private imap: Imap | null = null;
  private isConnected: boolean = false;

  constructor(config: IMAPConfig) {
    this.config = {
      mailbox: 'INBOX',
      ...config,
    };
  }

  /**
   * Connect to IMAP server
   */
  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.isConnected && this.imap) {
        console.log('IMAP already connected');
        resolve();
        return;
      }

      if (!this.isIMAPConfigured()) {
        const error = new Error('IMAP not configured. Missing required configuration.');
        console.error('IMAP connection failed:', error.message);
        console.error('Config check:', {
          host: !!this.config.host,
          port: !!this.config.port,
          user: !!this.config.auth.user,
          pass: !!this.config.auth.pass,
        });
        reject(error);
        return;
      }

      console.log('Attempting to connect to IMAP:', {
        host: this.config.host,
        port: this.config.port,
        secure: this.config.secure,
        user: this.config.auth.user,
      });

      this.imap = new Imap({
        user: this.config.auth.user,
        password: this.config.auth.pass,
        host: this.config.host,
        port: this.config.port,
        tls: this.config.secure,
        tlsOptions: { rejectUnauthorized: false }, // Allow self-signed certificates
      });

      // Set connection timeout (30 seconds)
      const connectionTimeout = setTimeout(() => {
        if (!this.isConnected) {
          this.imap = null;
          const timeoutError = new Error('IMAP connection timeout after 30 seconds');
          console.error('IMAP connection timeout:', timeoutError.message);
          reject(timeoutError);
        }
      }, 30000);

      this.imap.once('ready', () => {
        clearTimeout(connectionTimeout);
        this.isConnected = true;
        console.log('IMAP connection established successfully');
        console.log('IMAP instance:', this.imap ? 'created' : 'null');
        resolve();
      });

      this.imap.once('error', (err: Error) => {
        clearTimeout(connectionTimeout);
        this.isConnected = false;
        this.imap = null;
        console.error('IMAP connection error:', err.message);
        console.error('Error details:', err);
        reject(err);
      });

      this.imap.once('end', () => {
        clearTimeout(connectionTimeout);
        this.isConnected = false;
        console.log('IMAP connection ended');
      });

      try {
        this.imap.connect();
        console.log('IMAP connect() called, waiting for ready event...');
      } catch (connectError) {
        clearTimeout(connectionTimeout);
        this.imap = null;
        console.error('IMAP connect() threw error:', connectError);
        reject(connectError instanceof Error ? connectError : new Error('Unknown connection error'));
      }
    });
  }

  /**
   * Disconnect from IMAP server
   */
  async disconnect(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.imap || !this.isConnected) {
        resolve();
        return;
      }

      this.imap.end();
      this.imap.once('end', () => {
        this.isConnected = false;
        resolve();
      });
    });
  }

  /**
   * Check if connected
   */
  isIMAPConfigured(): boolean {
    return !!(
      this.config.host &&
      this.config.port &&
      this.config.auth.user &&
      this.config.auth.pass
    );
  }

  /**
   * Get connection status
   */
  getConnectionStatus(): { connected: boolean; configured: boolean; hasInstance: boolean } {
    return {
      connected: this.isConnected,
      configured: this.isIMAPConfigured(),
      hasInstance: this.imap !== null,
    };
  }

  /**
   * Get IMAP instance (for debugging)
   */
  getImapInstance(): Imap | null {
    return this.imap;
  }

  /**
   * Fetch emails from mailbox
   * @param since - Fetch emails since this date (optional)
   * @param limit - Maximum number of emails to fetch (optional)
   */
  async fetchEmails(since?: Date, limit?: number): Promise<EmailMessage[]> {
    if (!this.imap || !this.isConnected) {
      throw new Error('IMAP not connected. Call connect() first.');
    }
    console.log("fetching emails");
    return new Promise((resolve, reject) => {
      const mailbox = this.config.mailbox || 'INBOX';
      const emails: EmailMessage[] = [];

      this.imap!.openBox(mailbox, false, (err) => {
        if (err) {
          reject(err);
          return;
        }

        // Build search criteria
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const searchCriteria: any[] = ['UNSEEN']; // Only fetch unread emails
        if (since) {
          searchCriteria.push(['SINCE', since]);
        }

        this.imap!.search(searchCriteria, (searchErr, results) => {
          if (searchErr) {
            reject(searchErr);
            return;
          }

          if (!results || results.length === 0) {
            resolve([]);
            return;
          }

          // Limit results if specified
          const uids = limit ? results.slice(0, limit) : results;

          if (uids.length === 0) {
            resolve([]);
            return;
          }

          const fetch = this.imap!.fetch(uids, {
            bodies: '',
            struct: true,
          });

          let processedCount = 0;

          fetch.on('message', (msg) => {
            let uid: number | null = null;
            let bodyBuffer = Buffer.alloc(0);

            msg.on('body', (stream) => {
              stream.on('data', (chunk) => {
                bodyBuffer = Buffer.concat([bodyBuffer, chunk]);
              });
            });

            msg.once('attributes', (attrs) => {
              uid = attrs.uid;
            });

            msg.once('end', async () => {
              try {
                const parsed = await simpleParser(bodyBuffer);
                const emailMessage = this.parseEmail(parsed, uid!, bodyBuffer.toString());
                emails.push(emailMessage);
                processedCount++;

                if (processedCount === uids.length) {
                  resolve(emails);
                }
              } catch (parseErr) {
                console.error(`Error parsing email UID ${uid}:`, parseErr);
                processedCount++;

                if (processedCount === uids.length) {
                  resolve(emails);
                }
              }
            });
          });

          fetch.once('error', (fetchErr) => {
            reject(fetchErr);
          });

          fetch.once('end', () => {
            if (processedCount === 0) {
              resolve([]);
            }
          });
        });
      });
    });
  }

  /**
   * Mark emails as read
   */
  async markAsRead(uids: number[]): Promise<void> {
    if (!this.imap || !this.isConnected) {
      throw new Error('IMAP not connected. Call connect() first.');
    }

    return new Promise((resolve, reject) => {
      this.imap!.addFlags(uids, '\\Seen', (err) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    });
  }

  /**
   * Parse email from mailparser result
   */
  private parseEmail(parsed: ParsedMail, uid: number, raw: string): EmailMessage {
    const from = parsed.from
      ? {
          name: parsed.from.value[0]?.name || undefined,
          address: parsed.from.value[0]?.address || '',
        }
      : { address: '' };

    const to = parsed.to
      ? typeof parsed.to === 'string'
        ? [parsed.to]
        : parsed.to.value.map((addr: { address: string }) => addr.address)
      : [];

    const attachments = (parsed.attachments || []).map((att: { filename?: string; contentType?: string; size?: number; contentId?: string; cid?: string; content?: Buffer }) => ({
      filename: att.filename || 'attachment',
      contentType: att.contentType || 'application/octet-stream',
      size: att.size || 0,
      contentId: att.contentId,
      cid: att.cid,
      content: att.content,
    }));

    return {
      uid,
      messageId: parsed.messageId || '',
      from,
      to,
      subject: parsed.subject || '',
      date: parsed.date || new Date(),
      text: parsed.text || undefined,
      html: parsed.html || undefined,
      attachments,
      raw,
    };
  }
}

