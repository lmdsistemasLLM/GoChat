import { Table, Column, Model, DataType, ForeignKey, BelongsTo, HasMany } from "sequelize-typescript";
import Queue from "./Queue.js";

// Árvore de opções do chatbot de uma fila.
// optionType: text | attendent | queue | integration | file
@Table({ tableName: "QueueOptions" })
class QueueOption extends Model {
  @Column({ type: DataType.STRING, allowNull: false })
  title: string;

  // Número digitado pelo contato para escolher esta opção
  @Column({ type: DataType.STRING })
  option: string;

  @Column({ type: DataType.TEXT })
  message: string;

  @Column({ type: DataType.STRING, defaultValue: "text" })
  optionType: string;

  @ForeignKey(() => Queue)
  @Column({ type: DataType.INTEGER })
  queueId: number;

  @BelongsTo(() => Queue)
  queue: Queue;

  @ForeignKey(() => QueueOption)
  @Column({ type: DataType.INTEGER })
  parentId: number;

  @BelongsTo(() => QueueOption, { foreignKey: "parentId", as: "parent" })
  parent: QueueOption;

  @HasMany(() => QueueOption, { foreignKey: "parentId", as: "children" })
  children: QueueOption[];

  @Column({ type: DataType.INTEGER }) forwardQueueId: number;
  @Column({ type: DataType.INTEGER }) forwardUserId: number;
  @Column({ type: DataType.INTEGER }) integrationId: number;
  @Column({ type: DataType.INTEGER }) fileListId: number;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) exitChatbot: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) closeTicket: boolean;
}

export default QueueOption;
