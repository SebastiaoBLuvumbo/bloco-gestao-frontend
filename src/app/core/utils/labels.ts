import { GestaoRole, ItineraryStatus, PurchaseStatus } from '../models/api.models';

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

export const CREDIT_REASON: Record<string, string> = {
  purchase: 'Compra de plano', itinerary: 'Itinerário', refund: 'Devolução', adjustment: 'Ajuste manual',
};

/** "2 500,00 Kz" */
export const formatKz = (v: number) => `${new Intl.NumberFormat('pt-AO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)} Kz`;

export const mapsLink = (lat: number, lon: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
export const routeLink = (stops: { latitude: number; longitude: number }[]) =>
  'https://www.google.com/maps/dir/' + stops.map((s) => `${s.latitude},${s.longitude}`).join('/');
