import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Ticket from "./Ticket.js";
import Tag from "./Tag.js";

@Table({ tableName: "TicketTags" })
class TicketTag extends Model {
  @ForeignKey(() => Ticket) @Column({ type: DataType.INTEGER, primaryKey: true }) ticketId: number;
  @ForeignKey(() => Tag) @Column({ type: DataType.INTEGER, primaryKey: true }) tagId: number;
  @BelongsTo(() => Ticket, { onDelete: "CASCADE" }) ticket: Ticket;
  @BelongsTo(() => Tag, { onDelete: "CASCADE" }) tag: Tag;
}

export default TicketTag;
