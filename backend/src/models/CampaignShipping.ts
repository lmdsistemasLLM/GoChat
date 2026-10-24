import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Campaign from "./Campaign.js";
import Contact from "./Contact.js";
import ContactListItem from "./ContactListItem.js";

// Um envio da campanha para um número (relatório: entregues / confirmações)
@Table({ tableName: "CampaignShipping", indexes: [{ unique: true, fields: ["campaignId", "number"] }] })
class CampaignShipping extends Model {
  @Column({ type: DataType.STRING, allowNull: false }) number: string;
  @Column({ type: DataType.TEXT }) message: string;
  @Column({ type: DataType.TEXT }) confirmationMessage: string;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) confirmation: boolean;
  @Column({ type: DataType.DATE }) confirmationRequestedAt: Date;
  @Column({ type: DataType.DATE }) confirmedAt: Date;
  @Column({ type: DataType.DATE }) deliveredAt: Date;
  @Column({ type: DataType.DATE }) failedAt: Date;
  @Column({ type: DataType.TEXT }) errorMessage: string;
  @Column({ type: DataType.STRING }) jobId: string;
  // Execução da campanha recorrente em que o envio foi feito
  @Column({ type: DataType.INTEGER, defaultValue: 1 }) execution: number;

  @ForeignKey(() => Campaign) @Column({ type: DataType.INTEGER }) campaignId: number;
  @BelongsTo(() => Campaign, { onDelete: "CASCADE" }) campaign: Campaign;

  @ForeignKey(() => Contact) @Column({ type: DataType.INTEGER }) contactId: number;
  @BelongsTo(() => Contact, { onDelete: "SET NULL" }) contact: Contact;

  @ForeignKey(() => ContactListItem) @Column({ type: DataType.INTEGER }) contactListItemId: number;
  @BelongsTo(() => ContactListItem, { onDelete: "SET NULL" }) contactListItem: ContactListItem;
}

export default CampaignShipping;
