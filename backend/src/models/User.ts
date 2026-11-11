import {
  Table, Column, Model, DataType, ForeignKey, BelongsTo, BelongsToMany, BeforeSave, DefaultScope
} from "sequelize-typescript";
import bcrypt from "bcryptjs";
import Company from "./Company.js";
import Whatsapp from "./Whatsapp.js";
import Queue from "./Queue.js";
import UserQueue from "./UserQueue.js";

const enabled = { type: DataType.STRING, defaultValue: "enabled" } as const;
const disabled = { type: DataType.STRING, defaultValue: "disabled" } as const;

@DefaultScope(() => ({ attributes: { exclude: ["passwordHash", "tokenVersion"] } }))
@Table({ tableName: "Users" })
class User extends Model {
  @Column({ type: DataType.STRING, allowNull: false })
  name: string;

  @Column({ type: DataType.STRING, allowNull: false, unique: true })
  email: string;

  @Column({ type: DataType.VIRTUAL })
  password: string;

  @Column({ type: DataType.STRING })
  passwordHash: string;

  @Column({ type: DataType.INTEGER, defaultValue: 0 })
  tokenVersion: number;

  // admin | user | supervisor
  @Column({ type: DataType.STRING, defaultValue: "admin" })
  profile: string;

  @Column({ type: DataType.BOOLEAN, defaultValue: false })
  super: boolean;

  @Column({ type: DataType.BOOLEAN, defaultValue: false })
  online: boolean;

  @Column({ type: DataType.STRING })
  profileImage: string;

  @ForeignKey(() => Company)
  @Column({ type: DataType.INTEGER })
  companyId: number;

  @BelongsTo(() => Company)
  company: Company;

  // Conexão Padrão
  @ForeignKey(() => Whatsapp)
  @Column({ type: DataType.INTEGER })
  whatsappId: number;

  @BelongsTo(() => Whatsapp)
  whatsapp: Whatsapp;

  @BelongsToMany(() => Queue, () => UserQueue)
  queues: Queue[];

  @Column({ type: DataType.STRING, defaultValue: "00:00" }) startWork: string;
  @Column({ type: DataType.STRING, defaultValue: "23:59" }) endWork: string;
  @Column({ type: DataType.TEXT }) farewellMessage: string;

  // Permissões (valores "enabled"/"disabled", como nos selects do userModal)
  @Column(disabled) allTicket: string;
  @Column({ type: DataType.BOOLEAN, defaultValue: false }) allowGroup: boolean;
  @Column(disabled) allHistoric: string;
  @Column(disabled) allUserChat: string;
  @Column(enabled) userClosePendingTicket: string;
  @Column(enabled) allowSeeMessagesInPendingTickets: string;
  @Column(enabled) showReturnQueueButton: string;
  @Column(enabled) showTransferTicketButton: string;
  @Column(disabled) showDashboard: string;
  @Column(disabled) allowRealTime: string;
  @Column(disabled) allowConnections: string;
  @Column(enabled) showContacts: string;
  @Column(disabled) showCampaign: string;
  @Column(disabled) showFlow: string;

  // Preferências
  @Column({ type: DataType.STRING, defaultValue: "light" }) defaultTheme: string;
  @Column({ type: DataType.STRING, defaultValue: "open" }) defaultMenu: string;

  // LGPD: quando o usuário aceitou a Política de Privacidade (cadastro)
  @Column({ type: DataType.DATE }) privacyAcceptedAt: Date;

  // Tour de boas-vindas: vazio = mostrar no próximo acesso (vale por usuário, em qualquer computador)
  @Column({ type: DataType.DATE }) tourCompletedAt: Date;

  @BeforeSave
  static async hashPassword(instance: User): Promise<void> {
    if (instance.password) {
      instance.passwordHash = await bcrypt.hash(instance.password, 12);
      // Troca de senha derruba as outras sessões (refresh tokens antigos deixam de valer)
      if (!instance.isNewRecord) {
        const current = await User.unscoped().findByPk(instance.id, { attributes: ["tokenVersion"] });
        instance.tokenVersion = (current?.tokenVersion ?? 0) + 1;
      }
    }
  }

  public checkPassword(password: string): Promise<boolean> {
    return bcrypt.compare(password, this.getDataValue("passwordHash"));
  }
}

export default User;
