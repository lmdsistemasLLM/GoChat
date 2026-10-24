import "reflect-metadata";
import { Sequelize } from "sequelize-typescript";
import { env } from "../config/env.js";

import Company from "../models/Company.js";
import Plan from "../models/Plan.js";
import User from "../models/User.js";
import UserQueue from "../models/UserQueue.js";
import Whatsapp from "../models/Whatsapp.js";
import WhatsappQueue from "../models/WhatsappQueue.js";
import Queue from "../models/Queue.js";
import QueueOption from "../models/QueueOption.js";
import Contact from "../models/Contact.js";
import ContactCustomField from "../models/ContactCustomField.js";
import ContactWallet from "../models/ContactWallet.js";
import Ticket from "../models/Ticket.js";
import TicketTraking from "../models/TicketTraking.js";
import UserRating from "../models/UserRating.js";
import LogTicket from "../models/LogTicket.js";
import Message from "../models/Message.js";
import Tag from "../models/Tag.js";
import TicketTag from "../models/TicketTag.js";
import ContactTag from "../models/ContactTag.js";
import QuickMessage from "../models/QuickMessage.js";
import Setting from "../models/Setting.js";
import TicketFinalizationReason from "../models/TicketFinalizationReason.js";
import Schedule from "../models/Schedule.js";
import Chat from "../models/Chat.js";
import ChatUser from "../models/ChatUser.js";
import ChatMessage from "../models/ChatMessage.js";
import Announcement from "../models/Announcement.js";
import Invoice from "../models/Invoice.js";
import ContactList from "../models/ContactList.js";
import ContactListItem from "../models/ContactListItem.js";
import Campaign from "../models/Campaign.js";
import CampaignShipping from "../models/CampaignShipping.js";
import CampaignSetting from "../models/CampaignSetting.js";

const sequelize = new Sequelize({
  dialect: "postgres",
  host: env.db.host,
  port: env.db.port,
  username: env.db.user,
  password: env.db.pass,
  database: env.db.name,
  timezone: "-03:00",
  logging: false,
  pool: { max: 20, min: 1, idle: 10000 },
  define: { charset: "utf8mb4" }
});

sequelize.addModels([
  Company, Plan, User, UserQueue, Whatsapp, WhatsappQueue, Queue, QueueOption,
  Contact, ContactCustomField, ContactWallet, Ticket, TicketTraking, UserRating,
  LogTicket, Message, Tag, TicketTag, ContactTag, QuickMessage, Setting,
  TicketFinalizationReason, Schedule, Chat, ChatUser, ChatMessage, Announcement, Invoice,
  ContactList, ContactListItem, Campaign, CampaignShipping, CampaignSetting
]);

export default sequelize;
