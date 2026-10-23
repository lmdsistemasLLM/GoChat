import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Contact from "./Contact.js";
import User from "./User.js";
import Queue from "./Queue.js";
import Company from "./Company.js";

// Carteira: contato vinculado a um atendente fixo (e fila)
@Table({ tableName: "ContactWallets" })
class ContactWallet extends Model {
  @ForeignKey(() => Contact)
  @Column({ type: DataType.INTEGER })
  contactId: number;

  @BelongsTo(() => Contact, { onDelete: "CASCADE" })
  contact: Contact;

  @ForeignKey(() => User)
  @Column({ type: DataType.INTEGER })
  walletId: number;

  @BelongsTo(() => User, { foreignKey: "walletId", onDelete: "CASCADE" })
  wallet: User;

  @ForeignKey(() => Queue)
  @Column({ type: DataType.INTEGER })
  queueId: number;

  @BelongsTo(() => Queue)
  queue: Queue;

  @ForeignKey(() => Company)
  @Column({ type: DataType.INTEGER })
  companyId: number;
}

export default ContactWallet;
