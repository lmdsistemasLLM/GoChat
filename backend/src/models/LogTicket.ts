import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Ticket from "./Ticket.js";
import User from "./User.js";
import Queue from "./Queue.js";

// type: create | chatBot | queue | open | access | transfered | receivedTransfer
//       pending | closed | reopen | redirect | clientClosed
@Table({ tableName: "LogTickets", updatedAt: false })
class LogTicket extends Model {
  @ForeignKey(() => Ticket) @Column({ type: DataType.INTEGER }) ticketId: number;
  @BelongsTo(() => Ticket, { onDelete: "CASCADE" }) ticket: Ticket;

  @ForeignKey(() => User) @Column({ type: DataType.INTEGER }) userId: number;
  @BelongsTo(() => User) user: User;

  @ForeignKey(() => Queue) @Column({ type: DataType.INTEGER }) queueId: number;
  @BelongsTo(() => Queue) queue: Queue;

  @Column({ type: DataType.STRING, allowNull: false }) type: string;
}

export default LogTicket;
