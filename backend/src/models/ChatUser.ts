import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Chat from "./Chat.js";
import User from "./User.js";

@Table({ tableName: "ChatUsers" })
class ChatUser extends Model {
  @ForeignKey(() => Chat) @Column({ type: DataType.INTEGER }) chatId: number;
  @BelongsTo(() => Chat, { onDelete: "CASCADE" }) chat: Chat;

  @ForeignKey(() => User) @Column({ type: DataType.INTEGER }) userId: number;
  @BelongsTo(() => User, { onDelete: "CASCADE" }) user: User;

  @Column({ type: DataType.INTEGER, defaultValue: 0 }) unreads: number;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) isAdmin: boolean;
}

export default ChatUser;
