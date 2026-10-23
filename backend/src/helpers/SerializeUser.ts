import User from "../models/User.js";
import Queue from "../models/Queue.js";
import Company from "../models/Company.js";
import Plan from "../models/Plan.js";
import Whatsapp from "../models/Whatsapp.js";

export const userIncludes = [
  { model: Queue, as: "queues", attributes: ["id", "name", "color"], through: { attributes: [] } },
  { model: Whatsapp, as: "whatsapp", attributes: ["id", "name", "status"] },
  {
    model: Company,
    as: "company",
    attributes: ["id", "name", "dueDate", "status", "planId"],
    include: [{ model: Plan, as: "plan" }]
  }
];

export const findUserWithRelations = (id: number): Promise<User | null> =>
  User.findByPk(id, { include: userIncludes });

export const serializeUser = (user: User): Record<string, unknown> => {
  const json = user.toJSON() as Record<string, unknown>;
  delete json.passwordHash;
  delete json.tokenVersion;
  delete json.password;
  return json;
};
