import { Table, Column, Model, DataType, ForeignKey } from "sequelize-typescript";
import Company from "./Company.js";

// Motivos de finalização (aba MOTIVOS em /settings)
@Table({ tableName: "TicketFinalizationReasons" })
class TicketFinalizationReason extends Model {
  @Column({ type: DataType.STRING, allowNull: false }) name: string;
  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;
}

export default TicketFinalizationReason;
