import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  BlockRef, BuildingRef, CreditTransaction, Dashboard, AppUser, AppUserPayload, Itinerary, ItineraryPayload,
  ListParams, Paginated, Package, PackagePayload, Purchase, Status, Bank, BankPayload,
  BuildingValues, Company, CompanyPayload, CompanyStatus, Complaint, ComplaintPayload, ComplaintStatus, Rectification, SponsorshipSettings, Suggestion, VatSettings,
} from '../models/api.models';
import { toParams } from '../utils/http.utils';

const api = environment.apiUrl;

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);
  get() { return this.http.get<Dashboard>(`${api}/dashboard`); }
}

@Injectable({ providedIn: 'root' })
export class AppUsersService {
  private readonly http = inject(HttpClient);
  list(p: ListParams) { return this.http.get<Paginated<AppUser>>(`${api}/app-users`, { params: toParams(p) }); }
  all() { return this.list({ page: 1, pageSize: 100, status: 'active' }).pipe(map((r) => r.data)); }
  get(id: string) { return this.http.get<{ data: AppUser }>(`${api}/app-users/${id}`); }
  create(b: AppUserPayload) { return this.http.post<{ data: AppUser }>(`${api}/app-users`, b); }
  update(id: string, b: AppUserPayload) { return this.http.put<{ data: AppUser }>(`${api}/app-users/${id}`, b); }
  setStatus(id: string, status: Status) { return this.http.patch<{ data: AppUser }>(`${api}/app-users/${id}/status`, { status }); }
  remove(id: string) { return this.http.delete<void>(`${api}/app-users/${id}`); }
  credits(id: string, p: ListParams) { return this.http.get<Paginated<CreditTransaction>>(`${api}/app-users/${id}/credits`, { params: toParams(p) }); }
  adjust(id: string, delta: number, note: string) { return this.http.post<{ data: AppUser }>(`${api}/app-users/${id}/credits`, { delta, note }); }
}

@Injectable({ providedIn: 'root' })
export class PackagesService {
  private readonly http = inject(HttpClient);
  list(p: ListParams) { return this.http.get<Paginated<Package>>(`${api}/packages`, { params: toParams(p) }); }
  create(b: PackagePayload) { return this.http.post<{ data: Package }>(`${api}/packages`, b); }
  update(id: string, b: PackagePayload) { return this.http.put<{ data: Package }>(`${api}/packages/${id}`, b); }
  setActive(id: string, active: boolean) { return this.http.patch<{ data: Package }>(`${api}/packages/${id}/status`, { active }); }
  remove(id: string) { return this.http.delete<void>(`${api}/packages/${id}`); }
  /** Créditos de patrocínio (definidos junto dos pacotes). */
  sponsorship() { return this.http.get<{ data: SponsorshipSettings }>(`${api}/settings/sponsorship`); }
  saveSponsorship(b: { sponsorCredits: number; sponsoredCredits: number }) { return this.http.put<{ data: SponsorshipSettings }>(`${api}/settings/sponsorship`, b); }
  /** IVA dos pacotes (nas Definições). */
  vat() { return this.http.get<{ data: VatSettings }>(`${api}/settings/vat`); }
  saveVat(rate: number) { return this.http.put<{ data: VatSettings }>(`${api}/settings/vat`, { rate }); }
}

@Injectable({ providedIn: 'root' })
export class BanksService {
  private readonly http = inject(HttpClient);
  list(p: ListParams) { return this.http.get<Paginated<Bank>>(`${api}/banks`, { params: toParams(p) }); }
  create(b: BankPayload) { return this.http.post<{ data: Bank }>(`${api}/banks`, b); }
  update(id: string, b: BankPayload) { return this.http.put<{ data: Bank }>(`${api}/banks/${id}`, b); }
  setActive(id: string, active: boolean) { return this.http.patch<{ data: Bank }>(`${api}/banks/${id}/status`, { active }); }
  remove(id: string) { return this.http.delete<void>(`${api}/banks/${id}`); }
}

@Injectable({ providedIn: 'root' })
export class PurchasesService {
  private readonly http = inject(HttpClient);
  list(p: ListParams) { return this.http.get<Paginated<Purchase>>(`${api}/purchases`, { params: toParams(p) }); }
  get(id: string) { return this.http.get<{ data: Purchase }>(`${api}/purchases/${id}`); }
  /** Compra para um utilizador ou para uma empresa (créditos para o pacote da empresa). */
  create(buyer: { userId?: string; companyId?: string }, packageId: string) { return this.http.post<{ data: Purchase }>(`${api}/purchases`, { ...buyer, packageId }); }
  uploadProof(id: string, file: File) {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<{ data: Purchase }>(`${api}/purchases/${id}/proofs`, form);
  }
  /** O comprovativo é pedido com o token (o interceptor junta-o) e mostrado a partir de um blob. */
  proof(id: string, fileId: string) { return this.http.get(`${api}/purchases/${id}/proofs/${fileId}`, { responseType: 'blob' }); }
  approve(id: string) { return this.http.post<{ data: Purchase }>(`${api}/purchases/${id}/approve`, {}); }
  /** Verifica já o último comprovativo em PDF (aprova sozinha se tudo bater certo). */
  verifyProof(id: string) { return this.http.post<{ data: Purchase }>(`${api}/purchases/${id}/verify-proof`, {}); }
  reject(id: string, reason: string) { return this.http.post<{ data: Purchase }>(`${api}/purchases/${id}/reject`, { reason }); }
  /** Aprova uma compra rejeitada, depois de o cliente reclamar do pagamento. */
  reevaluate(id: string, note?: string) { return this.http.post<{ data: Purchase }>(`${api}/purchases/${id}/reevaluate`, { note: note ?? null }); }
  cancel(id: string) { return this.http.post<{ data: Purchase }>(`${api}/purchases/${id}/cancel`, {}); }
}

@Injectable({ providedIn: 'root' })
export class ItinerariesService {
  private readonly http = inject(HttpClient);
  list(p: ListParams) { return this.http.get<Paginated<Itinerary>>(`${api}/itineraries`, { params: toParams(p) }); }
  get(id: string) { return this.http.get<{ data: Itinerary }>(`${api}/itineraries/${id}`); }
  create(b: ItineraryPayload) { return this.http.post<{ data: Itinerary }>(`${api}/itineraries`, b); }
  update(id: string, b: ItineraryPayload) { return this.http.put<{ data: Itinerary }>(`${api}/itineraries/${id}`, b); }
  cancel(id: string) { return this.http.post<{ data: Itinerary }>(`${api}/itineraries/${id}/cancel`, {}); }
}

@Injectable({ providedIn: 'root' })
export class SurveyDataService {
  private readonly http = inject(HttpClient);
  blocks() { return this.http.get<{ data: BlockRef[] }>(`${api}/blocks`).pipe(map((r) => r.data)); }
  buildings(p: ListParams) { return this.http.get<Paginated<BuildingRef>>(`${api}/buildings`, { params: toParams(p) }); }
}

@Injectable({ providedIn: 'root' })
export class ComplaintsService {
  private readonly http = inject(HttpClient);
  list(p: ListParams) { return this.http.get<Paginated<Complaint>>(`${api}/complaints`, { params: toParams(p) }); }
  get(id: string) { return this.http.get<{ data: Complaint }>(`${api}/complaints/${id}`); }
  create(b: ComplaintPayload) { return this.http.post<{ data: Complaint }>(`${api}/complaints`, b); }
  update(id: string, b: ComplaintPayload) { return this.http.put<{ data: Complaint }>(`${api}/complaints/${id}`, b); }
  setStatus(id: string, status: ComplaintStatus, response: string | null) { return this.http.patch<{ data: Complaint }>(`${api}/complaints/${id}/status`, { status, response }); }
  remove(id: string) { return this.http.delete<void>(`${api}/complaints/${id}`); }
}

@Injectable({ providedIn: 'root' })
export class SuggestionsService {
  private readonly http = inject(HttpClient);
  list(p: ListParams) { return this.http.get<Paginated<Suggestion>>(`${api}/suggestions`, { params: toParams(p) }); }
  approve(id: string, response: string | null) { return this.http.post<{ data: Suggestion }>(`${api}/suggestions/${id}/approve`, { response }); }
  reject(id: string, reason: string) { return this.http.post<{ data: Suggestion }>(`${api}/suggestions/${id}/reject`, { reason }); }
}

@Injectable({ providedIn: 'root' })
export class RectificationsService {
  private readonly http = inject(HttpClient);
  list(p: ListParams) { return this.http.get<Paginated<Rectification>>(`${api}/rectifications`, { params: toParams(p) }); }
  get(id: string) { return this.http.get<{ data: Rectification }>(`${api}/rectifications/${id}`); }
  approve(id: string, values: Partial<BuildingValues>) { return this.http.post<{ data: Rectification }>(`${api}/rectifications/${id}/approve`, values); }
  reject(id: string, reason: string) { return this.http.post<{ data: Rectification }>(`${api}/rectifications/${id}/reject`, { reason }); }
}

@Injectable({ providedIn: 'root' })
export class CompaniesService {
  private readonly http = inject(HttpClient);
  list(p: ListParams) { return this.http.get<Paginated<Company>>(`${api}/companies`, { params: toParams(p) }); }
  get(id: string) { return this.http.get<{ data: Company }>(`${api}/companies/${id}`); }
  collaborators(id: string, p: ListParams) { return this.http.get<Paginated<AppUser>>(`${api}/companies/${id}/collaborators`, { params: toParams(p) }); }
  credits(id: string, p: ListParams) { return this.http.get<Paginated<CreditTransaction>>(`${api}/companies/${id}/credits`, { params: toParams(p) }); }
  update(id: string, b: CompanyPayload) { return this.http.put<{ data: Company }>(`${api}/companies/${id}`, b); }
  setStatus(id: string, accountStatus: CompanyStatus) { return this.http.patch<{ data: Company }>(`${api}/companies/${id}/status`, { accountStatus }); }
  remove(id: string) { return this.http.delete<void>(`${api}/companies/${id}`); }
}
