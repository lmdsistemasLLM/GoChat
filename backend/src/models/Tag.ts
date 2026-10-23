import { Table, Column, Model, DataType, ForeignKey, BelongsTo, BelongsToMany, HasMany } from "sequelize-typescript";
import Company from "./Company.js";
import Ticket from "./Ticket.js";
import TicketTag from "./TicketTag.js";
import Contact from "./Contact.js";
import ContactTag from "./ContactTag.js";

// Tag comum (kanban = 0) ou lane do Kanban (kanban = 1)
@Table({ tableName: "Tags" })
class Tag extends Model {
  @Column({ type: DataType.STRING, allowNull: false }) name: string;
  @Column({ type: DataType.STRING, defaultValue: "#A4CCCC" }) color: string;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) kanban: number;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) timeLane: number;
  @Column({ type: DataType.INTEGER }) nextLaneId: number;
  @Column({ type: DataType.TEXT }) greetingMessageLane: string;
  @Column({ type: DataType.INTEGER }) rollbackLaneId: number;
  @Column({ type: DataType.STRING }) mediaPath: string;
  @Column({ type: DataType.STRING }) mediaName: string;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) laneOrder: number;

  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;
  @BelongsTo(() => Company) company: Company;

  @BelongsToMany(() => Ticket, () => TicketTag) tickets: Ticket[];
  @BelongsToMany(() => Contact, () => ContactTag) contacts: Contact[];
  @HasMany(() => TicketTag) ticketTags: TicketTag[];
  @HasMany(() => ContactTag) contactTags: ContactTag[];
}

export default Tag;
