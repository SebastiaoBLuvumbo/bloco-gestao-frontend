import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, input, output, viewChild,
} from '@angular/core';
import { IconComponent } from './icon.component';

let modalSeq = 0;

@Component({
  selector: 'app-modal',
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="backdrop" (click)="closed.emit()"></div>
    <section #panel class="dialog" [class.wide]="size() === 'wide'" role="dialog" aria-modal="true"
             [attr.aria-labelledby]="titleId" tabindex="-1">
      <header class="dialog-head">
        <div>
          <h2 [id]="titleId">{{ title() }}</h2>
          @if (subtitle()) { <p>{{ subtitle() }}</p> }
        </div>
        <button type="button" class="icon-btn" (click)="closed.emit()" aria-label="Fechar">
          <app-icon name="x" />
        </button>
      </header>
      <div class="dialog-body"><ng-content /></div>
      <ng-content select="[modal-footer]" />
    </section>
  `,
  styles: `
    :host { position: fixed; inset: 0; z-index: 100; display: grid; place-items: center; padding: 16px; }
    .backdrop { position: absolute; inset: 0; background: rgba(20, 28, 25, 0.32); }
    .dialog {
      position: relative; width: min(520px, 100%); max-height: calc(100dvh - 32px); overflow: auto;
      background: var(--surface); border-radius: var(--radius-lg); box-shadow: var(--shadow-pop);
      animation: rise 160ms ease-out; outline: none;
    }
    .dialog.wide { width: min(720px, 100%); }
    .dialog-head {
      display: flex; justify-content: space-between; align-items: flex-start; gap: 16px;
      padding: 20px 24px 0;
    }
    h2 { font-size: 17px; font-weight: 620; }
    .dialog-head p { margin-top: 4px; color: var(--text-2); font-size: 13.5px; }
    .dialog-body { padding: 20px 24px 24px; }
    @keyframes rise { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .dialog { animation: none; } }
  `,
})
export class ModalComponent implements AfterViewInit, OnDestroy {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly size = input<'normal' | 'wide'>('normal');
  readonly closed = output<void>();
  protected readonly titleId = `modal-title-${++modalSeq}`;
  private readonly panel = viewChild.required<ElementRef<HTMLElement>>('panel');
  private readonly previousFocus = document.activeElement as HTMLElement | null;

  @HostListener('document:keydown.escape')
  onEscape() {
    this.closed.emit();
  }

  ngAfterViewInit() {
    const el = this.panel().nativeElement;
    const first = el.querySelector<HTMLElement>('.dialog-body input:not([disabled]), .dialog-body select, .dialog-body textarea');
    (first ?? el).focus();
    document.body.style.overflow = 'hidden';
  }

  ngOnDestroy() {
    document.body.style.overflow = '';
    this.previousFocus?.focus?.();
  }
}
