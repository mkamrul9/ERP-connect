export interface CsvColumn {
  key: string;
  label: string;
}
export function buildCsv(rows: Record<string, unknown>[], columns: CsvColumn[]): string {
  const cell = (value: unknown) => {
    let text = String(value ?? '');
    if (/^\s*[=+@\-\t\r\n]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  return [columns.map(column => cell(column.label)).join(','), ...rows.map(row => columns.map(column => cell(row[column.key])).join(','))].join('\r\n');
}
export function downloadCsv(rows: Record<string, unknown>[], columns: CsvColumn[], filename: string) {
  const url = URL.createObjectURL(new Blob(['\uFEFF' + buildCsv(rows, columns)], {
    type: 'text/csv;charset=utf-8;'
  }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
