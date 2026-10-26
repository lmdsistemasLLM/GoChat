import { Table, Column, Model, DataType, ForeignKey, BelongsTo } from "sequelize-typescript";
import Company from "./Company.js";
import User from "./User.js";

export interface FlowNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: Record<string, any>;
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
}

// Fluxo do Flow Builder (React Flow): { nodes, connections }
@Table({ tableName: "FlowBuilders" })
class FlowBuilder extends Model {
  @Column({ type: DataType.STRING, allowNull: false })
  name: string;

  @Column({ type: DataType.BOOLEAN, defaultValue: true })
  active: boolean;

  @Column({ type: DataType.JSONB, defaultValue: { nodes: [], connections: [] } })
  flow: { nodes: FlowNode[]; connections: FlowEdge[] };

  @ForeignKey(() => User)
  @Column({ type: DataType.INTEGER })
  userId: number;

  @BelongsTo(() => User)
  user: User;

  @ForeignKey(() => Company)
  @Column({ type: DataType.INTEGER })
  companyId: number;

  @BelongsTo(() => Company)
  company: Company;
}

export default FlowBuilder;
