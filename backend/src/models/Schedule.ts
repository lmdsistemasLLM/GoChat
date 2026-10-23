import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Company from "./Company.js";
import Contact from "./Contact.js";
import Ticket from "./Ticket.js";
import User from "./User.js";
import Whatsapp from "./Whatsapp.js";
import Queue from "./Queue.js";

// status: PENDENTE | AGENDADA | ENVIADA | ERRO
@Table({ tableName: "Schedules" })
class Schedule extends Model {
  @Column({ type: DataType.TEXT, allowNull: false }) body: string;
  @Column({ type: DataType.DATE }) sendAt: Date;
  @Column({ type: DataType.DATE }) sentAt: Date;
  @Column({ type: DataType.STRING, defaultValue: "PENDENTE" }) status: string;
  @Column({ type: DataType.STRING }) mediaPath: string;
  @Column({ type: DataType.STRING }) mediaName: string;
  // Enviar Assinatura
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) assinar: boolean;
  @Column({ type: DataType.STRING, defaultValue: "closed" }) statusTicket: string;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) openTicket: boolean;

  // Recorrência (recurrenceSection)
  @Column({ type: DataType.STRING }) intervalUnit: string; // days | weeks | months | minutes
  @Column({ type: DataType.INTEGER, defaultValue: 1 }) intervalValue: number;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) repeatCount: number; // Enviar quantas vezes (0 = única)
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) repeatSent: number;
  // normal | before | after
  @Column({ type: DataType.STRING, defaultValue: "normal" }) nonBusinessDays: string;

  @ForeignKey(() => Contact) @Column({ type: DataType.INTEGER }) contactId: number;
  @BelongsTo(() => Contact, { onDelete: "CASCADE" }) contact: Contact;

  @ForeignKey(() => Ticket) @Column({ type: DataType.INTEGER }) ticketId: number;
  @BelongsTo(() => Ticket) ticket: Ticket;

  @ForeignKey(() => User) @Column({ type: DataType.INTEGER }) userId: number;
  @BelongsTo(() => User) user: User;

  @ForeignKey(() => Whatsapp) @Column({ type: DataType.INTEGER }) whatsappId: number;
  @BelongsTo(() => Whatsapp) whatsapp: Whatsapp;

  @ForeignKey(() => Queue) @Column({ type: DataType.INTEGER }) queueId: number;

  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;
}

export default Schedule;
