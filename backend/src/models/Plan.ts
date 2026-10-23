import { Table, Column, Model, DataType, HasMany } from "sequelize-typescript";
import Company from "./Company.js";

@Table({ tableName: "Plans" })
class Plan extends Model {
  @Column({ type: DataType.STRING, allowNull: false, unique: true })
  name: string;

  @Column({ type: DataType.INTEGER, defaultValue: 10 })
  users: number;

  @Column({ type: DataType.INTEGER, defaultValue: 10 })
  connections: number;

  @Column({ type: DataType.INTEGER, defaultValue: 10 })
  queues: number;

  @Column({ type: DataType.DECIMAL(10, 2), defaultValue: 0 })
  value: string;

  // monthly | bimonthly | quarterly | semester | yearly
  @Column({ type: DataType.STRING, defaultValue: "monthly" })
  recurrence: string;

  @Column({ type: DataType.BOOLEAN, defaultValue: false })
  trial: boolean;

  @Column({ type: DataType.INTEGER, defaultValue: 0 })
  trialDays: number;

  @Column({ type: DataType.BOOLEAN, defaultValue: true })
  isPublic: boolean;

  @Column({ type: DataType.BOOLEAN, defaultValue: true }) useWhatsapp: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: true }) useFacebook: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: true }) useInstagram: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: true }) useCampaigns: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: true }) useSchedules: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: true }) useInternalChat: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: true }) useExternalApi: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: true }) useKanban: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: true }) useOpenAi: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: true }) useIntegrations: boolean;

  @HasMany(() => Company)
  companies: Company[];
}

export default Plan;
