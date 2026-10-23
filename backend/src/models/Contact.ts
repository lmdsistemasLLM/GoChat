import {
  Table, Column, Model, DataType, ForeignKey, BelongsTo, HasMany, BelongsToMany
} from "sequelize-typescript";
import Company from "./Company.js";
import Whatsapp from "./Whatsapp.js";
import Ticket from "./Ticket.js";
import ContactCustomField from "./ContactCustomField.js";
import Tag from "./Tag.js";
import ContactTag from "./ContactTag.js";
import ContactWallet from "./ContactWallet.js";

@Table({ tableName: "Contacts", indexes: [{ unique: true, fields: ["number", "companyId"] }] })
class Contact extends Model {
  @Column({ type: DataType.STRING, allowNull: false })
  name: string;

  @Column({ type: DataType.STRING, allowNull: false })
  number: string;

  // jid completo do WhatsApp (ex.: 5511999999999@s.whatsapp.net ou id@lid)
  @Column({ type: DataType.STRING })
  remoteJid: string;

  @Column({ type: DataType.STRING, defaultValue: "" })
  email: string;

  @Column({ type: DataType.TEXT })
  profilePicUrl: string;

  @Column({ type: DataType.BOOLEAN, defaultValue: false })
  isGroup: boolean;

  @Column({ type: DataType.DATEONLY })
  birthday: string;

  @Column({ type: DataType.BOOLEAN, defaultValue: true })
  acceptAudioMessage: boolean;

  // false = bloqueado
  @Column({ type: DataType.BOOLEAN, defaultValue: true })
  active: boolean;

  @Column({ type: DataType.BOOLEAN, defaultValue: false })
  disableBot: boolean;

  @Column({ type: DataType.DATE })
  lgpdAcceptedAt: Date;

  @Column({ type: DataType.STRING, defaultValue: "whatsapp" })
  channel: string;

  @ForeignKey(() => Whatsapp)
  @Column({ type: DataType.INTEGER })
  whatsappId: number;

  @BelongsTo(() => Whatsapp)
  whatsapp: Whatsapp;

  @ForeignKey(() => Company)
  @Column({ type: DataType.INTEGER })
  companyId: number;

  @BelongsTo(() => Company)
  company: Company;

  @HasMany(() => Ticket)
  tickets: Ticket[];

  @HasMany(() => ContactCustomField)
  extraInfo: ContactCustomField[];

  @BelongsToMany(() => Tag, () => ContactTag)
  tags: Tag[];

  @HasMany(() => ContactWallet)
  contactWallets: ContactWallet[];
}

export default Contact;
