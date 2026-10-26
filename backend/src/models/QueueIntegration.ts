import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Company from "./Company.js";

// Integração de fila/conexão (queueIntegration).
// type: chatbot | flowbuilder | openai | dialogflow | n8n | webhook | typebot
@Table({ tableName: "QueueIntegrations" })
class QueueIntegration extends Model {
  @Column({ type: DataType.STRING, allowNull: false })
  type: string;

  @Column({ type: DataType.STRING, allowNull: false })
  name: string;

  // Dialogflow: projeto, idioma e credencial (JSON da conta de serviço)
  @Column({ type: DataType.STRING }) projectName: string;
  @Column({ type: DataType.STRING, defaultValue: "pt-BR" }) language: string;
  @Column({ type: DataType.TEXT }) jsonContent: string;

  // Flowbuilder: fluxo executado pela integração
  @Column({ type: DataType.INTEGER }) flowId: number;

  // OpenAI: prompt (Talk.Ai) usado nas respostas
  @Column({ type: DataType.INTEGER }) promptId: number;

  // n8n / webhook: URL chamada a cada mensagem. Typebot: URL base do viewer
  @Column({ type: DataType.TEXT }) urlN8N: string;

  // Typebot
  @Column({ type: DataType.STRING }) typebotSlug: string;
  @Column({ type: DataType.INTEGER, defaultValue: 0 }) typebotExpires: number;
  @Column({ type: DataType.STRING }) typebotKeywordFinish: string;
  @Column({ type: DataType.STRING }) typebotKeywordRestart: string;
  @Column({ type: DataType.TEXT }) typebotRestartMessage: string;
  @Column({ type: DataType.TEXT }) typebotUnknownMessage: string;
  @Column({ type: DataType.INTEGER, defaultValue: 1000 }) typebotDelayMessage: number;

  @ForeignKey(() => Company)
  @Column({ type: DataType.INTEGER })
  companyId: number;

  @BelongsTo(() => Company)
  company: Company;
}

export default QueueIntegration;
