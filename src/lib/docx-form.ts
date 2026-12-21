import { readFileSync } from "fs";
import path from "path";
import JSZip from "jszip";
import { DOMParser, XMLSerializer, type Element as XmlElement, type Node as XmlNode } from "@xmldom/xmldom";
import type { Activity } from "./types";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const TEMPLATE = path.join(
  process.cwd(),
  "templates",
  "cca4-instructor-coach-attendance.docx",
);

function elements(node: XmlElement | XmlNode, name: string): XmlElement[] {
  const list = (node as XmlElement).getElementsByTagNameNS(W, name);
  return Array.from({ length: list.length }, (_, index) => list.item(index)!);
}

function textOf(node: XmlElement): string {
  return elements(node, "t")
    .map((item) => item.textContent || "")
    .join("")
    .trim();
}

function setCellText(cell: XmlElement, value: string) {
  const texts = elements(cell, "t");
  if (texts.length) {
    texts[0].textContent = value;
    for (const extra of texts.slice(1)) extra.textContent = "";
    return;
  }
  const doc = cell.ownerDocument!;
  const paragraph =
    elements(cell, "p")[0] || cell.appendChild(doc.createElementNS(W, "w:p"));
  const run = doc.createElementNS(W, "w:r");
  const text = doc.createElementNS(W, "w:t");
  text.setAttribute("xml:space", "preserve");
  text.textContent = value;
  run.appendChild(text);
  paragraph.appendChild(run);
}

function clearCell(cell: XmlElement) {
  setCellText(cell, "");
  for (const drawing of elements(cell, "drawing")) {
    drawing.parentNode?.removeChild(drawing);
  }
}

function signatureXml(relId: string, docPrId: number): string {
  return `<w:r xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="900000" cy="360000"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${docPrId}" name="Signature ${docPrId}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${docPrId}" name="signature.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="900000" cy="360000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

function addSignature(cell: XmlElement, relId: string, docPrId: number) {
  clearCell(cell);
  const paragraph =
    elements(cell, "p")[0] ||
    cell.appendChild(cell.ownerDocument!.createElementNS(W, "w:p"));
  const parsed = new DOMParser().parseFromString(
    `<root>${signatureXml(relId, docPrId)}</root>`,
    "text/xml",
  );
  const run = parsed.documentElement?.firstChild;
  if (run) paragraph.appendChild(cell.ownerDocument!.importNode(run, true));
}

function pngFromDataUrl(dataUrl: string): Buffer | null {
  const match = /^data:image\/png;base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  return Buffer.from(match[1], "base64");
}

export async function blankFormBuffer(): Promise<Buffer> {
  return fillCca4Form({
    id: "blank",
    name: "",
    teacherInCharge: "",
    instructorName: "",
    instructorEmail: "",
    venue: "",
    time: "",
    teacherEmail: "",
    driveFileId: "",
    sheetId: "",
    students: [],
    attendance: [],
    sessions: [],
  });
}

export async function fillCca4Form(activity: Activity, source?: Buffer): Promise<Buffer> {
  const zip = await JSZip.loadAsync(source ?? readFileSync(TEMPLATE));
  const xml = await zip.file("word/document.xml")!.async("string");
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const table = elements(doc.documentElement!, "tbl")[0];
  const rows = elements(table, "tr");

  const headerValues = [
    activity.name,
    activity.teacherInCharge,
    activity.instructorName,
    activity.venue,
    activity.time,
  ];
  headerValues.forEach((value, index) => {
    const cells = elements(rows[index + 1], "tc");
    setCellText(cells[1], value);
  });

  const leftover = elements(rows[8], "tc");
  for (let i = 0; i < 4; i++) clearCell(leftover[i]);

  let sessionRows = rows.slice(9);
  while (sessionRows.length < activity.sessions.length) {
    const clone = sessionRows[sessionRows.length - 1].cloneNode(true) as XmlElement;
    table.appendChild(clone);
    sessionRows = elements(table, "tr").slice(9);
  }

  const relsPath = "word/_rels/document.xml.rels";
  let rels = await zip.file(relsPath)!.async("string");
  let contentTypes = await zip.file("[Content_Types].xml")!.async("string");
  if (!contentTypes.includes('Extension="png"')) {
    contentTypes = contentTypes.replace(
      "</Types>",
      '<Default Extension="png" ContentType="image/png"/></Types>',
    );
  }

  let imageIndex = 1;
  let docPrId = 10;
  const nextRel = () => {
    const id = `rIdSig${imageIndex}`;
    imageIndex += 1;
    return id;
  };

  sessionRows.forEach((row, index) => {
    const cells = elements(row, "tc");
    const session = activity.sessions[index];
    for (let i = 0; i < 8; i++) clearCell(cells[i]);
    if (!session) return;
    setCellText(cells[0], session.date);
    setCellText(cells[1], session.arrival);
    setCellText(cells[3], session.departure);
    setCellText(cells[5], session.hours);
    setCellText(cells[6], String(session.studentCount));

    const instructorPng = pngFromDataUrl(session.instructorSignature || "");
    if (instructorPng) {
      const relId = nextRel();
      zip.file(`word/media/signature-${relId}.png`, instructorPng);
      rels = rels.replace(
        "</Relationships>",
        `<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/signature-${relId}.png"/></Relationships>`,
      );
      addSignature(cells[2], relId, docPrId++);
      addSignature(cells[4], relId, docPrId++);
    }

    const teacherPng = pngFromDataUrl(session.teacherSignature || "");
    if (teacherPng) {
      const relId = nextRel();
      zip.file(`word/media/signature-${relId}.png`, teacherPng);
      rels = rels.replace(
        "</Relationships>",
        `<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/signature-${relId}.png"/></Relationships>`,
      );
      addSignature(cells[7], relId, docPrId++);
    }
  });

  zip.file("word/document.xml", new XMLSerializer().serializeToString(doc));
  zip.file(relsPath, rels);
  zip.file("[Content_Types].xml", contentTypes);
  return Buffer.from(await zip.generateAsync({ type: "nodebuffer" }));
}

export function readFormHeaders(buffer: Buffer): Promise<{
  name: string;
  teacherInCharge: string;
  instructorName: string;
  venue: string;
  time: string;
}> {
  return JSZip.loadAsync(buffer).then(async (zip) => {
    const xml = await zip.file("word/document.xml")!.async("string");
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    const rows = elements(doc.documentElement!, "tr");
    const value = (rowIndex: number) => textOf(elements(rows[rowIndex], "tc")[1]);
    return {
      name: value(1),
      teacherInCharge: value(2),
      instructorName: value(3),
      venue: value(4),
      time: value(5),
    };
  });
}
