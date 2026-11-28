import { Pipe, PipeTransform } from '@angular/core';

const rtf = new Intl.RelativeTimeFormat('pt', { numeric: 'auto' });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['second', 60], ['minute', 60], ['hour', 24], ['day', 30], ['month', 12], ['year', Infinity],
];

/** "há 5 minutos", "ontem"… a partir de uma data ISO. */
@Pipe({ name: 'timeAgo' })
export class TimeAgoPipe implements PipeTransform {
  transform(value: string | Date | null | undefined): string {
    if (!value) return '';
    let diff = (new Date(value).getTime() - Date.now()) / 1000;
    for (const [unit, size] of STEPS) {
      if (Math.abs(diff) < size) return rtf.format(Math.round(diff), unit);
      diff /= size;
    }
    return '';
  }
}
