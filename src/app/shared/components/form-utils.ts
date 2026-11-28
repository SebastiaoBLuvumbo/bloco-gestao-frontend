import { AbstractControl, FormGroup, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Mensagem do primeiro erro de um controlo, para mostrar por baixo do campo. */
export function fieldError(control: AbstractControl | null): string | null {
  if (!control || !control.errors || !(control.touched || control.dirty)) return null;
  const e = control.errors;
  if (e['required']) return 'Campo obrigatório.';
  if (e['email']) return 'Introduza um email válido.';
  if (e['minlength']) return `Mínimo de ${e['minlength'].requiredLength} caracteres.`;
  if (e['maxlength']) return `Máximo de ${e['maxlength'].requiredLength} caracteres.`;
  if (e['min']) return `O valor mínimo é ${e['min'].min}.`;
  if (e['max']) return `O valor máximo é ${e['max'].max}.`;
  if (e['pattern']) return 'Formato inválido.';
  if (e['server']) return e['server'];
  return 'Valor inválido.';
}

/** Latitude e longitude devem ser ambas preenchidas ou ambas vazias. */
export const coordinatesPairValidator: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const lat = group.get('latitude')?.value;
  const lng = group.get('longitude')?.value;
  const empty = (v: unknown) => v === null || v === undefined || v === '';
  return empty(lat) !== empty(lng) ? { coordinatesPair: true } : null;
};

export function markAllTouched(form: FormGroup) {
  form.markAllAsTouched();
  const firstInvalid = document.querySelector<HTMLElement>('form .ng-invalid:not(form)');
  firstInvalid?.focus();
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
}
