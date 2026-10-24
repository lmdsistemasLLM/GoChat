import { Table, Column, Model, DataType, ForeignKey, BelongsTo, HasMany } from "sequelize-typescript";
import Company from "./Company.js";
import ContactList from "./ContactList.js";
import Whatsapp from "./Whatsapp.js";
import User from "./User.js";
import Queue from "./Queue.js";
import CampaignShipping from "./CampaignShipping.js";

// status: INATIVA | PROGRAMADA | EM_ANDAMENTO | CANCELADA | FINALIZADA
@Table({ tableName: "Campaigns" })
class Campaign extends Model {
  @Column({ type: DataType.STRING, allowNull: false }) name: string;
  @Column({ type: DataType.STRING, defaultValue: "INATIVA" }) status: string;

  @Column({ type: DataType.TEXT }) message1: string;
  @Column({ type: DataType.TEXT }) message2: string;
  @Column({ type: DataType.TEXT }) message3: string;
  @Column({ type: DataType.TEXT }) message4: string;
  @Column({ type: DataType.TEXT }) message5: string;
  @Column({ type: DataType.TEXT }) confirmationMessage1: string;
  @Column({ type: DataType.TEXT }) confirmationMessage2: string;
  @Column({ type: DataType.TEXT }) confirmationMessage3: string;
  @Column({ type: DataType.TEXT }) confirmationMessage4: string;
  @Column({ type: DataType.TEXT }) confirmationMessage5: string;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) confirmation: boolean;

  @Column({ type: DataType.STRING }) mediaPath: string;
  @Column({ type: DataType.STRING }) mediaName: string;

  @Column({ type: DataType.DATE }) scheduledAt: Date;
  @Column({ type: DataType.DATE }) completedAt: Date;

  // Abrir ticket: enabled | disabled; status do ticket após o disparo: open | pending | closed
  @Column({ type: DataType.STRING, defaultValue: "disabled" }) openTicket: string;
  @Column({ type: DataType.STRING, defaultValue: "closed" }) statusTicket: string;

  // Recorrência (recurrenceSection)
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) isRecurring: boolean;
  @Column({ type: DataType.STRING }) recurrenceType: string; // minutes | days | weeks | months
  @Column({ type: DataType.INTEGER, defaultValue: 1 }) recurrenceInterval: number;
  @Column({ type: DataType.DATE }) recurrenceEndDate: Date;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) maxExecutions: number; // 0 = sem limite
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) executionCount: number;
  @Column({ type: DataType.DATE }) nextScheduledAt: Date;
  @Column({ type: DataType.STRING, defaultValue: "normal" }) nonBusinessDays: string; // normal | before | after

  @ForeignKey(() => ContactList) @Column({ type: DataType.INTEGER }) contactListId: number;
  @BelongsTo(() => ContactList) contactList: ContactList;

  // Público alternativo: contatos salvos com a tag
  @Column({ type: DataType.INTEGER }) tagListId: number;
  @Column({ type: DataType.INTEGER }) fileListId: number;

  @ForeignKey(() => Whatsapp) @Column({ type: DataType.INTEGER }) whatsappId: number;
  @BelongsTo(() => Whatsapp) whatsapp: Whatsapp;

  @ForeignKey(() => User) @Column({ type: DataType.INTEGER }) userId: number;
  @BelongsTo(() => User) user: User;

  @ForeignKey(() => Queue) @Column({ type: DataType.INTEGER }) queueId: number;
  @BelongsTo(() => Queue) queue: Queue;

  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;
  @BelongsTo(() => Company) company: Company;

  @HasMany(() => CampaignShipping, { onDelete: "CASCADE", hooks: true }) shipping: CampaignShipping[];
}

export default Campaign;
