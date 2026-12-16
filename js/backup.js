const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isPrize = value => typeof value === "string" && /^\d{0,5}$/.test(value);
const optional = (object, key, check) => object[key] === undefined || check(object[key]);
const isAmount = value => (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) &&
  Number.isFinite(Number(value)) && Number(value) >= 0;
const isTicket = ticket => isRecord(ticket) && typeof ticket.number === "string" && /^\d{5}$/.test(ticket.number) &&
  ["origin", "person", "note"].every(key => optional(ticket, key, value => typeof value === "string")) &&
  ["amount", "commission", "given", "received"].every(key => optional(ticket, key, isAmount)) &&
  optional(ticket, "pedrea", value => typeof value === "boolean");
const isPrizeList = value => isPrize(value) || (Array.isArray(value) && value.every(isPrize));
const isYear = year => isRecord(year) && Array.isArray(year.tickets) && year.tickets.every(isTicket) &&
  ["first", "second", "third"].every(key => optional(year, key, isPrize)) &&
  ["fourth", "fifth"].every(key => optional(year, key, isPrizeList)) &&
  optional(year, "pedrea", value => Array.isArray(value) && value.every(isPrize));

export function parseBackup(text) {
  let backup;
  try {
    backup = JSON.parse(text);
  } catch {
    throw new Error("El archivo no contiene un JSON válido.");
  }
  if (!isRecord(backup)) throw new Error("El archivo no tiene el formato de una copia de lotería.");
  const entries = Object.entries(backup).filter(([key]) => /^\d{4}$/.test(key));
  if (!entries.length) throw new Error("La copia no contiene ningún año.");
  for (const [year, value] of entries) {
    if (!isYear(value)) throw new Error(`Los datos del año ${year} no tienen un formato válido.`);
  }
  return Object.fromEntries(entries);
}

export function mergeImportedYears(current, imported) {
  if (!isRecord(current)) throw new Error("Los datos guardados en la nube no tienen un formato válido.");
  return { ...current, ...imported };
}
