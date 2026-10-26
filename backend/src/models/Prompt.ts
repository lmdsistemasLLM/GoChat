import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Company from "./Company.js";
import Queue from "./Queue.js";

// Talk.Ai — prompt de IA (OpenAI) vinculado a uma fila
@Table({ tableName: "Prompts" })
class Prompt extends Model {
  @Column({ type: DataType.STRING, allowNull: false })
  name: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  prompt: string;

  @Column({ type: DataType.TEXT, allowNull: false })
  apiKey: string;

  @Column({ type: DataType.STRING, defaultValue: "gpt-4o-mini" })
  model: string;

  @Column({ type: DataType.INTEGER, defaultValue: 100 })
  maxTokens: number;

  @Column({ type: DataType.FLOAT, defaultValue: 1 })
  temperature: number;

  @Column({ type: DataType.INTEGER, defaultValue: 10 })
  maxMessages: number;

  // Voz (resposta em áudio): "texto" = sem voz
  @Column({ type: DataType.STRING, defaultValue: "texto" }) voice: string;
  @Column({ type: DataType.STRING }) voiceKey: string;
  @Column({ type: DataType.STRING }) voiceRegion: string;

  @ForeignKey(() => Queue)
  @Column({ type: DataType.INTEGER })
  queueId: number;

  @BelongsTo(() => Queue)
  queue: Queue;

  @ForeignKey(() => Company)
  @Column({ type: DataType.INTEGER })
  companyId: number;

  @BelongsTo(() => Company)
  company: Company;
}

export default Prompt;
