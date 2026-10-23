import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Ticket from "./Ticket.js";
import User from "./User.js";
import Company from "./Company.js";

// Nota NPS (0 a 10) dada pelo contato ao final do atendimento
@Table({ tableName: "UserRatings" })
class UserRating extends Model {
  @ForeignKey(() => Ticket) @Column({ type: DataType.INTEGER }) ticketId: number;
  @BelongsTo(() => Ticket, { onDelete: "CASCADE" }) ticket: Ticket;

  @ForeignKey(() => User) @Column({ type: DataType.INTEGER }) userId: number;
  @BelongsTo(() => User) user: User;

  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;

  @Column({ type: DataType.INTEGER }) rate: number;
}

export default UserRating;
