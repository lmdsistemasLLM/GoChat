import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Company from "./Company.js";

// Informativos do super admin para as empresas. priority: 1 alta, 2 média, 3 baixa
@Table({ tableName: "Announcements" })
class Announcement extends Model {
  @Column({ type: DataType.INTEGER, defaultValue: 3 }) priority: number;
  @Column({ type: DataType.STRING, allowNull: false }) title: string;
  @Column({ type: DataType.TEXT, allowNull: false }) text: string;
  @Column({ type: DataType.STRING }) mediaPath: string;
  @Column({ type: DataType.STRING }) mediaName: string;
  @Column({ type: DataType.BOOLEAN, defaultValue: true }) status: boolean;

  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;
  @BelongsTo(() => Company) company: Company;
}

export default Announcement;
