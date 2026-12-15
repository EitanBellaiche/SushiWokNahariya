export type Translation = (source: string, ...values: (string | number | undefined)[]) => string;

export function interpolate(source: string, ...values: (string | number | undefined)[]) {
  return source.replace(/\{(\d+)\}/g, (match, index) => values[index] === undefined ? match : String(values[index]));
}
