import type { Lead, LeadKind, LeadStatus } from '@asko/shared';
import { createLeadSchema, leadCode } from '@asko/shared';
import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { ENV, type Env } from '../config/env.js';
import type { Db } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { bots, leads, users } from '../db/schema.js';
import { MailService } from '../mail/mail.service.js';
import { ConversationsService } from './conversations.service.js';

type NewLead = z.output<typeof createLeadSchema>;

/** Enough for a shop's list. Older ones are still in the CSV download. */
const MAX_LISTED = 500;

/** The first code of each kind in each bot, such as OR-1001. */
const FIRST_NUMBER = 1001;
/** Two forms sent at the same moment can pick the same number. */
const NUMBER_ATTEMPTS = 3;

const CSV_COLUMNS: [keyof Lead, string][] = [
  ['code', 'Code'],
  ['createdAt', 'Date'],
  ['kind', 'Type'],
  ['status', 'Status'],
  ['name', 'Name'],
  ['phone', 'Phone'],
  ['email', 'Email'],
  ['address', 'Address'],
  ['product', 'Product'],
  ['quantity', 'Quantity'],
  ['details', 'Details'],
  ['date', 'Booked for'],
  ['note', 'Note'],
];

/** Orders and requests to be contacted, which visitors leave in the chat. */
@Injectable()
export class LeadsService {
  private readonly logger = new Logger(LeadsService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly mail: MailService,
    private readonly conversations: ConversationsService,
  ) {}

  async create(lead: NewLead): Promise<Lead> {
    const { botId, conversationId } = lead;
    // An id the visitor made up, or one of another bot, is not linked.
    const linked =
      conversationId &&
      (await this.conversations.belongsTo(botId, conversationId))
        ? conversationId
        : null;
    const values = {
      botId,
      conversationId: linked,
      kind: lead.kind,
      name: lead.name,
      phone: lead.phone,
      email: lead.email,
      note: lead.note,
      ...(lead.kind === 'order' && {
        address: lead.address,
        product: lead.product,
        quantity: lead.quantity,
        details: lead.details,
      }),
      // A booking keeps what it is for where an order keeps its product.
      ...(lead.kind === 'booking' && {
        product: lead.item,
        date: lead.date,
        details: lead.details,
      }),
    };
    const row = await this.insertNumbered(values);
    const created = toLead(row);
    // The visitor should not wait for the email, nor see it fail.
    void this.tellOwner(botId, created).catch((error: unknown) =>
      this.logger.error(`Could not email the owner of bot ${botId}`, error),
    );
    return created;
  }

  /** The lead with this code, for a customer who asks about it. */
  async findByCode(
    botId: string,
    kind: LeadKind,
    number: number,
  ): Promise<Lead | undefined> {
    const [row] = await this.db
      .select()
      .from(leads)
      .where(
        and(
          eq(leads.botId, botId),
          eq(leads.kind, kind),
          eq(leads.number, number),
        ),
      );
    return row && toLead(row);
  }

  private async insertNumbered(
    values: Omit<typeof leads.$inferInsert, 'number'>,
  ): Promise<typeof leads.$inferSelect> {
    for (let attempt = 1; ; attempt++) {
      try {
        const [row] = await this.db
          .insert(leads)
          .values({
            ...values,
            number: sql`(select coalesce(max(${leads.number}) + 1, ${FIRST_NUMBER}) from ${leads} where ${leads.botId} = ${values.botId} and ${leads.kind} = ${values.kind})`,
          })
          .returning();
        return row!;
      } catch (error) {
        if (attempt >= NUMBER_ATTEMPTS || !isUniqueViolation(error)) {
          throw error;
        }
      }
    }
  }

  async list(botId: string, kind?: LeadKind): Promise<Lead[]> {
    const rows = await this.db
      .select()
      .from(leads)
      .where(and(eq(leads.botId, botId), kind && eq(leads.kind, kind)))
      .orderBy(desc(leads.createdAt))
      .limit(MAX_LISTED);
    return rows.map(toLead);
  }

  async setStatus(
    botId: string,
    leadId: string,
    status: LeadStatus,
  ): Promise<Lead> {
    const [row] = await this.db
      .update(leads)
      .set({ status })
      .where(and(eq(leads.id, leadId), eq(leads.botId, botId)))
      .returning();
    if (!row) throw new NotFoundException('Not found');
    return toLead(row);
  }

  async remove(botId: string, leadId: string): Promise<void> {
    const deleted = await this.db
      .delete(leads)
      .where(and(eq(leads.id, leadId), eq(leads.botId, botId)))
      .returning({ id: leads.id });
    if (deleted.length === 0) throw new NotFoundException('Not found');
  }

  /** Every lead, for a spreadsheet. Excel reads UTF-8 only with the BOM. */
  async csv(botId: string): Promise<string> {
    const rows = await this.db
      .select()
      .from(leads)
      .where(eq(leads.botId, botId))
      .orderBy(desc(leads.createdAt));
    const lines = [
      CSV_COLUMNS.map(([, title]) => title),
      ...rows.map((row) => {
        const lead = toLead(row);
        return CSV_COLUMNS.map(([key]) => String(lead[key] ?? ''));
      }),
    ];
    return `\uFEFF${lines.map((cells) => cells.map(csvCell).join(',')).join('\r\n')}\r\n`;
  }

  private async tellOwner(botId: string, lead: Lead): Promise<void> {
    const [owner] = await this.db
      .select({ email: users.email, bot: bots.name })
      .from(bots)
      .innerJoin(users, eq(users.id, bots.ownerId))
      .where(eq(bots.id, botId));
    if (!owner) return;
    const link = `${this.env.WEB_ORIGIN}/bots/${botId}`;
    const what =
      lead.kind === 'order'
        ? `New order ${lead.code}: ${lead.product}${lead.quantity ? ` × ${lead.quantity}` : ''}`
        : lead.kind === 'booking'
          ? `New booking ${lead.code}: ${lead.product} on ${lead.date}`
          : `${lead.code}: a customer wants you to contact them`;
    const details = [
      `Name: ${lead.name}`,
      `Phone: ${lead.phone}`,
      lead.email && `Email: ${lead.email}`,
      lead.details && `Details: ${lead.details}`,
      lead.address && `Address: ${lead.address}`,
      lead.note && `Note: ${lead.note}`,
    ].filter(Boolean);
    await this.mail.send({
      to: owner.email,
      subject: `${owner.bot}: ${what}`,
      text: `${what}\n\n${details.join('\n')}\n\nSee all orders: ${link}\n`,
      html: `<p><strong>${escapeHtml(what)}</strong></p><p>${details.map((line) => escapeHtml(line)).join('<br>')}</p><p><a href="${escapeHtml(link)}">See all orders</a></p>`,
    });
  }
}

function toLead(row: typeof leads.$inferSelect): Lead {
  return {
    id: row.id,
    kind: row.kind,
    code: leadCode(row.kind, row.number),
    status: row.status,
    name: row.name,
    phone: row.phone,
    email: row.email,
    address: row.address,
    product: row.product,
    quantity: row.quantity,
    details: row.details,
    date: row.date,
    note: row.note,
    conversationId: row.conversationId,
    createdAt: row.createdAt.toISOString(),
  };
}

function isUniqueViolation(error: unknown): boolean {
  const cause =
    error instanceof Error && error.cause instanceof Error
      ? error.cause
      : error;
  return (
    typeof cause === 'object' &&
    cause !== null &&
    'code' in cause &&
    cause.code === '23505'
  );
}

/** Quotes every cell, and keeps a spreadsheet from running a cell as a formula. */
function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}
