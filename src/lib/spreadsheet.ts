import { inflateRawSync } from "node:zlib";
import { csvObjects, parseCsv } from "@/lib/csv";

function u16(buf: Buffer, offset: number) {
  return buf.readUInt16LE(offset);
}

function u32(buf: Buffer, offset: number) {
  return buf.readUInt32LE(offset);
}

function unzip(buffer: Buffer) {
  const files = new Map<string, Buffer>();
  let eocd = buffer.length - 22;
  while (eocd >= 0 && u32(buffer, eocd) !== 0x06054b50) eocd -= 1;
  if (eocd < 0) throw new Error("That Excel file could not be read.");
  const entries = u16(buffer, eocd + 10);
  let offset = u32(buffer, eocd + 16);
  for (let i = 0; i < entries; i++) {
    if (u32(buffer, offset) !== 0x02014b50) throw new Error("That Excel file could not be read.");
    const method = u16(buffer, offset + 10);
    const compressed = u32(buffer, offset + 20);
    const nameLen = u16(buffer, offset + 28);
    const extraLen = u16(buffer, offset + 30);
    const commentLen = u16(buffer, offset + 32);
    const local = u32(buffer, offset + 42);
    const name = buffer.subarray(offset + 46, offset + 46 + nameLen).toString("utf8");
    const localName = u16(buffer, local + 26);
    const localExtra = u16(buffer, local + 28);
    const dataStart = local + 30 + localName + localExtra;
    const payload = buffer.subarray(dataStart, dataStart + compressed);
    const content = method === 0 ? payload : method === 8 ? inflateRawSync(payload) : null;
    if (!content) throw new Error("That Excel file uses an unsupported compression method.");
    files.set(name.replace(/\\/g, "/"), content);
    offset += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

function xmlText(value: string) {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function sharedStrings(xml: string) {
  return [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((match) =>
    [...match[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((part) => xmlText(part[1])).join(""),
  );
}

function colIndex(cell: string) {
  const letters = cell.replace(/\d+/g, "");
  let index = 0;
  for (const letter of letters) index = index * 26 + (letter.charCodeAt(0) - 64);
  return index - 1;
}

function sheetRows(xml: string, strings: string[]) {
  const rows: string[][] = [];
  for (const rowMatch of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const row: string[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
      const attrs = cellMatch[1];
      const body = cellMatch[2];
      const ref = /r="([A-Z]+\d+)"/.exec(attrs)?.[1] ?? "";
      const type = /t="([^"]+)"/.exec(attrs)?.[1] ?? "";
      const raw = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body)?.[1] ?? /<t\b[^>]*>([\s\S]*?)<\/t>/.exec(body)?.[1] ?? "";
      const value = type === "s" ? strings[Number(raw)] ?? "" : xmlText(raw);
      const index = ref ? colIndex(ref) : row.length;
      while (row.length < index) row.push("");
      row[index] = value.trim();
    }
    if (row.some((value) => value)) rows.push(row);
  }
  return rows;
}

function objectsFromRows(rows: string[][]) {
  if (rows.length < 2) return { headers: rows[0] ?? [], records: [] as Record<string, string>[] };
  const headers = rows[0].map((header) => header.trim()).filter(Boolean);
  const records = rows.slice(1).map((row) => {
    const record: Record<string, string> = {};
    headers.forEach((header, index) => {
      record[header] = row[index] ?? "";
    });
    return record;
  });
  return { headers, records };
}

export async function spreadsheetObjects(file: File) {
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv") || file.type === "text/csv") {
    return csvObjects(await file.text());
  }
  if (name.endsWith(".xlsx") || name.endsWith(".xlsm")) {
    const files = unzip(Buffer.from(await file.arrayBuffer()));
    const strings = sharedStrings(files.get("xl/sharedStrings.xml")?.toString("utf8") ?? "");
    const sheetName = [...files.keys()].find((key) => /^xl\/worksheets\/sheet\d+\.xml$/.test(key));
    if (!sheetName) throw new Error("The Excel file has no worksheet.");
    return objectsFromRows(sheetRows(files.get(sheetName)!.toString("utf8"), strings));
  }
  if (name.endsWith(".xls")) {
    throw new Error("Save the .xls file as .xlsx or CSV, then import again.");
  }
  throw new Error("Upload a CSV or Excel (.xlsx) file.");
}

export function spreadsheetHeadersFromCsv(text: string) {
  return parseCsv(text)[0] ?? [];
}
