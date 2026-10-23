import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Company from "./Company.js";
import User from "./User.js";
import { env } from "../config/env.js";

@Table({ tableName: "QuickMessages" })
class QuickMessage extends Model {
  @Column({ type: DataType.STRING, allowNull: false }) shortcode: string;
  @Column({ type: DataType.TEXT }) message: string;

  @Column({
    type: DataType.STRING,
    get(this: QuickMessage) {
      const file = this.getDataValue("mediaPath");
      return file ? `${env.backendUrl}/public/company${this.getDataValue("companyId")}/${file}` : null;
    }
  })
  mediaPath: string;

  @Column({ type: DataType.STRING }) mediaName: string;
  // geral = Permitir editar (global); visao = Permitir visão
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) geral: boolean;
  @Column({ type: DataType.BOOLEAN, defaultValue: true }) visao: boolean;

  @ForeignKey(() => User) @Column({ type: DataType.INTEGER }) userId: number;
  @BelongsTo(() => User) user: User;

  @ForeignKey(() => Company) @Column({ type: DataType.INTEGER }) companyId: number;
}

export default QuickMessage;
