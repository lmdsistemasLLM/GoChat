import { Table, Column, Model, DataType, ForeignKey, BelongsTo, HasMany } from "sequelize-typescript";
import Company from "./Company.js";
import ContactListItem from "./ContactListItem.js";

// Lista de contatos usada como público das campanhas
@Table({ tableName: "ContactLists" })
class ContactList extends Model {
  @Column({ type: DataType.STRING, allowNull: false }) name: string;

  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;
  @BelongsTo(() => Company) company: Company;

  @HasMany(() => ContactListItem, { onDelete: "CASCADE", hooks: true }) contacts: ContactListItem[];
}

export default ContactList;
