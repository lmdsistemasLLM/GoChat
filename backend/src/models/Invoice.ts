import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Company from "./Company.js";

// status: open | paid | overdue | refunded
@Table({ tableName: "Invoices" })
class Invoice extends Model {
  @Column({ type: DataType.STRING }) detail: string;
  @Column({ type: DataType.STRING, defaultValue: "open" }) status: string;
  @Column({ type: DataType.DECIMAL(10, 2) }) value: string;
  @Column({ type: DataType.DATEONLY }) dueDate: string;
  @Column({ type: DataType.TEXT }) paymentLink: string;
  @Column({ type: DataType.STRING }) gateway: string;
  @Column({ type: DataType.INTEGER }) users: number;
  @Column({ type: DataType.INTEGER }) connections: number;
  @Column({ type: DataType.INTEGER }) queues: number;

  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;
  @BelongsTo(() => Company) company: Company;
}

export default Invoice;
