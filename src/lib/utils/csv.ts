import type { ActiveAlert, EventLogEntry, TelemetryReading } from '../../types/power';
import { formatDuration } from './format';

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsv(headers: string[], rows: (string | number | boolean | null | undefined)[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\r\n');
}

export function downloadCsv(filename: string, csvContent: string): void {
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportReadingsCsv(readings: TelemetryReading[], filename?: string): number {
  const headers = [
    'Timestamp (ISO)',
    'Device ID',
    'Voltage (V)',
    'Current (A)',
    'Power Factor',
    'Power (W)',
    'Frequency (Hz)',
    'Energy Delta (kWh)',
    'Cumulative Energy (kWh)',
    'PQI (%)',
    'Status',
    'Data Source',
    'Simulated',
  ];
  const rows = readings.map((r) => [
    new Date(r.timestamp).toISOString(),
    r.deviceId,
    r.voltageV.toFixed(2),
    r.currentA.toFixed(2),
    r.powerFactor.toFixed(3),
    r.powerW.toFixed(1),
    r.frequencyHz.toFixed(3),
    r.energyKwhDelta.toFixed(6),
    r.energyKwhCumulative.toFixed(4),
    r.pqiScore,
    r.status.toUpperCase(),
    r.sourceLabel,
    r.simulated ? 'YES' : 'NO',
  ]);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  downloadCsv(filename ?? `powerwatch-readings-${stamp}.csv`, buildCsv(headers, rows));
  return rows.length;
}

export function exportAlertsCsv(alerts: ActiveAlert[], filename?: string): number {
  const headers = [
    'Alert ID',
    'Device',
    'Severity',
    'Category',
    'Parameter',
    'Title',
    'Status',
    'Acknowledged',
    'Start Time (ISO)',
    'End Time (ISO)',
    'Duration',
    'Trigger Value',
    'Peak Value',
    'Unit',
    'Threshold',
    'Likely Cause',
    'Simulated',
  ];
  const rows = alerts.map((a) => [
    a.id,
    a.deviceName,
    a.severity.toUpperCase(),
    a.category,
    a.parameter,
    a.title,
    a.resolved ? 'RESOLVED' : 'ACTIVE',
    a.acknowledged ? 'YES' : 'NO',
    new Date(a.startTime).toISOString(),
    a.endTime ? new Date(a.endTime).toISOString() : '',
    formatDuration(a.durationSec),
    a.triggerValue.toFixed(2),
    a.peakValue.toFixed(2),
    a.unit,
    a.thresholdLabel,
    a.likelyCause,
    a.simulated ? 'YES' : 'NO',
  ]);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  downloadCsv(filename ?? `powerwatch-alerts-${stamp}.csv`, buildCsv(headers, rows));
  return rows.length;
}

export function exportEventsCsv(events: EventLogEntry[], filename?: string): number {
  const headers = [
    'Timestamp (ISO)',
    'Device',
    'Severity',
    'Category',
    'Parameter',
    'Detected Condition',
    'Simulated',
    'Metadata',
  ];
  const rows = events.map((e) => [
    new Date(e.timestamp).toISOString(),
    e.deviceName,
    e.severity.toUpperCase(),
    e.category,
    e.parameter,
    e.message,
    e.simulated ? 'YES' : 'NO',
    e.metadata ?? '',
  ]);
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
  downloadCsv(filename ?? `powerwatch-events-${stamp}.csv`, buildCsv(headers, rows));
  return rows.length;
}
