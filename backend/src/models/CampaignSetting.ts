import { Table, Column, Model, DataType, ForeignKey } from "sequelize-typescript";
import Company from "./Company.js";

// key: messageInterval | longerIntervalAfter | greaterInterval | variables (JSON [{key, value}])
@Table({ tableName: "CampaignSettings", indexes: [{ unique: true, fields: ["key", "companyId"] }] })
class CampaignSetting extends Model {
  @Column({ type: DataType.STRING, allowNull: false }) key: string;
  @Column({ type: DataType.TEXT }) value: string;

  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;
}

export default CampaignSetting;
