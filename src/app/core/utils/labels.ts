import { AppUserKind, Bond, BondStatus, CompanyStatus, CompanyType, Regularity, ComplaintCategory, ComplaintStatus, GestaoRole, ItineraryStatus, PurchaseStatus, ReviewStatus, PackageType, Period } from '../models/api.models';

export const ROLE_LABELS: Record<GestaoRole, string> = { admin: 'Administrador', operator: 'Operador' };
export const roleLabel = (r: GestaoRole | null | undefined) => (r ? ROLE_LABELS[r] : '—');

export const PURCHASE_STATUS: Record<PurchaseStatus, { label: string; tone: 'warn' | 'info' | 'ok' | 'bad' | 'muted' }> = {
  awaiting_proof: { label: 'Sem comprovativo', tone: 'muted' },
  pending_validation: { label: 'Por validar', tone: 'warn' },
  approved: { label: 'Aprovada', tone: 'ok' },
  rejected: { label: 'Rejeitada', tone: 'bad' },
  cancelled: { label: 'Cancelada', tone: 'muted' },
};

export const ITINERARY_STATUS: Record<ItineraryStatus, { label: string; tone: 'info' | 'warn' | 'ok' | 'muted' }> = {
  planned: { label: 'Planeado', tone: 'info' },
  in_progress: { label: 'Em curso', tone: 'warn' },
  completed: { label: 'Concluído', tone: 'ok' },
  cancelled: { label: 'Cancelado', tone: 'muted' },
};

/** Modo de deslocação das rotas da app: "de carro", "a pé"... */
export const TRIP_MODE: Record<string, string> = { drive: 'de carro', walk: 'a pé', bicycle: 'de bicicleta', two_wheeler: 'de mota', transit: 'de transportes' };
export const tripMode = (mode: string | null | undefined) => (mode ? TRIP_MODE[mode] ?? null : null);
/** "2,7 km" ou "850 m" */
export const formatDistance = (m: number | null | undefined) =>
  m == null ? '—' : m >= 1000 ? `${(m / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(m)} m`;
/** "9 min" ou "1 h 05 min" */
export const formatDuration = (s: number | null | undefined) => {
  if (s == null) return '—';
  const min = Math.max(1, Math.round(s / 60));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
};

export const CREDIT_REASON: Record<string, string> = {
  purchase: 'Compra de pacote', itinerary: 'Itinerário', refund: 'Devolução', adjustment: 'Ajuste manual',
  bonus: 'Oferta de boas-vindas', sponsorship: 'Patrocínio',
};

/** "2 500,00 Kz" */
export const formatKz = (v: number) => `${new Intl.NumberFormat('pt-AO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)} Kz`;

export const mapsLink = (lat: number, lon: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
export const routeLink = (stops: { latitude: number; longitude: number }[]) =>
  'https://www.google.com/maps/dir/' + stops.map((s) => `${s.latitude},${s.longitude}`).join('/');

export const COMPLAINT_CATEGORY: Record<ComplaintCategory, string> = { package: 'Pacotes', itinerary: 'Itinerário', other: 'Outra' };
export const COMPLAINT_STATUS: Record<ComplaintStatus, { label: string; tone: 'warn' | 'info' | 'ok' | 'muted' }> = {
  open: { label: 'Nova', tone: 'warn' },
  in_review: { label: 'Em análise', tone: 'info' },
  resolved: { label: 'Resolvida', tone: 'ok' },
  dismissed: { label: 'Sem fundamento', tone: 'muted' },
};
export const REVIEW_STATUS: Record<ReviewStatus, { label: string; tone: 'warn' | 'ok' | 'bad' }> = {
  pending: { label: 'Pendente', tone: 'warn' },
  approved: { label: 'Aprovada', tone: 'ok' },
  rejected: { label: 'Rejeitada', tone: 'bad' },
};

/** Distância em metros entre duas coordenadas (fórmula de Haversine). */
export function distanceMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const R = 6371000, r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.latitude - a.latitude) / 2) ** 2 + Math.cos(r(a.latitude)) * Math.cos(r(b.latitude)) * Math.sin(r(b.longitude - a.longitude) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

export const KIND_LABELS: Record<AppUserKind, string> = { driver: 'Motorista', courier: 'Entregador', pedestrian: 'Pião' };
export const BOND_LABELS: Record<Bond, string> = { individual: 'Individual', company: 'Empresarial' };
export const REGULARITY_LABELS: Record<Regularity, string> = { frequent: 'Frequente', occasional: 'Ocasional', constant: 'Constante' };
export const BOND_STATUS: Record<BondStatus, { label: string; tone: 'ok' | 'warn' | 'bad' }> = {
  accepted: { label: 'Aceite', tone: 'ok' }, pending: { label: 'Pendente', tone: 'warn' }, rejected: { label: 'Rejeitado', tone: 'bad' },
};
export const COMPANY_TYPE_LABELS: Record<CompanyType, string> = { transport: 'Transporte', delivery: 'Entrega' };
export const COMPANY_STATUS: Record<CompanyStatus, { label: string; tone: 'warn' | 'ok' | 'bad' }> = {
  pending: { label: 'Pendente', tone: 'warn' }, active: { label: 'Activa', tone: 'ok' }, suspended: { label: 'Suspensa', tone: 'bad' },
};

/** Pacotes periódicos (itinerários ilimitados durante o período). */
export const PERIOD_LABELS: Record<Period, string> = {
  daily: 'Diário', weekly: 'Semanal', monthly: 'Mensal', quarterly: 'Trimestral', semiannual: 'Semestral', annual: 'Anual',
};
export const PERIOD_DURATION: Record<Period, string> = {
  daily: '1 dia', weekly: '7 dias', monthly: '1 mês', quarterly: '3 meses', semiannual: '6 meses', annual: '1 ano',
};
export const PERIODS = Object.keys(PERIOD_LABELS) as Period[];

/** Resumo de um pacote: "10 itinerários" ou "Mensal: itinerários ilimitados". */
export function packageSummary(p: { type?: PackageType; period?: Period | null; credits: number }): string {
  if (p.type === 'periodic' && p.period) return `${PERIOD_LABELS[p.period]}: itinerários ilimitados`;
  return `${p.credits} ${p.credits === 1 ? 'itinerário' : 'itinerários'}`;
}

/** O plano periódico ainda está activo? */
export function planActive(plan: { endsAt: string } | null | undefined): boolean {
  return !!plan && Date.parse(plan.endsAt) > Date.now();
}

/** "14%" ou "14,5%". */
export function formatRate(rate: number): string {
  return `${String(rate).replace('.', ',')}%`;
}

/** Preço com IVA, arredondado a cêntimos (o mesmo cálculo das APIs). */
export function withVat(price: number, rate: number): { vatAmount: number; total: number } {
  const round = (v: number) => Math.round(v * 100) / 100;
  const vatAmount = round((price * rate) / 100);
  return { vatAmount, total: round(price + vatAmount) };
}
