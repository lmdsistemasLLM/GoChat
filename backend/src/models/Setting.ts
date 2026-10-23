import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Company from "./Company.js";

@Table({ tableName: "Settings", indexes: [{ unique: true, fields: ["key", "companyId"] }] })
class Setting extends Model {
  @Column({ type: DataType.STRING, allowNull: false }) key: string;
  @Column({ type: DataType.TEXT }) value: string;

  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;
  @BelongsTo(() => Company) company: Company;
}

export default Setting;
