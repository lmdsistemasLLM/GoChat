import { Table, Column, Model, DataType, ForeignKey } from "sequelize-typescript";
import User from "./User.js";
import Queue from "./Queue.js";

@Table({ tableName: "UserQueues" })
class UserQueue extends Model {
  @ForeignKey(() => User)
  @Column({ type: DataType.INTEGER, primaryKey: true })
  userId: number;

  @ForeignKey(() => Queue)
  @Column({ type: DataType.INTEGER, primaryKey: true })
  queueId: number;
}

export default UserQueue;
