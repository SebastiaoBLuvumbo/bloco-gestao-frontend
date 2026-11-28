import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  BlockRef, BuildingRef, CreditTransaction, Dashboard, Driver, DriverPayload, Itinerary, ItineraryPayload,
  ListParams, Paginated, Plan, PlanPayload, Purchase, Status,
} from '../models/api.models';
import { toParams } from '../utils/http.utils';

const api = environment.apiUrl;

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);
  get() { return this.http.get<Dashboard>(`${api}/dashboard`); }
}

@Injectable({ providedIn: 'root' })
export class DriversService {
  private readonly http = inject(HttpClient);
  list(p: ListParams) { return this.http.get<Paginated<Driver>>(`${api}/drivers`, { params: toParams(p) }); }
  all() { return this.list({ page: 1, pageSize: 100, status: 'active' }).pipe(map((r) => r.data)); }
  get(id: string) { return this.http.get<{ data: Driver }>(`${api}/drivers/${id}`); }
  create(b: DriverPayload) { return this.http.post<{ data: Driver }>(`${api}/drivers`, b); }
  update(id: string, b: DriverPayload) { return this.http.put<{ data: Driver }>(`${api}/drivers/${id}`, b); }
  setStatus(id: string, status: Status) { return this.http.patch<{ data: Driver }>(`${api}/drivers/${id}/status`, { status }); }
  remove(id: string) { return this.http.delete<void>(`${api}/drivers/${id}`); }
  credits(id: string, p: ListParams) { return this.http.get<Paginated<CreditTransaction>>(`${api}/drivers/${id}/credits`, { params: toParams(p) }); }
  adjust(id: string, delta: number, note: string) { return this.http.post<{ data: Driver }>(`${api}/drivers/${id}/credits`, { delta, note }); }
}

@Injectable({ providedIn: 'root' })
export class PlansService {
  private readonly http = inject(HttpClient);
  list(p: ListParams) { return this.http.get<Paginated<Plan>>(`${api}/plans`, { params: toParams(p) }); }
  create(b: PlanPayload) { return this.http.post<{ data: Plan }>(`${api}/plans`, b); }
  update(id: string, b: PlanPayload) { return this.http.put<{ data: Plan }>(`${api}/plans/${id}`, b); }
  setActive(id: string, active: boolean) { return this.http.patch<{ data: Plan }>(`${api}/plans/${id}/status`, { active }); }
  remove(id: string) { return this.http.delete<void>(`${api}/plans/${id}`); }
}

@Injectable({ providedIn: 'root' })
export class PurchasesService {
  private readonly http = inject(HttpClient);
  list(p: ListParams) { return this.http.get<Paginated<Purchase>>(`${api}/purchases`, { params: toParams(p) }); }
  get(id: string) { return this.http.get<{ data: Purchase }>(`${api}/purchases/${id}`); }
  create(driverId: string, planId: string) { return this.http.post<{ data: Purchase }>(`${api}/purchases`, { driverId, planId }); }
  uploadProof(id: string, file: File) {
    const form = new FormData();
    form.append('file', file, file.name);
    return this.http.post<{ data: Purchase }>(`${api}/purchases/${id}/proofs`, form);
  }
  /** O comprovativo é pedido com o token (o interceptor junta-o) e mostrado a partir de um blob. */
  proof(id: string, fileId: string) { return this.http.get(`${api}/purchases/${id}/proofs/${fileId}`, { responseType: 'blob' }); }
  approve(id: string) { return this.http.post<{ data: Purchase }>(`${api}/purchases/${id}/approve`, {}); }
  reject(id: string, reason: string) { return this.http.post<{ data: Purchase }>(`${api}/purchases/${id}/reject`, { reason }); }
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
