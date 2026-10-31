import { Table, Column, Model, DataType, ForeignKey, BelongsTo, HasMany } from "sequelize-typescript";
import Plan from "./Plan.js";
import User from "./User.js";
import Setting from "./Setting.js";

@Table({ tableName: "Companies" })
class Company extends Model {
  @Column({ type: DataType.STRING, allowNull: false })
  name: string;

  @Column({ type: DataType.STRING })
  email: string;

  @Column({ type: DataType.STRING })
  phone: string;

  // CNPJ/CPF
  @Column({ type: DataType.STRING })
  document: string;

  @ForeignKey(() => Plan)
  @Column({ type: DataType.INTEGER })
  planId: number;

  @BelongsTo(() => Plan)
  plan: Plan;

  @Column({ type: DataType.BOOLEAN, defaultValue: true })
  status: boolean;

  @Column({ type: DataType.DATEONLY })
  dueDate: string;

  @Column({ type: DataType.STRING, defaultValue: "monthly" })
  recurrence: string;

  @Column({ type: DataType.DATE })
  lastLogin: Date;

  @Column({ type: DataType.STRING })
  folderSize: string;

  @Column({ type: DataType.INTEGER, defaultValue: 0 })
  totalFiles: number;

  @Column({ type: DataType.DATE })
  lastUpdate: Date;

  // Aprovação de cadastros feitos pela tela pública: pending (novo cadastro) | approved | rejected.
  // Empresas existentes e as criadas pelo super admin já entram aprovadas.
  @Column({ type: DataType.STRING, allowNull: false, defaultValue: "approved" })
  approvalStatus: string;

  @Column({ type: DataType.DATE })
  approvalAt: Date;

  @Column({ type: DataType.INTEGER })
  approvalBy: number;

  @HasMany(() => User)
  users: User[];

  @HasMany(() => Setting)
  settings: Setting[];
}

export default Company;
