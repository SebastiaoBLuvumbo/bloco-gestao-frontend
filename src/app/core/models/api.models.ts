export interface PageMeta { page: number; pageSize: number; total: number; totalPages: number }
export interface Paginated<T> { data: T[]; meta: PageMeta }
export interface ListParams { page?: number; pageSize?: number; search?: string; [key: string]: string | number | boolean | undefined }
export interface ApiErrorBody { error: { code: string; message: string; details?: { field: string; message: string }[] } }
export type Status = 'active' | 'inactive';

// ---------- Equipa ----------
export type GestaoRole = 'admin' | 'operator';
export type Permission =
  | 'dashboard.view' | 'activities.view' | 'buildings.view'
  | 'drivers.view' | 'drivers.manage' | 'credits.adjust'
  | 'packages.view' | 'packages.manage'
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

// ---------- Motoristas ----------
export interface Driver {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  vehiclePlate: string | null;
  status: Status;
  credits: number;
  firebaseUid: string | null;
  source: 'backoffice' | 'app';
  createdAt: string;
  updatedAt: string;
}
export interface DriverPayload { name: string; email: string | null; phone: string; vehiclePlate: string | null }
export interface CreditTransaction {
  id: string;
  delta: number;
  balanceAfter: number;
  reason: 'purchase' | 'itinerary' | 'refund' | 'adjustment';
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
  credits: number;
  price: number;
  active: boolean;
  purchaseCount: number;
  createdAt: string;
  updatedAt: string;
}
export interface PackagePayload { name: string; description: string | null; credits: number; price: number; active: boolean }

// ---------- Compras ----------
export type PurchaseStatus = 'awaiting_proof' | 'pending_validation' | 'approved' | 'rejected' | 'cancelled';
export interface ProofFile {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedBy: 'driver' | 'team';
  uploadedByName: string;
  uploadedAt: string;
}
export interface Purchase {
  id: string;
  driverId: string;
  driverName: string;
  packageId: string;
  package: { name: string; credits: number; price: number };
  status: PurchaseStatus;
  proofs: ProofFile[];
  rejectionReason: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  source: 'backoffice' | 'app';
  history: { type: 'created' | 'proof_uploaded' | 'approved' | 'rejected' | 'cancelled'; at: string; byName: string; note: string | null }[];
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
  driverId: string;
  driverName: string;
  status: ItineraryStatus;
  stops: ItineraryStop[];
  scheduledFor: string | null;
  notes: string | null;
  source: 'backoffice' | 'app';
  createdByName: string;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  creditRefunded: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface ItineraryPayload { name: string; driverId?: string; stops: string[]; scheduledFor: string | null; notes: string | null }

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
  drivers: { total: number; active: number; withCredits: number; creditsAvailable: number };
  packages: { active: number };
  purchases: { awaitingProof: number; pendingValidation: number; approved: number; revenue: number; creditsSold: number; approvedThisMonth: number };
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
  driverId: string;
  driverName: string;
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
  driverId?: string;
  category: ComplaintCategory;
  subject: string;
  description: string;
  purchaseId: string | null;
  itineraryId: string | null;
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected';
export interface Suggestion {
  id: string;
  driverId: string;
  driverName: string;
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
  driverId: string;
  driverName: string;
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

export type ActivityEntity = 'driver' | 'package' | 'purchase' | 'itinerary' | 'complaint' | 'suggestion' | 'rectification' | 'auth';
export interface Activity {
  id: string;
  actorName: string;
  actorKind: 'team' | 'driver';
  action: string;
  entityType: ActivityEntity;
  entityId: string | null;
  description: string;
  createdAt: string;
}
