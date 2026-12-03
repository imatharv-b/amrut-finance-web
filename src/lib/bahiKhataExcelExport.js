import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { formatDate } from './dateUtils';

export async function exportBahiKhataExcel({
  companyName = 'AMRUT BIOCHEM',
  fromDate = '',
  toDate = '',
  typeLabel = 'Cash / UPI, Online and Cheque',
  searchQuery = '',
  incomingRows = [],
  outgoingRows = []
}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = companyName;
  wb.created = new Date();

  const ws = wb.addWorksheet('Bahi Khata', {
    properties: { tabColor: { argb: 'FFD97706' } },
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: 'frozen', ySplit: 6 }]
  });

  // Column widths: A-D (Incoming), E-H (Outgoing)
  ws.columns = [
    { width: 13 }, // A: Inc Date
    { width: 16 }, // B: Inc Amount
    { width: 11 }, // C: Inc Type
    { width: 38 }, // D: Inc Description / Party
    { width: 13 }, // E: Out Date
    { width: 16 }, // F: Out Amount
    { width: 11 }, // G: Out Type
    { width: 38 }  // H: Out Description / Party
  ];

  const thinBorder = { style: 'thin', color: { argb: 'FFCBD5E1' } };
  const medDivider = { style: 'medium', color: { argb: 'FF64748B' } };
  const darkBorder = { style: 'medium', color: { argb: 'FF334155' } };

  // Row 1: Company Name
  ws.mergeCells('A1:H1');
  const r1 = ws.getCell('A1');
  r1.value = (companyName || 'AMRUT BIOCHEM').toUpperCase();
  r1.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FF1E293B' } };
  r1.alignment = { horizontal: 'center', vertical: 'middle' };
  r1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
  ws.getRow(1).height = 28;

  // Row 2: Title
  ws.mergeCells('A2:H2');
  const r2 = ws.getCell('A2');
  r2.value = 'BAHI KHATA — INCOMING (आवक) & OUTGOING (जावक)';
  r2.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF475569' } };
  r2.alignment = { horizontal: 'center', vertical: 'middle' };
  r2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  ws.getRow(2).height = 22;

  // Row 3: Filter Metadata
  ws.mergeCells('A3:B3');
  ws.getCell('A3').value = `From Date: ${fromDate ? formatDate(fromDate) : 'All'}`;
  ws.mergeCells('C3:D3');
  ws.getCell('C3').value = `To Date: ${toDate ? formatDate(toDate) : 'All'}`;
  ws.mergeCells('E3:F3');
  ws.getCell('E3').value = `Type: ${typeLabel}`;
  ws.mergeCells('G3:H3');
  ws.getCell('G3').value = searchQuery ? `Search: "${searchQuery}"` : `Generated: ${formatDate(new Date().toISOString().split('T')[0])}`;

  for (let c = 1; c <= 8; c++) {
    const cell = ws.getCell(3, c);
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF334155' } };
    cell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.border = { top: thinBorder, bottom: thinBorder, left: thinBorder, right: thinBorder };
  }
  ws.getRow(3).height = 22;

  // Row 4: Spacer
  ws.getRow(4).height = 8;

  // Row 5: Section Headers
  ws.mergeCells('A5:D5');
  const incHeader = ws.getCell('A5');
  incHeader.value = 'INCOMING (आवक)';
  incHeader.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  incHeader.alignment = { horizontal: 'center', vertical: 'middle' };
  incHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };

  ws.mergeCells('E5:H5');
  const outHeader = ws.getCell('E5');
  outHeader.value = 'OUTGOING (जावक)';
  outHeader.font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FFFFFFFF' } };
  outHeader.alignment = { horizontal: 'center', vertical: 'middle' };
  outHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE11D48' } };

  for (let c = 1; c <= 8; c++) {
    ws.getCell(5, c).border = {
      top: darkBorder,
      bottom: thinBorder,
      left: c === 1 ? darkBorder : thinBorder,
      right: c === 4 ? medDivider : c === 8 ? darkBorder : thinBorder
    };
  }
  ws.getRow(5).height = 24;

  // Row 6: Column Headers
  const headers = [
    'Date', 'Amount (₹)', 'Type', 'Description / Party',
    'Date', 'Amount (₹)', 'Type', 'Description / Party'
  ];
  headers.forEach((h, idx) => {
    const col = idx + 1;
    const cell = ws.getCell(6, col);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E293B' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: col <= 4 ? 'FFD1FAE5' : 'FFFFE4E6' } };
    cell.alignment = {
      horizontal: col === 2 || col === 6 ? 'right' : col === 3 || col === 7 ? 'center' : 'left',
      vertical: 'middle'
    };
    cell.border = {
      top: thinBorder,
      bottom: darkBorder,
      left: col === 1 ? darkBorder : thinBorder,
      right: col === 4 ? medDivider : col === 8 ? darkBorder : thinBorder
    };
  });
  ws.getRow(6).height = 22;

  // Data Rows
  const startDataRow = 7;
  const maxRows = Math.max(incomingRows.length, outgoingRows.length, 1);

  for (let i = 0; i < maxRows; i++) {
    const r = startDataRow + i;
    const inc = incomingRows[i];
    const out = outgoingRows[i];
    const isAlt = i % 2 === 1;
    const rowBg = isAlt ? 'FFF8FAFC' : 'FFFFFFFF';

    if (inc) {
      ws.getCell(r, 1).value = formatDate(inc.date);
      ws.getCell(r, 2).value = Number(inc.amount || 0);
      ws.getCell(r, 3).value = inc.type || 'Cash';
      ws.getCell(r, 4).value = inc.description || '';
    }
    if (out) {
      ws.getCell(r, 5).value = formatDate(out.date);
      ws.getCell(r, 6).value = Number(out.amount || 0);
      ws.getCell(r, 7).value = out.type || 'Cash';
      ws.getCell(r, 8).value = out.description || '';
    }

    for (let c = 1; c <= 8; c++) {
      const cell = ws.getCell(r, c);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: c === 2 || c === 6,
        color: {
          argb: c === 2 ? 'FF047857' : c === 6 ? 'FFBE123C' : 'FF1E293B'
        }
      };
      if (c === 2 || c === 6) {
        cell.numFmt = '₹#,##0.00';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else if (c === 3 || c === 7) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      }
      cell.border = {
        top: thinBorder,
        bottom: thinBorder,
        left: c === 1 ? darkBorder : thinBorder,
        right: c === 4 ? medDivider : c === 8 ? darkBorder : thinBorder
      };
    }
    ws.getRow(r).height = 20;
  }

  const endDataRow = startDataRow + maxRows - 1;

  // Footer Row 1: Total (A) and Total (B)
  const totalRow = endDataRow + 1;
  ws.getCell(totalRow, 1).value = 'Total (A) :';
  ws.getCell(totalRow, 2).value = { formula: `SUM(B${startDataRow}:B${endDataRow})` };
  ws.getCell(totalRow, 4).value = `${incomingRows.length} Incoming entry(ies)`;
  ws.getCell(totalRow, 5).value = 'Total (B) :';
  ws.getCell(totalRow, 6).value = { formula: `SUM(F${startDataRow}:F${endDataRow})` };
  ws.getCell(totalRow, 8).value = `${outgoingRows.length} Outgoing entry(ies)`;

  for (let c = 1; c <= 8; c++) {
    const cell = ws.getCell(totalRow, c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
    cell.font = {
      name: 'Calibri',
      size: 11,
      bold: c !== 4 && c !== 8,
      color: { argb: c === 2 ? 'FF047857' : c === 6 ? 'FFBE123C' : 'FF1E293B' }
    };
    if (c === 2 || c === 6) {
      cell.numFmt = '₹#,##0.00';
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    } else {
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    }
    cell.border = {
      top: darkBorder,
      bottom: thinBorder,
      left: c === 1 ? darkBorder : thinBorder,
      right: c === 4 ? medDivider : c === 8 ? darkBorder : thinBorder
    };
  }
  ws.getRow(totalRow).height = 24;

  // Footer Row 2: B1 Cash in Hand (Difference Amount) (A - B)
  const b1Row = totalRow + 1;
  ws.getCell(b1Row, 4).value = 'A = C';
  ws.getCell(b1Row, 5).value = 'B1 :';
  ws.getCell(b1Row, 6).value = { formula: `B${totalRow}-F${totalRow}` };
  ws.getCell(b1Row, 8).value = 'Cash in Hand (Difference Amount) (A - B)';

  for (let c = 1; c <= 8; c++) {
    const cell = ws.getCell(b1Row, c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
    cell.font = {
      name: 'Calibri',
      size: 11,
      bold: true,
      color: { argb: c === 6 ? 'FFB45309' : 'FF1E293B' }
    };
    if (c === 6) {
      cell.numFmt = '₹#,##0.00';
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    } else {
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    }
    cell.border = {
      top: thinBorder,
      bottom: thinBorder,
      left: c === 1 ? darkBorder : thinBorder,
      right: c === 4 ? medDivider : c === 8 ? darkBorder : thinBorder
    };
  }
  ws.getRow(b1Row).height = 24;

  // Footer Row 3: C = C (MATCHED)
  const cRow = b1Row + 1;
  ws.getCell(cRow, 1).value = 'C :';
  ws.getCell(cRow, 2).value = { formula: `B${totalRow}` };
  ws.getCell(cRow, 4).value = '<--- MATCHED (A = C)';
  ws.getCell(cRow, 5).value = 'C :';
  ws.getCell(cRow, 6).value = { formula: `F${totalRow}+F${b1Row}` };
  ws.getCell(cRow, 8).value = '(B + B1) ---> ACCOUNT MATCHED';

  for (let c = 1; c <= 8; c++) {
    const cell = ws.getCell(cRow, c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cell.font = {
      name: 'Calibri',
      size: 11,
      bold: true,
      color: { argb: c === 4 || c === 8 ? 'FF047857' : 'FF0F172A' }
    };
    if (c === 2 || c === 6) {
      cell.numFmt = '₹#,##0.00';
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    } else if (c === 4) {
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
    } else {
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    }
    cell.border = {
      top: thinBorder,
      bottom: darkBorder,
      left: c === 1 ? darkBorder : thinBorder,
      right: c === 4 ? medDivider : c === 8 ? darkBorder : thinBorder
    };
  }
  ws.getRow(cRow).height = 26;

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const dateSuffix = new Date().toISOString().slice(0, 10);
  saveAs(blob, `Bahi_Khata_${dateSuffix}.xlsx`);
}
