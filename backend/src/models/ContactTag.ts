import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Contact from "./Contact.js";
import Tag from "./Tag.js";

@Table({ tableName: "ContactTags" })
class ContactTag extends Model {
  @ForeignKey(() => Contact) @Column({ type: DataType.INTEGER, primaryKey: true }) contactId: number;
  @ForeignKey(() => Tag) @Column({ type: DataType.INTEGER, primaryKey: true }) tagId: number;
  @BelongsTo(() => Contact, { onDelete: "CASCADE" }) contact: Contact;
  @BelongsTo(() => Tag, { onDelete: "CASCADE" }) tag: Tag;
}

export default ContactTag;
