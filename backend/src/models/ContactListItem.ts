import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Company from "./Company.js";
import ContactList from "./ContactList.js";

@Table({ tableName: "ContactListItems", indexes: [{ unique: true, fields: ["number", "contactListId"] }] })
class ContactListItem extends Model {
  @Column({ type: DataType.STRING, allowNull: false }) name: string;
  @Column({ type: DataType.STRING, allowNull: false }) number: string;
  @Column({ type: DataType.STRING, defaultValue: "" }) email: string;
  // Número verificado no WhatsApp (sem conexão ativa para checar, assume válido)
  @Column({ type: DataType.BOOLEAN, defaultValue: true }) isWhatsappValid: boolean;

  @ForeignKey(() => ContactList) @Column({ type: DataType.INTEGER }) contactListId: number;
  @BelongsTo(() => ContactList, { onDelete: "CASCADE" }) contactList: ContactList;

  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;
}

export default ContactListItem;
