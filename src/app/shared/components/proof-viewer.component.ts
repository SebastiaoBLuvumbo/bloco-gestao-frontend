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
@Component({
  selector: 'app-proof-viewer',
  imports: [IconComponent, SpinnerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="viewer">
      @if (error()) {
        <p class="err"><app-icon name="alert" [size]="16" /> Não foi possível abrir o comprovativo.</p>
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
    .err { display: flex; gap: 8px; align-items: center; color: var(--danger); font-size: 14px; padding: 24px; }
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
  protected readonly error = signal(false);
  protected readonly isPdf = () => this.proof().contentType === 'application/pdf';

  constructor() {
    effect(() => {
      const [pid, file] = [this.purchaseId(), this.proof()];
      untracked(() => {
        this.release();
        this.error.set(false);
        this.purchases.proof(pid, file.id).subscribe({
          next: (blob) => {
            const u = URL.createObjectURL(blob);
            this.url.set(u);
            // Seguro: o endereço blob foi criado aqui a partir do ficheiro recebido da nossa API
            this.safe.set(this.sanitizer.bypassSecurityTrustResourceUrl(u));
          },
          error: () => this.error.set(true),
        });
      });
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
