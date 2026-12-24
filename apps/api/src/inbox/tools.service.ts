import {
  type Bot,
  type ChatAction,
  type Lead,
  leadNumberOf,
} from '@asko/shared';
import { type FunctionDeclaration, Type } from '@google/genai';
import { Injectable } from '@nestjs/common';
import { LeadsService } from './leads.service.js';
import { OwnerApi } from './owner-api.js';

export const TOOL = {
  missing: 'note_missing_info',
  order: 'start_order',
  booking: 'start_booking',
  person: 'contact_person',
  orderStatus: 'check_status',
  stock: 'check_stock',
} as const;

/** What a tool gives back to the model, and what it means for the visitor. */
export interface ToolResult {
  response: Record<string, unknown>;
  /** Shown under the answer, such as the order form. */
  action?: ChatAction;
  /** The documents did not have the answer. */
  unanswered?: boolean;
}

export type ToolBot = Pick<
  Bot,
  'id' | 'whatsapp' | 'orderApiUrl' | 'orderApiSecret'
>;

const missing: FunctionDeclaration = {
  name: TOOL.missing,
  description:
    'Call this before you tell the customer that you could not find something or do not have the information, so that the owner can add it.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      question: {
        type: Type.STRING,
        description: "The customer's question, in their words.",
      },
    },
    required: ['question'],
  },
};

const order: FunctionDeclaration = {
  name: TOOL.order,
  description:
    'Call this when the customer clearly wants to buy or order a product to be delivered. A form for their name, phone and address appears on their screen, so never ask for these yourself. Call it again when they change the product, size, colour or number before sending the form: the new form replaces the old one.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      product: {
        type: Type.STRING,
        description: 'The product, named as the context names it.',
      },
      quantity: { type: Type.INTEGER, description: 'How many, if they said.' },
      details: {
        type: Type.STRING,
        description: 'Size, colour or other choice, if they said.',
      },
    },
    required: ['product'],
  },
};

const booking: FunctionDeclaration = {
  name: TOOL.booking,
  description:
    "Call this when the customer wants to book something for a day: a doctor's appointment, a test, a bed or cabin, a table, a room, a service. A form for their name, phone and the day appears on their screen, so never ask for these yourself. Call it again when they change what or when before sending the form.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      item: {
        type: Type.STRING,
        description:
          'What to book, named as the context names it, such as the doctor and their department.',
      },
      date: {
        type: Type.STRING,
        description: 'The day as YYYY-MM-DD, if they said one.',
      },
      details: {
        type: Type.STRING,
        description:
          'Anything else they chose, such as the time of day or the kind of cabin.',
      },
    },
    required: ['item'],
  },
};

const person: FunctionDeclaration = {
  name: TOOL.person,
  description:
    'Call this when the customer wants to talk to a person, the owner or someone from the shop, or wants someone to call them back.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      reason: { type: Type.STRING, description: 'Why, if they said.' },
    },
  },
};

const orderStatus: FunctionDeclaration = {
  name: TOOL.orderStatus,
  description:
    "Looks up the customer's own order, booking or test report in the business's system: whether it is ready, where it is and when it comes.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      orderId: {
        type: Type.STRING,
        description: 'The order, booking, invoice or report number.',
      },
      phone: {
        type: Type.STRING,
        description: 'The phone number it was made with.',
      },
    },
  },
};

const stock: FunctionDeclaration = {
  name: TOOL.stock,
  description:
    "Checks in the business's own system, which is newer than the documents, whether something is available today: a product in stock, a medicine, or free beds, cabins, rooms or seats.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      product: { type: Type.STRING },
      size: { type: Type.STRING },
      colour: { type: Type.STRING },
    },
    required: ['product'],
  },
};

/** Ordering, a person to talk to, and the shop's own system. Chats and calls share them. */
@Injectable()
export class ToolsService {
  constructor(
    private readonly ownerApi: OwnerApi,
    private readonly leads: LeadsService,
  ) {}

  /**
   * Orders and bookings made in the chat can always be asked about. Stock only when
   * the owner has connected their own system.
   */
  declarations(bot: ToolBot): FunctionDeclaration[] {
    return [
      missing,
      order,
      booking,
      person,
      orderStatus,
      ...(bot.orderApiUrl ? [stock] : []),
    ];
  }

  async run(
    bot: ToolBot,
    name: string | undefined,
    args: Record<string, unknown> | undefined,
  ): Promise<ToolResult> {
    const text = (key: string) => {
      const value = args?.[key];
      return typeof value === 'string' ? value.trim().slice(0, 200) : '';
    };
    switch (name) {
      case TOOL.missing:
        return { response: { noted: true }, unanswered: true };

      case TOOL.order: {
        const product = text('product');
        const quantity = args?.quantity;
        return {
          action: {
            kind: 'order',
            product,
            ...(typeof quantity === 'number' &&
              Number.isInteger(quantity) &&
              quantity > 0 &&
              quantity < 1000 && { quantity }),
            ...(text('details') && { details: text('details') }),
          },
          response: {
            shown:
              'An order form is now on the customer’s screen. In one short sentence, ask them to fill it in and send it. Do not ask for their details yourself.',
          },
        };
      }

      case TOOL.booking: {
        const date = text('date');
        return {
          action: {
            kind: 'booking',
            item: text('item'),
            ...(/^\d{4}-\d{2}-\d{2}$/.test(date) && { date }),
            ...(text('details') && { details: text('details') }),
          },
          response: {
            shown:
              'A booking form is now on the customer’s screen. In one short sentence, ask them to check the day, fill it in and send it. Say that the hospital or shop will call to confirm. Do not ask for their details yourself.',
          },
        };
      }

      case TOOL.person:
        return bot.whatsapp
          ? {
              action: { kind: 'whatsapp', number: bot.whatsapp },
              response: {
                whatsapp: bot.whatsapp,
                say: 'Give them this WhatsApp number to talk to a person. A button that opens WhatsApp is on their screen.',
              },
            }
          : {
              action: { kind: 'contact' },
              response: {
                say: 'Say sorry, that you will tell your boss now and that someone will contact them soon. A form for their name and phone number is on their screen: ask them to fill it in.',
              },
            };

      case TOOL.orderStatus: {
        const number = leadNumberOf(text('orderId'));
        const lead =
          number === undefined
            ? undefined
            : await this.leads.findByNumber(bot.id, number);
        if (lead) return { response: { answer: describeLead(lead) } };
      }
      // Any other number, such as a test report, is for the owner's system.
      // falls through
      case TOOL.stock: {
        if (!bot.orderApiUrl) return notConnected();
        const answer = await this.ownerApi.ask(
          bot,
          name === TOOL.stock
            ? {
                type: 'stock',
                product: text('product'),
                ...(text('size') && { size: text('size') }),
                ...(text('colour') && { colour: text('colour') }),
              }
            : {
                type: 'order_status',
                ...(text('orderId') && { orderId: text('orderId') }),
                ...(text('phone') && { phone: text('phone') }),
              },
        );
        return answer
          ? { response: { answer } }
          : {
              response: {
                error:
                  'The shop’s system did not answer. Say that you do not know this right now, and offer to have a person contact them.',
              },
            };
      }

      default:
        return { response: { error: 'There is no such tool.' } };
    }
  }
}

const STATUS_TEXT: Record<Lead['status'], string> = {
  new: 'received; the shop has not called yet to confirm it',
  in_progress: 'confirmed and being handled',
  done: 'done (delivered, or the booking took place)',
  cancelled: 'cancelled',
};

/** What the customer may hear about their own order: no name, phone or address. */
function describeLead(lead: Lead): string {
  const what =
    lead.kind === 'order'
      ? `Order ${lead.code}: ${lead.product}${lead.quantity ? ` × ${lead.quantity}` : ''}${lead.details ? ` (${lead.details})` : ''}`
      : lead.kind === 'booking'
        ? `Booking ${lead.code}: ${lead.product}${lead.date ? ` on ${lead.date}` : ''}${lead.details ? ` (${lead.details})` : ''}`
        : `Request ${lead.code} to be contacted`;
  return `${what}. Made on ${lead.createdAt.slice(0, 10)}. Status: ${STATUS_TEXT[lead.status]}.`;
}

function notConnected(): ToolResult {
  return {
    response: {
      error:
        'This shop has not connected its order system. Say that you do not know this right now, and offer to have a person contact them.',
    },
  };
}
