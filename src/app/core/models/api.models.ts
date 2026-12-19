export interface PageMeta { page: number; pageSize: number; total: number; totalPages: number }
export interface Paginated<T> { data: T[]; meta: PageMeta }
export interface ListParams { page?: number; pageSize?: number; search?: string; [key: string]: string | number | boolean | undefined }
export interface ApiErrorBody { error: { code: string; message: string; details?: { field: string; message: string }[] } }
export type Status = 'active' | 'inactive';

// ---------- Equipa ----------
export type GestaoRole = 'admin' | 'operator';
export type Permission =
  | 'dashboard.view' | 'activities.view' | 'buildings.view'
  | 'users.view' | 'users.manage' | 'credits.adjust'
  | 'companies.view' | 'companies.manage' | 'companies.delete'
  | 'packages.view' | 'packages.manage'
  | 'banks.view' | 'banks.manage'
  | 'purchases.view' | 'purchases.create' | 'purchases.validate'
  | 'itineraries.view' | 'itineraries.manage'
  | 'complaints.view' | 'complaints.manage' | 'complaints.delete'
  | 'suggestions.view' | 'suggestions.review'
  | 'rectifications.view' | 'rectifications.review';

/** Membro da equipa com sessão iniciada (a API envia as permissões do papel). */
export interface Admin {
  id: string;
  name: string;
  email: string;
  gestaoRole: GestaoRole;
  status: Status;
  permissions: Permission[];
}

// ---------- Utilizadores ----------
export type AppUserKind = 'driver' | 'courier' | 'pedestrian';
export type Bond = 'individual' | 'company';
export type Regularity = 'frequent' | 'occasional' | 'constant';
export type BondStatus = 'accepted' | 'pending' | 'rejected';

/** Utilizador da app: Motorista, Entregador ou Pião. */
export interface AppUser {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  kind: AppUserKind;
  bond: Bond;
  regularity: Regularity;
  companyId: string | null;
  companyName: string | null;
  bondStatus: BondStatus | null;
  vehiclePlate: string | null;
  status: Status;
  credits: number;
  firebaseUid: string | null;
  source: 'backoffice' | 'app';
  /** De onde vieram os créditos próprios (soma dos movimentos por motivo). */
  creditsByOrigin: CreditsByOrigin;
  sponsorship: AppUserSponsorship;
  createdAt: string;
  updatedAt: string;
  /** Última vez que usou a app (null: ainda não usou ou sem registo). */
  lastSeenAt: string | null;
  /** Plano de um pacote periódico (itinerários sem gastar créditos até endsAt); null se nunca comprou um. */
  periodicPlan: PeriodicPlan | null;
}

/** Pacotes periódicos: itinerários ilimitados durante o período, a contar da aprovação da compra. */
export type Period = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual';
export type PackageType = 'credits' | 'periodic';
export interface PeriodicPlan {
  packageName: string;
  period: Period;
  /** Início do período contínuo actual (compras seguidas prolongam-no). */
  startsAt: string;
  endsAt: string;
  purchaseId: string;
}
export interface CreditsByOrigin {
  packages: number;
  sponsorship: number;
  bonus: number;
  refunds: number;
  /** Ajustes da equipa (podem ser negativos). */
  adjustments: number;
  /** Usados em itinerários (negativo). */
  used: number;
}
export interface AppUserSponsorship {
  /** Código que a conta partilha. */
  code: string | null;
  /** Quem patrocinou esta conta. */
  sponsoredById: string | null;
  sponsoredByName: string | null;
  /** Quando os créditos de patrocínio foram dados (primeira compra aprovada); null: à espera. */
  rewardedAt: string | null;
  /** Contas registadas com o código desta conta. */
  sponsoredCount: number;
}
/** IVA dos pacotes (Definições): o preço de cada pacote é sem IVA e o cliente paga o total. */
export interface VatSettings {
  /** Taxa em % (0: sem IVA). */
  rate: number;
  updatedAt: string | null;
  updatedByName: string | null;
}
/** Preço sem IVA, IVA e total a pagar (com o IVA em vigor, ou o da altura da compra). */
export interface PriceBreakdown { price: number; vatRate: number; vatAmount: number; total: number }
/** Créditos de patrocínio, dados às duas contas quando a primeira compra de quem foi patrocinado é aprovada. */
export interface SponsorshipSettings {
  sponsorCredits: number;
  sponsoredCredits: number;
  updatedAt: string | null;
  updatedByName: string | null;
}
export interface AppUserPayload {
  name: string;
  email: string | null;
  phone: string;
  kind: AppUserKind;
  regularity: Regularity;
  vehiclePlate: string | null;
  bond: Bond;
  companyId: string | null;
  bondStatus: BondStatus | null;
}

// ---------- Empresas ----------
export type CompanyType = 'transport' | 'delivery';
export type CompanyStatus = 'pending' | 'active' | 'suspended';
export interface Company {
  id: string;
  name: string;
  phone: string;
  nif: string;
  address: string;
  type: CompanyType;
  accountStatus: CompanyStatus;
  credits: number;
  ownerUserId: string;
  ownerName: string;
  collaborators: { accepted: number; pending: number; rejected: number };
  /** Plano periódico: os itinerários dos colaboradores não gastam créditos até endsAt. */
  periodicPlan: PeriodicPlan | null;
  createdAt: string;
  updatedAt: string;
}
export interface CompanyPayload { name: string; phone: string; nif: string; address: string; type: CompanyType; accountStatus: CompanyStatus }

export interface CreditTransaction {
  id: string;
  userId: string | null;
  companyId: string | null;
  delta: number;
  balanceAfter: number;
  reason: 'purchase' | 'itinerary' | 'refund' | 'adjustment' | 'bonus';
  refId: string | null;
  note: string | null;
  byName: string;
  createdAt: string;
}

// ---------- Pacotes ----------
export interface Package {
  id: string;
  name: string;
  description: string | null;
  type: PackageType;
  /** Só nos periódicos. */
  period: Period | null;
  /** Itinerários incluídos (0 nos periódicos). */
  credits: number;
  /** Preço sem IVA. */
  price: number;
  /** IVA em vigor (Definições). */
  vatRate: number;
  vatAmount: number;
  /** O que a app cobra: preço + IVA. */
  total: number;
  active: boolean;
  purchaseCount: number;
  createdAt: string;
  updatedAt: string;
}
export interface PackagePayload { name: string; description: string | null; type: PackageType; period: Period | null; credits: number; price: number; active: boolean }

// ---------- Bancos ----------
/** Conta bancária que recebe os pagamentos dos pacotes (as activas aparecem na app). */
export interface Bank {
  id: string;
  name: string;
  accountHolder: string;
  accountNumber: string;
  /** Sem espaços e em maiúsculas. */
  iban: string;
  swift: string | null;
  notes: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface BankPayload { name: string; accountHolder: string; accountNumber: string; iban: string; swift: string | null; notes: string | null; active: boolean }

// ---------- Compras ----------
export type PurchaseStatus = 'awaiting_proof' | 'pending_validation' | 'approved' | 'rejected' | 'cancelled';
export interface ProofFile {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedBy: 'user' | 'team';
  uploadedByName: string;
  uploadedAt: string;
}
export interface Purchase {
  id: string;
  userId: string;
  userName: string;
  companyId: string | null;
  companyName: string | null;
  packageId: string;
  /** Cópia do pacote e do IVA da altura da compra (total: o valor pago). */
  package: { name: string; credits: number; type: PackageType; period: Period | null } & PriceBreakdown;
  /** Pacote periódico aprovado: o período que esta compra deu. */
  planPeriod: { startsAt: string; endsAt: string } | null;
  status: PurchaseStatus;
  proofs: ProofFile[];
  rejectionReason: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  source: 'backoffice' | 'app';
  history: { type: 'created' | 'proof_uploaded' | 'approved' | 'rejected' | 'cancelled'; at: string; byName: string; note: string | null }[];
  /** Validação automática do último comprovativo (PDF com assinatura da EMIS). */
  autoValidation?: {
    /** Comprovativo a que o resultado diz respeito. */
    proofId: string;
    status: 'checking' | 'approved' | 'rejected' | 'manual';
    verdict: string | null;
    reasons: string[];
    reference: string | null;
    amount: number | null;
    destinationIban: string | null;
    paidAt: string | null;
    /** Resposta completa do check-comprovativo, tal como veio. */
    response?: Record<string, unknown> | null;
    checkedAt: string;
    attempts?: number;
  } | null;
  createdAt: string;
  updatedAt: string;
}

// ---------- Itinerários ----------
export type ItineraryStatus = 'planned' | 'in_progress' | 'completed' | 'cancelled';
export interface ItineraryStop {
  buildingId: string;
  name: string;
  blockCode: string;
  latitude: number;
  longitude: number;
  arrivedAt: string | null;
}
export interface Itinerary {
  id: string;
  name: string;
  userId: string;
  userName: string;
  companyId: string | null;
  companyName: string | null;
  chargedTo: 'user' | 'company';
  status: ItineraryStatus;
  stops: ItineraryStop[];
  scheduledFor: string | null;
  notes: string | null;
  source: 'backoffice' | 'app' | 'company';
  createdByName: string;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  creditRefunded: boolean;
  /** Créditos gastos (0 se o crédito foi devolvido). */
  /** Feito com um plano periódico activo: não gastou crédito. */
  coveredByPlan: boolean;
  creditsUsed: number;
  /** Só nas rotas calculadas na app. */
  trip: { mode: string | null; distanceMeters: number | null; durationSeconds: number | null } | null;
  createdAt: string;
  updatedAt: string;
}
export interface ItineraryPayload { name: string; userId?: string; stops: string[]; scheduledFor: string | null; notes: string | null }

export interface BuildingRef {
  id: string;
  name: string;
  blockId: string;
  blockCode: string;
  latitude: number | null;
  longitude: number | null;
  floors: number | null;
  storeCount: number;
}
export interface BlockRef { id: string; code: string; name: string }

// ---------- Dashboard e actividades ----------
export interface Dashboard {
  users: { total: number; active: number; withCredits: number; creditsAvailable: number; byKind: Record<AppUserKind, number>; pendingBonds: number };
  companies: { total: number; pending: number; active: number; creditsAvailable: number };
  packages: { active: number };
  /** revenue: valor recebido (com IVA); vatCollected: IVA incluído nesse valor. */
  purchases: { awaitingProof: number; pendingValidation: number; approved: number; revenue: number; vatCollected: number; creditsSold: number; approvedThisMonth: number };
  itineraries: Record<ItineraryStatus, number>;
  pendingValidation: Purchase[];
  recentItineraries: Itinerary[];
  feedback: { complaints: Record<ComplaintStatus, number>; suggestionsPending: number; rectificationsPending: number };
}

// ---------- Reclamações, sugestões e retificações ----------
export type ComplaintCategory = 'package' | 'itinerary' | 'other';
export type ComplaintStatus = 'open' | 'in_review' | 'resolved' | 'dismissed';
export interface Complaint {
  id: string;
  userId: string;
  userName: string;
  category: ComplaintCategory;
  subject: string;
  description: string;
  purchaseId: string | null;
  itineraryId: string | null;
  status: ComplaintStatus;
  response: string | null;
  respondedByName: string | null;
  respondedAt: string | null;
  source: 'app' | 'backoffice';
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}
export interface ComplaintPayload {
  userId?: string;
  category: ComplaintCategory;
  subject: string;
  description: string;
  purchaseId: string | null;
  itineraryId: string | null;
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected';
export interface Suggestion {
  id: string;
  userId: string;
  userName: string;
  title: string;
  description: string;
  status: ReviewStatus;
  response: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface BuildingValues { latitude: number | null; longitude: number | null; floors: number | null }
export interface Rectification {
  id: string;
  userId: string;
  userName: string;
  buildingId: string;
  building: BuildingValues & { name: string; blockCode: string };
  proposed: BuildingValues;
  comment: string;
  status: ReviewStatus;
  applied: BuildingValues | null;
  rejectionReason: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export type ActivityEntity = 'user' | 'company' | 'package' | 'bank' | 'purchase' | 'itinerary' | 'complaint' | 'suggestion' | 'rectification' | 'auth' | 'settings';
export interface Activity {
  id: string;
  actorName: string;
  actorKind: 'team' | 'user';
  action: string;
  entityType: ActivityEntity;
  entityId: string | null;
  description: string;
  createdAt: string;
}
