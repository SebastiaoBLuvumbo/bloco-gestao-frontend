import { Injectable, signal } from '@angular/core';

const STORAGE_KEY = 'bloco.notificationSound';
/** Se o browser só deixar tocar mais tarde (sem clique na página), um som atrasado já não faz sentido. */
const MAX_DELAY_MS = 2_000;

type AudioContextClass = typeof AudioContext;

function audioContextClass(): AudioContextClass | null {
  if (typeof window === 'undefined') return null;
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextClass }).webkitAudioContext ?? null;
}

function storedPreference(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

/**
 * Som curto (dois tons) quando chega um aviso novo ao sino, gerado com Web Audio (sem ficheiro de áudio).
 *
 * Os browsers só deixam tocar som depois de o utilizador interagir com a página: o áudio é
 * desbloqueado no primeiro clique ou tecla. Depois de recarregar a página, os avisos ficam sem som
 * até haver um clique. Cada membro pode desligar o som no painel de notificações (fica guardado no browser).
 */
@Injectable({ providedIn: 'root' })
export class NotificationSoundService {
  readonly supported = audioContextClass() !== null;
  readonly enabled = signal(storedPreference());
  private context: AudioContext | null = null;

  constructor() {
    if (!this.supported) return;
    const unlock = () => {
      if (this.enabled() && this.context?.state !== 'running') void this.audio()?.resume().catch(() => undefined);
    };
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });
  }

  /** Toca o aviso, se o som estiver ligado e o browser o permitir. */
  play() {
    if (!this.enabled()) return;
    const ctx = this.audio();
    if (!ctx) return;
    if (ctx.state === 'running') return this.chime(ctx);
    const askedAt = Date.now();
    ctx.resume().then(
      () => {
        if (ctx.state === 'running' && Date.now() - askedAt < MAX_DELAY_MS) this.chime(ctx);
      },
      () => undefined,
    );
  }

  /** Liga ou desliga o som; ao ligar, toca uma amostra (o clique também desbloqueia o áudio). */
  toggle() {
    const on = !this.enabled();
    this.enabled.set(on);
    try {
      localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off');
    } catch {
      /* navegação privada sem localStorage: a escolha vale só nesta sessão */
    }
    if (on) this.play();
  }

  private audio(): AudioContext | null {
    if (this.context) return this.context;
    const Ctx = audioContextClass();
    if (!Ctx) return null;
    try {
      this.context = new Ctx();
    } catch {
      return null;
    }
    return this.context;
  }

  /** Lá (880 Hz) seguido de Mi (1319 Hz), suaves e curtos. */
  private chime(ctx: AudioContext) {
    const start = ctx.currentTime + 0.01;
    this.tone(ctx, 880, start, 0.22);
    this.tone(ctx, 1318.5, start + 0.13, 0.42);
  }

  private tone(ctx: AudioContext, frequency: number, at: number, length: number) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.22, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(at);
    oscillator.stop(at + length + 0.02);
  }
}
