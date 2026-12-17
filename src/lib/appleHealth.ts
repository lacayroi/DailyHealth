import { BlobReader, ZipReader } from '@zip.js/zip.js';
import { SaxesParser } from 'saxes';
import type { MovementDay, MovementHistory, MovementMetric, MovementSource } from './movement';

function readMetric(tag: string, attributes: Record<string, string>): [MovementMetric, number] | undefined {
  const { type, unit, value, workoutActivityType, duration, durationUnit } = attributes;
  if (tag === 'Record' && value?.trim()) {
    if (type === 'HKQuantityTypeIdentifierStepCount' && unit === 'count') return ['steps', Number(value)];
    if (type === 'HKQuantityTypeIdentifierDistanceWalkingRunning') {
      const scale = { km: 1, m: 0.001, mi: 1.609344 }[unit];
      if (typeof scale === 'number') return ['distanceKm', Number(value) * scale];
    }
  }
  if (tag === 'Workout' && workoutActivityType === 'HKWorkoutActivityTypeWalking' && duration?.trim()) {
    const scale = { min: 1, s: 1 / 60, hr: 60, h: 60 }[durationUnit];
    if (typeof scale === 'number') return ['walkingMinutes', Number(duration) * scale];
  }
}

export async function readAppleHealth(file: Blob, zipped: boolean): Promise<MovementHistory> {
  const days: MovementHistory = {};
  const parser = new SaxesParser();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let depth = 0;
  parser.on('closetag', () => { depth--; });
  parser.on('opentag', ({ name, attributes }) => {
    depth++;
    if (depth === 1 && name !== 'HealthData') throw new Error('root');
    if (depth !== 2) return;
    const metric = readMetric(name, attributes);
    if (!metric) return;
    const [key, value] = metric;
    if (!Number.isFinite(value) || value < 0) return;
    const { sourceName = '', device = '', startDate = '' } = attributes;
    const date = startDate.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    let source: MovementSource;
    if (/garmin|forerunner/i.test(sourceName + device) || sourceName.trim().toLowerCase() === 'connect') source = 'Garmin';
    else if (/iphone/i.test(sourceName + device)) source = 'iPhone';
    else return;
    const day: MovementDay = days[date] ??= {};
    const previous = day[key];
    // Garmin takes precedence independently for each date and measurement.
    if (previous?.source === 'Garmin' && source === 'iPhone') return;
    day[key] = { source, value: value + (previous?.source === source ? previous.value : 0) };
  });
  const sink = new WritableStream<Uint8Array>({
    write(chunk) { parser.write(decoder.decode(chunk, { stream: true })); },
    close() { parser.write(decoder.decode()).close(); },
  });
  if (zipped) {
    const reader = new ZipReader(new BlobReader(file), { useWebWorkers: false });
    try {
      const files = (await reader.getEntries()).filter(entry => !entry.directory && /\.xml$/i.test(entry.filename)
        && !entry.filename.startsWith('__MACOSX/') && !/cda|clinical-records|workout-routes|electrocardiograms/i.test(entry.filename));
      const entry = files.find(e => /(^|\/)export\.xml$/i.test(e.filename)) ?? (files.length === 1 ? files[0] : undefined);
      if (!entry || entry.directory) throw new Error('entry');
      await entry.getData(sink, { checkSignature: true });
    } finally { await reader.close(); }
  } else {
    await file.stream().pipeTo(sink);
  }
  return days;
}
