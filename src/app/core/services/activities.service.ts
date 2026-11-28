import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { Activity, ListParams, Paginated } from '../models/api.models';
import { toParams } from '../utils/http.utils';

@Injectable({ providedIn: 'root' })
export class ActivitiesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/activities`;

  list(params: ListParams) {
    return this.http.get<Paginated<Activity>>(this.url, { params: toParams(params) });
  }
}
