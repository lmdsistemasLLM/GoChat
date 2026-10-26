import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Company from "./Company.js";
import FlowBuilder from "./FlowBuilder.js";
import Whatsapp from "./Whatsapp.js";

// Campanha de frase: quando o contato envia a frase, o fluxo é disparado
@Table({ tableName: "FlowCampaigns" })
class FlowCampaign extends Model {
  @Column({ type: DataType.STRING, allowNull: false })
  name: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  phrase: string;

  @Column({ type: DataType.BOOLEAN, defaultValue: true })
  status: boolean;

  @ForeignKey(() => FlowBuilder)
  @Column({ type: DataType.INTEGER })
  flowId: number;

  @BelongsTo(() => FlowBuilder, { onDelete: "CASCADE" })
  flow: FlowBuilder;

  @ForeignKey(() => Whatsapp)
  @Column({ type: DataType.INTEGER })
  whatsappId: number;

  @BelongsTo(() => Whatsapp)
  whatsapp: Whatsapp;

  @ForeignKey(() => Company)
  @Column({ type: DataType.INTEGER })
  companyId: number;

  @BelongsTo(() => Company)
  company: Company;
}

export default FlowCampaign;
