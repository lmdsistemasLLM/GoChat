import {
  Table, Column, Model, DataType, ForeignKey, BelongsTo, BelongsToMany, HasMany
} from "sequelize-typescript";
import Company from "./Company.js";
import Queue from "./Queue.js";
import WhatsappQueue from "./WhatsappQueue.js";
import Ticket from "./Ticket.js";
import { decryptNullable, encryptNullable, lookupHash } from "../helpers/Crypto.js";

// Conexão (canal). channel: whatsapp | whatsapp_oficial | facebook | instagram | telegram
@Table({ tableName: "Whatsapps" })
class Whatsapp extends Model {
  @Column({ type: DataType.STRING, allowNull: false })
  name: string;

  @Column({ type: DataType.STRING, defaultValue: "whatsapp" })
  channel: string;

  // OPENING | qrcode | PAIRING | CONNECTED | DISCONNECTED | TIMEOUT
  @Column({ type: DataType.STRING, defaultValue: "DISCONNECTED" })
  status: string;

  @Column({ type: DataType.TEXT })
  qrcode: string;

  @Column({ type: DataType.STRING })
  pairingCode: string;

  @Column({ type: DataType.STRING })
  session: string;

  @Column({ type: DataType.STRING })
  number: string;

  @Column({ type: DataType.INTEGER, defaultValue: 0 })
  retries: number;

  @Column({ type: DataType.BOOLEAN, defaultValue: false })
  isDefault: boolean;

  @Column({ type: DataType.BOOLEAN, defaultValue: false })
  allowGroup: boolean;

  @Column({ type: DataType.BOOLEAN, defaultValue: false })
  groupAsTicket: boolean;

  // Aba Mensagens
  @Column({ type: DataType.TEXT }) greetingMessage: string;
  @Column({ type: DataType.TEXT }) complationMessage: string;
  @Column({ type: DataType.TEXT }) outOfHoursMessage: string;

  // Aba NPS
  @Column({ type: DataType.TEXT }) ratingMessage: string;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) expiresTicketNPS: number;
  @Column({ type: DataType.INTEGER, defaultValue: 3 }) maxUseBotQueuesNPS: number;

  // Token para integração externa (API /api/messages/send) e caminho do webhook da API Oficial.
  // Guardado cifrado (AES-GCM); a busca por token usa tokenHash (HMAC), preenchido pelo setter.
  @Column({
    type: DataType.TEXT,
    get(this: Whatsapp) { return decryptNullable(this.getDataValue("token")); },
    set(this: Whatsapp, value: string | null) {
      this.setDataValue("token", encryptNullable(value));
      this.setDataValue("tokenHash", value ? lookupHash(value) : null);
    }
  })
  token: string;

  @Column({ type: DataType.STRING(64) }) tokenHash: string;

  // Integrações
  @Column({ type: DataType.INTEGER }) promptId: number;
  @Column({ type: DataType.INTEGER }) integrationId: number;
  @Column({ type: DataType.INTEGER }) flowIdWelcome: number;
  @Column({ type: DataType.INTEGER }) flowIdInactiveTime: number;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) triggerIntegrationOnClose: boolean;

  // Redirecionamento / tempos (minutos)
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) timeSendQueue: number;
  @Column({ type: DataType.INTEGER }) sendIdQueue: number;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) timeCreateNewTicket: number;
  @Column({ type: DataType.INTEGER, defaultValue: 3 }) maxUseBotQueues: number;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) timeUseBotQueues: number;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) timeToReturnQueue: number;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) timeAwaitActiveFlow: number;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) expiresTicket: number;
  // "1" = Do atendente/Cliente, "2" = Do atendente
  @Column({ type: DataType.STRING, defaultValue: "1" }) whenExpiresTicket: string;
  @Column({ type: DataType.TEXT }) expiresInactiveMessage: string;
  @Column({ type: DataType.TEXT }) inactiveMessage: string;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) timeInactiveMessage: number;
  @Column({ type: DataType.INTEGER, defaultValue: 1 }) maxUseInactiveTime: number;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) flowInactiveTime: number;

  // Horário de expediente: [{ weekday, weekdayEn, startTimeA, endTimeA, startTimeB, endTimeB }]
  @Column({ type: DataType.JSONB, defaultValue: [] }) schedules: any[];

  // Importação de histórico
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) importOldMessagesEnable: boolean;
  @Column({ type: DataType.DATE }) importOldMessages: Date;
  @Column({ type: DataType.DATE }) importRecentMessages: Date;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) importOldMessagesGroups: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) closedTicketsPostImported: boolean;
  @Column({ type: DataType.INTEGER }) queueIdImportMessages: number;
  @Column({ type: DataType.STRING }) statusImportMessages: string;

  // Férias coletivas
  @Column({ type: DataType.DATEONLY }) collectiveVacationStart: string;
  @Column({ type: DataType.DATEONLY }) collectiveVacationEnd: string;
  @Column({ type: DataType.TEXT }) collectiveVacationMessage: string;

  // API Oficial (Meta Cloud API)
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) isOficial: boolean;
  @Column({ type: DataType.STRING }) phone_number_id: string;
  @Column({ type: DataType.STRING }) waba_id: string;
  // Token de acesso da Meta: guardado cifrado
  @Column({
    type: DataType.TEXT,
    get(this: Whatsapp) { return decryptNullable(this.getDataValue("send_token")); },
    set(this: Whatsapp, value: string | null) { this.setDataValue("send_token", encryptNullable(value)); }
  })
  send_token: string;
  @Column({ type: DataType.STRING }) business_id: string;
  @Column({ type: DataType.STRING }) phone_number: string;

  // Métricas exibidas no card de conexões
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) sentMessages: number;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) receivedMessages: number;
  @Column({ type: DataType.INTEGER, defaultValue: 100 }) healthScore: number;
  @Column({ type: DataType.INTEGER }) latency: number;
  @Column({ type: DataType.DATE }) lastSync: Date;

  @Column({ type: DataType.STRING, defaultValue: "#5C59A0" }) color: string;

  @ForeignKey(() => Company)
  @Column({ type: DataType.INTEGER })
  companyId: number;

  @BelongsTo(() => Company)
  company: Company;

  @BelongsToMany(() => Queue, () => WhatsappQueue)
  queues: Queue[];

  @HasMany(() => Ticket)
  tickets: Ticket[];
}

export default Whatsapp;
