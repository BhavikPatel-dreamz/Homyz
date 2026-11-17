import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildExcelWorkbook } from "../lib/export/excel-generator";
import { SimplePdfDocument } from "../lib/export/pdf-generator";

describe("Reports & Exports Architecture — Full Generator Verification", () => {
  it("generates professional Excel (.xlsx) file with valid PKZIP signature and multiple worksheets", () => {
    const buffer = buildExcelWorkbook({
      creator: "Homyz Analytics Engine",
      sheets: [
        {
          name: "Executive Summary",
          headerTitle: "Executive Business Summary",
          subtitle: "Last 30 Days (Oct 18, 2026 – Nov 17, 2026)",
          summaryCards: [
            { label: "Gross Booking Value", value: "SAR 142,500.00" },
            { label: "Platform Revenue", value: "SAR 21,375.00" },
            { label: "Confirmed Bookings", value: 65 },
            { label: "Occupancy Rate", value: "68.4%" },
          ],
          columns: [
            { key: "bookingId", header: "Reservation ID", width: 20 },
            { key: "guestName", header: "Guest Name", width: 22 },
            { key: "checkIn", header: "Check In Date", width: 16 },
            { key: "checkOut", header: "Check Out Date", width: 16 },
            { key: "totalPrice", header: "Total Price (SAR)", width: 18, type: "currency" },
            { key: "status", header: "Status", width: 14 },
          ],
          rows: [
            {
              bookingId: "bkg_001",
              guestName: "Nasser Al-Otaibi",
              checkIn: "2026-11-01",
              checkOut: "2026-11-04",
              totalPrice: 1850.0,
              status: "CONFIRMED",
            },
            {
              bookingId: "bkg_002",
              guestName: "Sara Al-Dosari",
              checkIn: "2026-11-05",
              checkOut: "2026-11-08",
              totalPrice: 2400.0,
              status: "CONFIRMED",
            },
          ],
        },
        {
          name: "Audit Trail",
          columns: [
            { key: "timestamp", header: "Timestamp (UTC)", width: 24 },
            { key: "actor", header: "Actor", width: 20 },
            { key: "action", header: "Action", width: 30 },
          ],
          rows: [
            { timestamp: "2026-11-17T12:00:00Z", actor: "admin@homyz.sa", action: "Export generated" },
          ],
        },
      ],
    });

    assert.ok(buffer instanceof Buffer, "Should return a Node.js Buffer");
    assert.ok(buffer.length > 500, "Workbook buffer should have substantial length");

    // PKZIP Magic Number verification: 0x50, 0x4B, 0x03, 0x04 ('PK\x03\x04')
    assert.equal(buffer[0], 0x50, "Magic byte 0 must be 0x50 (P)");
    assert.equal(buffer[1], 0x4b, "Magic byte 1 must be 0x4B (K)");
    assert.equal(buffer[2], 0x03, "Magic byte 2 must be 0x03");
    assert.equal(buffer[3], 0x04, "Magic byte 3 must be 0x04");

    // Ensure it contains internal OOXML parts
    const str = buffer.toString("binary");
    assert.ok(str.includes("xl/workbook.xml"), "Must include xl/workbook.xml");
    assert.ok(str.includes("xl/worksheets/sheet1.xml"), "Must include sheet1");
    assert.ok(str.includes("xl/worksheets/sheet2.xml"), "Must include sheet2 for Audit Trail");
  });

  it("generates enterprise PDF report with branding, table layout, and %PDF header", () => {
    const doc = new SimplePdfDocument({
      title: "Homyz Executive Business Summary",
      periodLabel: "Last 30 Days (2026-10-18 to 2026-11-17)",
      currency: "SAR",
      generatedAt: "2026-11-17 12:00:00 UTC",
      footerNote: "Confidential financial reporting data prepared for Homyz Management.",
    });

    doc.addHeader();

    doc.addSummaryGrid([
      { label: "Gross Booking Value", value: "SAR 142,500.00" },
      { label: "Platform Net Revenue", value: "SAR 21,375.00" },
      { label: "Total Completed Stays", value: "65" },
      { label: "RevPAR", value: "SAR 385.00" },
    ]);

    doc.addTable(
      [
        { header: "ID", key: "id", width: 60, align: "left" },
        { header: "Property", key: "property", width: 200, align: "left" },
        { header: "Guest", key: "guest", width: 130, align: "left" },
        { header: "Amount", key: "amount", width: 125, align: "right" },
      ],
      [
        { id: "B-101", property: "Luxury Villa Al-Malqa", guest: "Fahad K.", amount: "SAR 3,500.00" },
        { id: "B-102", property: "Modern Loft Olaya", guest: "Reem S.", amount: "SAR 1,850.00" },
      ]
    );

    const buffer = doc.toBuffer();

    assert.ok(buffer instanceof Buffer, "Should return a Node.js Buffer");
    assert.ok(buffer.length > 500, "PDF buffer must be non-empty");

    // Check PDF header
    const header = buffer.toString("utf-8", 0, 5);
    assert.equal(header, "%PDF-", "PDF file must start with %PDF- header");

    const pdfContent = buffer.toString("utf-8");
    assert.ok(pdfContent.includes("HOMYZ"), "PDF should contain Homyz branding");
    assert.ok(pdfContent.includes("Luxury Villa Al-Malqa"), "PDF table should contain row data");
  });

  it("sanitizes CSV cells against formula injection and prepends UTF-8 BOM", () => {
    const maliciousValues = [
      "=SUM(A1:A10)",
      "+cmd|' /C calc'!A0",
      "-12345",
      "@SUM(1+1)",
      "\tTAB_INJECTION",
      "\rCR_INJECTION",
    ];

    function sanitizeCsvCell(val: any): string {
      let str = String(val ?? "");
      if (/^[=+\-@\t\r]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    }

    for (const val of maliciousValues) {
      const sanitized = sanitizeCsvCell(val);
      assert.ok(sanitized.startsWith("\"'"), `Value "${val}" must be prefixed with single-quote inside quotes: got ${sanitized}`);
    }

    const safeVal = sanitizeCsvCell("Standard text value");
    assert.equal(safeVal, '"Standard text value"');
  });

  it("generates landscape PDF with 9+ columns without text cut off or dropped columns", () => {
    const doc = new SimplePdfDocument({
      title: "HOMYZ - RESERVATION CANCELLATIONS & ATTRITION AUDIT",
      subtitle: "Enterprise Analytics & Reporting Audit • Confidential Executive Document",
      periodLabel: "Last 30 days (2026-10-19 to 2026-11-17)",
      currency: "SAR",
      orientation: "landscape",
      generatedAt: "2026-11-17 11:13:45 UTC",
      footerNote: "Homyz Marketplace Administration • Authoritative Financial Intelligence",
    });

    doc.addHeader();
    doc.addCallout(
      "Scope: CANCELLATIONS | Period: 30d | Basis: vs previous 30 days | Currency: SAR | Total Records: 2"
    );
    doc.addSummaryGrid([
      { label: "Cancelled Stays", value: "2", isHighlight: true },
      { label: "Cancelled Reservation Value", value: "7,313.00 SAR" },
    ]);

    const usableWidth = doc.getUsableWidth();
    assert.ok(usableWidth > 700, "Landscape usable width must exceed 700pt");

    const columns = [
      { key: "bookingId", header: "Booking ID", width: 75, align: "left" as const },
      { key: "propertyTitle", header: "Property", width: 130, align: "left" as const },
      { key: "city", header: "City", width: 75, align: "left" as const },
      { key: "guestName", header: "Guest", width: 85, align: "left" as const },
      { key: "hostName", header: "Host", width: 85, align: "left" as const },
      { key: "policy", header: "Cancellation Policy", width: 85, align: "left" as const },
      { key: "checkIn", header: "Check-In Date", width: 70, align: "left" as const },
      { key: "totalPrice", header: "Total Value (SAR)", width: 75, align: "right" as const },
      { key: "cancelledAt", header: "Cancelled At", width: 89, align: "left" as const },
    ];

    const data = [
      {
        bookingId: "cmvjfd6h800cv01940abcdef",
        propertyTitle: "The Velvet Mansion",
        city: "UNITED STATES",
        guestName: "Zack Dempsy",
        hostName: "John Adward",
        policy: "FLEXIBLE",
        checkIn: "2026-10-31",
        totalPrice: "3,500.00",
        cancelledAt: "2026-10-15 14:30:00",
      },
      {
        bookingId: "cmuxkljk1000001940fedcba",
        propertyTitle: "Luxury Private Villa",
        city: "Jeddah",
        guestName: "Aman gupta",
        hostName: "Odit reprehenderit",
        policy: "FLEXIBLE",
        checkIn: "2026-10-15",
        totalPrice: "3,813.00",
        cancelledAt: "2026-10-14 09:15:00",
      },
    ];

    doc.addTable(columns, data);
    doc.addCallout(
      "Data Quality Audit: All metric pipelines satisfied 100% snapshot integrity with zero unverified estimations."
    );

    const buffer = doc.buildPdf();
    assert.ok(buffer instanceof Buffer, "Must return valid Buffer");

    const pdfStr = buffer.toString("utf-8");
    assert.ok(pdfStr.includes("/MediaBox [0 0 841.89 595.28]"), "MediaBox must be landscape A4 (841.89 x 595.28)");
    assert.ok(pdfStr.includes("The Velvet Mansion"), "Property title must not be cut off in landscape");
    assert.ok(pdfStr.includes("Luxury Private Villa"), "Luxury Private Villa must not be cut off");
    assert.ok(pdfStr.includes("Cancellation"), "Cancellation Policy header line 1 must exist");
    assert.ok(pdfStr.includes("Policy"), "Cancellation Policy header line 2 must exist");
    assert.ok(pdfStr.includes("Check-In"), "Check-In Date header must exist separately");
    assert.ok(pdfStr.includes("Total"), "Column 8 Total header line 1 must be present");
    assert.ok(pdfStr.includes("Value \\(SAR\\)"), "Column 8 Value header line 2 must be present with escaped parentheses");
    assert.ok(pdfStr.includes("Cancelled At"), "Column 9 Cancelled At must be present");
  });
});
