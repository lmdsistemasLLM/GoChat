import { Table, Column, Model, DataType, ForeignKey } from "sequelize-typescript";
import Whatsapp from "./Whatsapp.js";
import Queue from "./Queue.js";

@Table({ tableName: "WhatsappQueues" })
class WhatsappQueue extends Model {
  @ForeignKey(() => Whatsapp)
  @Column({ type: DataType.INTEGER, primaryKey: true })
  whatsappId: number;

  @ForeignKey(() => Queue)
  @Column({ type: DataType.INTEGER, primaryKey: true })
  queueId: number;
}

export default WhatsappQueue;
