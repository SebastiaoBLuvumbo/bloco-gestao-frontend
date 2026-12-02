import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnDestroy, effect, inject, input, signal, untracked } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ProofFile } from '../../core/models/api.models';
import { PurchasesService } from '../../core/services/gestao.service';
import { IconComponent } from './icon.component';
import { SpinnerComponent } from './spinner.component';

/**
 * Mostra um comprovativo (imagem ou PDF). O ficheiro é pedido à API com o token da sessão
 * e apresentado a partir de um endereço blob local (não fica em cache nem num link público).
 */
/** Os erros de pedidos "blob" chegam como Blob: lê a mensagem JSON da API. */
async function errorMessage(e: HttpErrorResponse): Promise<string> {
  if (e.status === 0) return 'Sem ligação ao servidor. Verifique a internet e tente novamente.';
  try {
    const text = e.error instanceof Blob ? await e.error.text() : JSON.stringify(e.error);
    const msg = JSON.parse(text)?.error?.message;
    if (msg) return msg;
  } catch { /* resposta sem JSON */ }
  return `Não foi possível abrir o comprovativo (erro ${e.status}).`;
}

@Component({
  selector: 'app-proof-viewer',
  imports: [IconComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="viewer">
      @if (error(); as msg) {
        <div class="err" role="alert">
          <p><app-icon name="alert" [size]="16" /> {{ msg }}</p>
          <button type="button" class="btn sm" (click)="load()">Tentar novamente</button>
        </div>
      } @else if (!url()) {
        <div class="loading"><app-spinner /></div>
      } @else if (isPdf()) {
        <iframe [src]="safe()" title="Comprovativo em PDF"></iframe>
      } @else {
        <img [src]="url()" [alt]="'Comprovativo ' + proof().fileName" />
      }
    </div>
    @if (url()) {
      <a class="open" [href]="url()" target="_blank" rel="noopener"><app-icon name="external" [size]="14" /> Abrir em tamanho real</a>
    }
  `,
  styles: `
    .viewer { border: 1px solid var(--border); border-radius: var(--radius); background: #f3f4f3; min-height: 260px; display: grid; place-items: center; overflow: hidden; }
    img { max-width: 100%; max-height: 520px; display: block; object-fit: contain; }
    iframe { width: 100%; height: 520px; border: 0; background: #fff; }
    .loading { padding: 40px; color: var(--text-3); }
    .err { display: grid; justify-items: center; gap: 10px; padding: 24px; text-align: center; max-width: 520px;
      p { display: flex; gap: 8px; align-items: flex-start; color: var(--danger); font-size: 14px; line-height: 1.45; margin: 0; } }
    .btn.sm { height: 32px; padding: 0 12px; font-size: 13px; }
    .open { display: inline-flex; align-items: center; gap: 6px; margin-top: 8px; font-size: 13px; }
  `,
})
export class ProofViewerComponent implements OnDestroy {
  private readonly purchases = inject(PurchasesService);
  private readonly sanitizer = inject(DomSanitizer);
  readonly purchaseId = input.required<string>();
  readonly proof = input.required<ProofFile>();

  protected readonly url = signal<string | null>(null);
  protected readonly safe = signal<SafeResourceUrl | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly isPdf = () => this.proof().contentType === 'application/pdf';

  constructor() {
    effect(() => {
      this.purchaseId();
      this.proof();
      untracked(() => this.load());
    });
  }

  /** Pede o ficheiro à API (com o token da sessão) e mostra-o a partir de um endereço blob local. */
  load() {
    const [pid, file] = [this.purchaseId(), this.proof()];
    this.release();
    this.error.set(null);
    this.purchases.proof(pid, file.id).subscribe({
      next: (blob) => {
        if (!blob.size) {
          this.error.set('O ficheiro recebido está vazio. Tente novamente; se continuar, avise o suporte técnico.');
          return;
        }
        // O tipo vem do registo do comprovativo (o browser precisa dele para mostrar o PDF ou a imagem)
        const typed = blob.type === file.contentType ? blob : new Blob([blob], { type: file.contentType });
        const u = URL.createObjectURL(typed);
        this.url.set(u);
        // Seguro: o endereço blob foi criado aqui a partir do ficheiro recebido da nossa API
        this.safe.set(this.sanitizer.bypassSecurityTrustResourceUrl(u));
      },
      error: async (e: HttpErrorResponse) => this.error.set(await errorMessage(e)),
    });
  }

  private release() {
    const u = this.url();
    if (u) URL.revokeObjectURL(u);
    this.url.set(null);
    this.safe.set(null);
  }

  ngOnDestroy() {
    this.release();
  }
}
