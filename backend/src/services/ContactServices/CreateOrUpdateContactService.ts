import Contact from "../../models/Contact.js";
import { emitToCompany } from "../../libs/socket.js";

interface Request {
  name: string;
  number: string;
  remoteJid?: string;
  isGroup?: boolean;
  email?: string;
  profilePicUrl?: string;
  companyId: number;
  whatsappId?: number;
  channel?: string;
}

// Usado pelo listener do WhatsApp: cria o contato no primeiro contato ou atualiza foto/nome
const CreateOrUpdateContactService = async (data: Request): Promise<Contact> => {
  const { number, companyId } = data;
  let contact = await Contact.findOne({ where: { number, companyId } });

  if (contact) {
    const changes: Partial<Contact> = {};
    if (data.profilePicUrl && data.profilePicUrl !== contact.profilePicUrl) changes.profilePicUrl = data.profilePicUrl;
    if (data.remoteJid && data.remoteJid !== contact.remoteJid) changes.remoteJid = data.remoteJid;
    // Mantém nome editado pelo atendente; só substitui quando o nome ainda é o número
    if (data.name && contact.name === contact.number && data.name !== contact.number) changes.name = data.name;
    if (!contact.whatsappId && data.whatsappId) changes.whatsappId = data.whatsappId;
    if (Object.keys(changes).length) {
      await contact.update(changes);
      emitToCompany(companyId, `company-${companyId}-contact`, { action: "update", contact });
    }
    return contact;
  }

  contact = await Contact.create({
    name: data.name || number,
    number,
    remoteJid: data.remoteJid,
    isGroup: Boolean(data.isGroup),
    email: data.email ?? "",
    profilePicUrl: data.profilePicUrl,
    companyId,
    whatsappId: data.whatsappId,
    channel: data.channel ?? "whatsapp"
  });
  emitToCompany(companyId, `company-${companyId}-contact`, { action: "create", contact });
  return contact;
};

export default CreateOrUpdateContactService;
