import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Ticket from "./Ticket.js";
import User from "./User.js";
import Whatsapp from "./Whatsapp.js";
import Queue from "./Queue.js";
import Company from "./Company.js";

// Métricas de tempo de um ciclo de atendimento (T.M. de espera / atendimento, NPS)
@Table({ tableName: "TicketTraking" })
class TicketTraking extends Model {
  @ForeignKey(() => Ticket)
  @Column({ type: DataType.INTEGER })
  ticketId: number;

  @BelongsTo(() => Ticket, { onDelete: "CASCADE" })
  ticket: Ticket;

  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;

  @ForeignKey(() => Whatsapp) @Column({ type: DataType.INTEGER }) whatsappId: number;

  @ForeignKey(() => User) @Column({ type: DataType.INTEGER }) userId: number;
  @BelongsTo(() => User) user: User;

  @ForeignKey(() => Queue) @Column({ type: DataType.INTEGER }) queueId: number;

  @Column({ type: DataType.DATE }) queuedAt: Date;
  @Column({ type: DataType.DATE }) startedAt: Date;
  @Column({ type: DataType.DATE }) finishedAt: Date;
  @Column({ type: DataType.DATE }) chatbotAt: Date;
  @Column({ type: DataType.DATE }) ratingAt: Date;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) rated: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) expired: boolean;
}

export default TicketTraking;
