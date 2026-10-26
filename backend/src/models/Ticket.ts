import {
  Table, Column, Model, DataType, ForeignKey, BelongsTo, HasMany, BelongsToMany, BeforeCreate
} from "sequelize-typescript";
import { v4 as uuidv4 } from "uuid";
import Company from "./Company.js";
import Contact from "./Contact.js";
import User from "./User.js";
import Queue from "./Queue.js";
import Whatsapp from "./Whatsapp.js";
import Message from "./Message.js";
import Tag from "./Tag.js";
import TicketTag from "./TicketTag.js";
import QueueOption from "./QueueOption.js";
import TicketFinalizationReason from "./TicketFinalizationReason.js";

// status: open | pending | closed | group | nps | lgpd | chatbot
@Table({ tableName: "Tickets" })
class Ticket extends Model {
  @Column({ type: DataType.UUID })
  uuid: string;

  @Column({ type: DataType.STRING, defaultValue: "pending" })
  status: string;

  @Column({ type: DataType.INTEGER, defaultValue: 0 })
  unreadMessages: number;

  @Column({ type: DataType.TEXT })
  lastMessage: string;

  @Column({ type: DataType.BOOLEAN, defaultValue: false })
  isGroup: boolean;

  @Column({ type: DataType.BOOLEAN, defaultValue: false })
  chatbot: boolean;

  @Column({ type: DataType.INTEGER, defaultValue: 0 })
  amountUsedBotQueues: number;

  @Column({ type: DataType.INTEGER, defaultValue: 0 })
  amountUsedBotQueuesNPS: number;

  @Column({ type: DataType.STRING, defaultValue: "whatsapp" })
  channel: string;

  @Column({ type: DataType.BOOLEAN, defaultValue: false })
  fromMe: boolean;

  @Column({ type: DataType.BOOLEAN, defaultValue: false })
  isBot: boolean;

  @Column({ type: DataType.BOOLEAN, defaultValue: false })
  useIntegration: boolean;

  @Column({ type: DataType.INTEGER }) integrationId: number;
  @Column({ type: DataType.STRING }) typebotSessionId: string;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) typebotStatus: boolean;
  // Flow Builder: lastFlowId = último fluxo executado, flowStopped = fluxo em execução,
  // flowNodeId = nó aguardando resposta, dataWebhook = variáveis do fluxo, flowWebhook = fluxo ativo
  @Column({ type: DataType.INTEGER }) lastFlowId: number;
  @Column({ type: DataType.INTEGER }) flowStopped: number;
  @Column({ type: DataType.STRING }) flowNodeId: string;
  @Column({ type: DataType.JSONB }) dataWebhook: any;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) flowWebhook: boolean;
  // Talk.Ai em uso no ticket (nó openai / prompt da fila)
  @Column({ type: DataType.INTEGER }) promptId: number;
  @Column({ type: DataType.DATE }) imported: Date;
  @Column({ type: DataType.DATE }) lgpdSendMessageAt: Date;
  @Column({ type: DataType.DATE }) lgpdAcceptedAt: Date;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) sendInactiveMessage: number;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) isOutOfHour: boolean;

  // CRM do ticket (PATCH /tickets/:id/crm) — Relatório de Vendas
  @Column({ type: DataType.DECIMAL(12, 2) }) amount: string; // Valor de prospecção
  @Column({ type: DataType.DECIMAL(12, 2) }) saleValue: string;
  @Column({ type: DataType.BOOLEAN }) finishedWithSale: boolean;
  @Column({ type: DataType.TEXT }) nonSaleReason: string;
  @Column({ type: DataType.TEXT }) summary: string;
  // Observações do Ticket (ticketOptionsMenu.appointmentsModal)
  @Column({ type: DataType.TEXT }) appointments: string;

  @ForeignKey(() => TicketFinalizationReason)
  @Column({ type: DataType.INTEGER })
  finalizationReasonId: number;

  @BelongsTo(() => TicketFinalizationReason)
  finalizationReason: TicketFinalizationReason;

  @ForeignKey(() => QueueOption)
  @Column({ type: DataType.INTEGER })
  queueOptionId: number;

  @BelongsTo(() => QueueOption)
  queueOption: QueueOption;

  @ForeignKey(() => User)
  @Column({ type: DataType.INTEGER })
  userId: number;

  @BelongsTo(() => User)
  user: User;

  @ForeignKey(() => Contact)
  @Column({ type: DataType.INTEGER })
  contactId: number;

  @BelongsTo(() => Contact, { onDelete: "CASCADE" })
  contact: Contact;

  @ForeignKey(() => Whatsapp)
  @Column({ type: DataType.INTEGER })
  whatsappId: number;

  @BelongsTo(() => Whatsapp)
  whatsapp: Whatsapp;

  @ForeignKey(() => Queue)
  @Column({ type: DataType.INTEGER })
  queueId: number;

  @BelongsTo(() => Queue)
  queue: Queue;

  @ForeignKey(() => Company)
  @Column({ type: DataType.INTEGER })
  companyId: number;

  @BelongsTo(() => Company)
  company: Company;

  @HasMany(() => Message)
  messages: Message[];

  @BelongsToMany(() => Tag, () => TicketTag)
  tags: Tag[];

  @BeforeCreate
  static setUuid(ticket: Ticket): void {
    if (!ticket.uuid) ticket.uuid = uuidv4();
  }
}

export default Ticket;
