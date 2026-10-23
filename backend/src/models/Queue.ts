import {
  Table, Column, Model, DataType, ForeignKey, BelongsTo, BelongsToMany, HasMany
} from "sequelize-typescript";
import Company from "./Company.js";
import User from "./User.js";
import UserQueue from "./UserQueue.js";
import Whatsapp from "./Whatsapp.js";
import WhatsappQueue from "./WhatsappQueue.js";
import QueueOption from "./QueueOption.js";

// Fila / setor
@Table({ tableName: "Queues", indexes: [{ unique: true, fields: ["color", "companyId"] }] })
class Queue extends Model {
  @Column({ type: DataType.STRING, allowNull: false })
  name: string;

  @Column({ type: DataType.STRING, allowNull: false })
  color: string;

  // Ordem da fila (Bot)
  @Column({ type: DataType.INTEGER, defaultValue: 0 })
  orderQueue: number;

  @Column({ type: DataType.TEXT }) greetingMessage: string;
  @Column({ type: DataType.TEXT }) complationMessage: string;
  @Column({ type: DataType.TEXT }) outOfHoursMessage: string;

  @Column({ type: DataType.JSONB, defaultValue: [] }) schedules: any[];

  @Column({ type: DataType.INTEGER }) integrationId: number;
  @Column({ type: DataType.INTEGER }) promptId: number;
  @Column({ type: DataType.INTEGER }) fileListId: number;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) closeTicket: boolean;

  // Rodízio
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) ativarRoteador: boolean;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) tempoRoteador: number;
  // RANDOM | BALANCED
  @Column({ type: DataType.STRING, defaultValue: "RANDOM" }) typeRandomMode: string;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) randomizeImmediate: boolean;

  @ForeignKey(() => Company)
  @Column({ type: DataType.INTEGER })
  companyId: number;

  @BelongsTo(() => Company)
  company: Company;

  @BelongsToMany(() => User, () => UserQueue)
  users: User[];

  @BelongsToMany(() => Whatsapp, () => WhatsappQueue)
  whatsapps: Whatsapp[];

  @HasMany(() => QueueOption)
  options: QueueOption[];
}

export default Queue;
