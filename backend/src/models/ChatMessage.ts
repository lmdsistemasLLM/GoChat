import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Chat from "./Chat.js";
import User from "./User.js";

@Table({ tableName: "ChatMessages" })
class ChatMessage extends Model {
  @ForeignKey(() => Chat) @Column({ type: DataType.INTEGER }) chatId: number;
  @BelongsTo(() => Chat, { onDelete: "CASCADE" }) chat: Chat;

  @ForeignKey(() => User) @Column({ type: DataType.INTEGER }) senderId: number;
  @BelongsTo(() => User) sender: User;

  @Column({ type: DataType.TEXT, defaultValue: "" }) message: string;

  @Column({
    type: DataType.STRING,
    get(this: ChatMessage) {
      const file = this.getDataValue("mediaPath");
      return file ? `/public/${file}` : null;
    }
  })
  mediaPath: string;

  @Column({ type: DataType.STRING }) mediaName: string;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) isDeleted: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) isEdited: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) isForwarded: boolean;

  @ForeignKey(() => ChatMessage) @Column({ type: DataType.INTEGER }) replyToId: number;
  @BelongsTo(() => ChatMessage, "replyToId") replyTo: ChatMessage;
}

export default ChatMessage;
