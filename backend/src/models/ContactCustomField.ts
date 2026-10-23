import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Contact from "./Contact.js";

@Table({ tableName: "ContactCustomFields" })
class ContactCustomField extends Model {
  @Column({ type: DataType.STRING, allowNull: false })
  name: string;

  @Column({ type: DataType.TEXT })
  value: string;

  @ForeignKey(() => Contact)
  @Column({ type: DataType.INTEGER })
  contactId: number;

  @BelongsTo(() => Contact, { onDelete: "CASCADE" })
  contact: Contact;
}

export default ContactCustomField;
