import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Ticket from "./Ticket.js";
import Contact from "./Contact.js";
import Company from "./Company.js";
import Queue from "./Queue.js";
import User from "./User.js";
import { env } from "../config/env.js";

@Table({ tableName: "Messages", indexes: [{ fields: ["ticketId"] }, { fields: ["wid"] }] })
class Message extends Model {
  // id do WhatsApp (key.id)
  @Column({ type: DataType.STRING })
  wid: string;

  @Column({ type: DataType.TEXT, defaultValue: "" })
  body: string;

  @Column({
    type: DataType.STRING,
    get(this: Message) {
      const file = this.getDataValue("mediaUrl");
      if (!file) return null;
      if (/^https?:\/\//.test(file)) return file;
      return `${env.backendUrl}/public/company${this.getDataValue("companyId")}/${file}`;
    }
  })
  mediaUrl: string;

  // chat | image | video | audio | document | sticker | location | vcard | contactsArray | call_log | edited | reactionMessage
  @Column({ type: DataType.STRING, defaultValue: "chat" })
  mediaType: string;

  @Column({ type: DataType.BOOLEAN, defaultValue: false }) fromMe: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) read: boolean;
  // 0 pendente, 1 enviado servidor, 2 entregue, 3 lido, 4 reproduzido
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) ack: number;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) isDeleted: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) isEdited: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) isPrivate: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) isForwarded: boolean;
  @Column({ type: DataType.JSONB, defaultValue: [] }) reactions: { emoji: string; from: string }[];
  @Column({ type: DataType.TEXT }) dataJson: string;
  @Column({ type: DataType.STRING }) remoteJid: string;
  @Column({ type: DataType.STRING }) participant: string;
  @Column({ type: DataType.STRING }) channel: string;

  @ForeignKey(() => Message)
  @Column({ type: DataType.INTEGER })
  quotedMsgId: number;

  @BelongsTo(() => Message, "quotedMsgId")
  quotedMsg: Message;

  @ForeignKey(() => Ticket) @Column({ type: DataType.INTEGER }) ticketId: number;
  @BelongsTo(() => Ticket, { onDelete: "CASCADE" }) ticket: Ticket;

  @ForeignKey(() => Contact) @Column({ type: DataType.INTEGER }) contactId: number;
  @BelongsTo(() => Contact) contact: Contact;

  @ForeignKey(() => User) @Column({ type: DataType.INTEGER }) userId: number;
  @BelongsTo(() => User) user: User;

  @ForeignKey(() => Queue) @Column({ type: DataType.INTEGER }) queueId: number;

  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;
}

export default Message;
