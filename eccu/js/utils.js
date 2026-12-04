// Utility helpers for ECCU Engineering Exhibition 2026 Judging Portal
import { RUBRIC, EVENT_METADATA } from "./rubric.js";

export function safe(str) {
  return String(str ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

export function formatDate(ts) {
  if (!ts) return "—";
  const d = new Date(Number(ts));
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

export function formatDateTime(ts) {
  if (!ts) return "—";
  const d = new Date(Number(ts));
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function countWords(text) {
  const trimmed = String(text ?? "").trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Parses and validates a Google Drive PDF link (or direct HTTPS PDF link)
 * and builds an embeddable preview URL.
 */
export function parseDrivePdfUrl(rawUrl) {
  const url = String(rawUrl ?? "").trim();
  if (!url) {
    return { valid: false, reason: "Report URL is required." };
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { valid: false, reason: "Enter a valid HTTPS URL." };
  }
  if (parsed.protocol !== "https:") {
    return { valid: false, reason: "Report URL must use HTTPS." };
  }

  // Match standard Google Drive file URLs:
  // 1) https://drive.google.com/file/d/<FILE_ID>/view...
  // 2) https://drive.google.com/open?id=<FILE_ID>
  // 3) https://drive.google.com/uc?id=<FILE_ID>
  const host = parsed.hostname.toLowerCase();
  if (host === "drive.google.com" || host === "docs.google.com") {
    const pathMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
    const idParam = parsed.searchParams.get("id");
    const fileId = pathMatch?.[1] || idParam;
    if (!fileId) {
      return {
        valid: false,
        reason: "Google Drive link must point to a specific PDF file (/file/d/<ID>/view), not a folder."
      };
    }
    return {
      valid: true,
      isDrive: true,
      fileId,
      previewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
      viewUrl: `https://drive.google.com/file/d/${fileId}/view`
    };
  }

  // Allow direct HTTPS .pdf URLs as fallback
  if (parsed.pathname.toLowerCase().endsWith(".pdf")) {
    return {
      valid: true,
      isDrive: false,
      fileId: null,
      previewUrl: url,
      viewUrl: url
    };
  }

  return {
    valid: false,
    reason: "Provide a valid Google Drive PDF file link (https://drive.google.com/file/d/.../view)."
  };
}

/**
 * Computes official unrounded criterion averages, component totals, final 80-mark score,
 * and tie-breaker metrics per Sections 5.1, 6, and 8 of the ECCU Judging Framework.
 */
export function computeProjectMetrics(project, projectEvalMap = {}, settings = {}) {
  const judgeEntries = Object.entries(projectEvalMap || {}).map(([judgeUid, rec]) => ({
    judgeUid, judgeName: rec.judgeName || judgeUid,
    partA: rec.partA?.status === "submitted" ? rec.partA : null,
    partB: rec.partB?.status === "submitted" ? rec.partB : null
  }));
  function computePartAverages(rubricPart, evalsList, partKey) {
    const criterionAverages = {};
    let sumOfMeans = 0, hasAny = false;
    for (const crit of rubricPart.criteria) {
      const vals = evalsList.map(e => e[partKey]?.scores?.[crit.id])
        .filter(v => typeof v === "number" && Number.isFinite(v));
      if (vals.length) {
        const mean = vals.reduce((a,b)=>a+b,0)/vals.length;
        criterionAverages[crit.id] = mean; sumOfMeans += mean; hasAny = true;
      } else criterionAverages[crit.id] = null;
    }
    return { count: evalsList.length, criterionAverages,
      rawTotal: hasAny ? sumOfMeans : null,
      roundedTotal: hasAny ? Number(sumOfMeans.toFixed(2)) : null };
  }
  const partAEvals=judgeEntries.filter(j=>j.partA), partBEvals=judgeEntries.filter(j=>j.partB);
  const partA=computePartAverages(RUBRIC.partA,partAEvals,"partA");
  const partB=computePartAverages(RUBRIC.partB,partBEvals,"partB");
// A combined score can be calculated once both components have submitted scores.
// The three-judge requirement remains a separate completeness check.
const allPartsAvailable =
  partA.count >= 3 &&
  partB.count >= 3 &&
  partA.rawTotal !== null &&
  partB.rawTotal !== null;

const rawCombined =
  partA.rawTotal !== null && partB.rawTotal !== null
    ? partA.rawTotal + partB.rawTotal
    : null;
  const finalScore=rawCombined!==null ? Number(rawCombined.toFixed(2)) : null;
  const finalPercent=rawCombined!==null ? Number((rawCombined/80*100).toFixed(2)) : null;
  return {project,judgeEntries,partA,partB,allPartsAvailable,rawCombined,finalScore,finalPercent};
}

export function compareProvisionalPartA(a,b) {
  const d=(b.partA.rawTotal??-1)-(a.partA.rawTotal??-1);
  if(Math.abs(d)>1e-6)return d;
  // Existing report-assessment tie-break criteria retained.
  for(const cid of ["a2","a4","a6","a9"]) {
    const x=(b.partA.criterionAverages[cid]??-1)-(a.partA.criterionAverages[cid]??-1);
    if(Math.abs(x)>1e-6)return x;
  }
  return String(a.project.projectId).localeCompare(String(b.project.projectId));
}

export function compareFinalExhibition(a,b) {
  const d=(b.rawCombined??-1)-(a.rawCombined??-1);
  if(Math.abs(d)>1e-6)return d;
  // Tie-break sequence: functionality, testing/results, innovation,
  // design/methodology, then theme and problem understanding.
  const tieCriteria = [
    ["partB", "b3"], ["partB", "b6"], ["partA", "a6"],
    ["partB", "b2"], ["partB", "b1"]
  ];
  for (const [part, cid] of tieCriteria) {
    const x = (b[part].criterionAverages[cid] ?? -1) - (a[part].criterionAverages[cid] ?? -1);
    if (Math.abs(x) > 1e-6) return x;
  }
  return String(a.project.projectId).localeCompare(String(b.project.projectId));
}

/**
 * Downloads a UTF-8 BOM CSV file cleanly in any browser.
 */
export function downloadCSV(filename, rows) {
  const csvContent =
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((cell) => '"' + String(cell ?? "").replace(/"/g, '""') + '"')
          .join(",")
      )
      .join("\r\n");

  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generates and downloads a multi-worksheet Excel-compatible XML Spreadsheet (.xls)
 * so Microsoft Excel, LibreOffice Calc, and Google Sheets open structured multi-tab workbooks cleanly.
 */
export function downloadExcelWorkbook(filename, worksheets) {
  const escapeXml = (val) =>
    String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const sheetsXml = worksheets
    .map((ws) => {
      const rowsXml = ws.rows
        .map((row, rIdx) => {
          const styleId = rIdx === 0 ? ' ss:StyleID="Header"' : "";
          const cellsXml = row
            .map((cell) => {
              const isNum = typeof cell === "number" && Number.isFinite(cell);
              const type = isNum ? "Number" : "String";
              return `<Cell${styleId}><Data ss:Type="${type}">${escapeXml(cell)}</Data></Cell>`;
            })
            .join("");
          return `<Row>${cellsXml}</Row>`;
        })
        .join("");
      return `<Worksheet ss:Name="${escapeXml(ws.name.slice(0, 31))}"><Table>${rowsXml}</Table></Worksheet>`;
    })
    .join("");

  const workbookXml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Font ss:FontName="Calibri" ss:Size="11"/>
  </Style>
  <Style ss:ID="Header">
   <Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#102744" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 ${sheetsXml}
</Workbook>`;

  const blob = new Blob([workbookXml], {
    type: "application/vnd.ms-excel;charset=utf-8;"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
