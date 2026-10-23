import { Table, Column, Model, DataType, ForeignKey, BelongsTo, HasMany, BeforeCreate } from "sequelize-typescript";
import { v4 as uuidv4 } from "uuid";
import Company from "./Company.js";
import User from "./User.js";
import ChatUser from "./ChatUser.js";
import ChatMessage from "./ChatMessage.js";

// Chat interno entre usuários (conversa 1:1 ou grupo)
@Table({ tableName: "Chats" })
class Chat extends Model {
  @Column({ type: DataType.UUID }) uuid: string;
  @Column({ type: DataType.STRING, defaultValue: "" }) title: string;
  @Column({ type: DataType.TEXT }) description: string;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) isGroup: boolean;
  @Column({ type: DataType.STRING }) groupImage: string;
  @Column({ type: DataType.TEXT, defaultValue: "" }) lastMessage: string;

  @ForeignKey(() => User) @Column({ type: DataType.INTEGER }) ownerId: number;
  @BelongsTo(() => User) owner: User;

  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;

  @HasMany(() => ChatUser) users: ChatUser[];
  @HasMany(() => ChatMessage) messages: ChatMessage[];

  @BeforeCreate
  static setUuid(chat: Chat): void {
    if (!chat.uuid) chat.uuid = uuidv4();
  }
}

export default Chat;
