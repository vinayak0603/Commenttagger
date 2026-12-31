import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

function cleanPdfText(str = "") {
  // Replace non-printable / emoji glyphs so standard PDF fonts never render garbled boxes
  return String(str ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Generates and directly downloads a clean, multi-page A4 corporate PDF report
 * with zero cut-off rows, automatic pagination, repeating headers, and page numbers.
 */
export function exportMovieReportAsPdf({ movie, aggregated, aiReport }) {
  if (!movie || !aggregated) return;

  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  let y = margin;

  const s = aggregated.sentiment || {};
  const t = aggregated.totals || {};
  const ai = aiReport || null;
  const dateStr = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const ensureSpace = (needed = 24) => {
    if (y + needed > pageH - 18) {
      doc.addPage();
      y = margin + 2;
    }
  };

  const sectionTitle = (num, title) => {
    ensureSpace(16);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(30, 64, 175); // blue-800
    doc.text(`${num}. ${title.toUpperCase()}`, margin, y);
    y += 2;
    doc.setDrawColor(30, 64, 175);
    doc.setLineWidth(0.4);
    doc.line(margin, y, pageW - margin, y);
    y += 5;
  };

  const tableDefaults = {
    margin: { left: margin, right: margin, bottom: 16 },
    theme: "grid",
    rowPageBreak: "avoid",
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2.4,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: [30, 64, 175], // blue-800
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
      halign: "left",
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  };

  // --- HEADER ---
  doc.setFillColor(30, 64, 175);
  doc.rect(0, 0, pageW, 28, "F");

  doc.setTextColor(219, 234, 254);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("MOVIE AUDIENCE INTELLIGENCE REPORT", margin, 9);

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text(cleanPdfText(movie.movieName || "Movie Report"), margin, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const subParts = [];
  if (movie.releaseDate) subParts.push(`Release: ${movie.releaseDate}`);
  subParts.push(`Generated: ${dateStr}`);
  subParts.push(`Sources: ${t.sourcesCount || 0}`);
  subParts.push(`Comments: ${(t.totalComments || 0).toLocaleString()}`);
  doc.text(subParts.join("  |  "), margin, 24);

  y = 35;

  // --- 01. EXECUTIVE SENTIMENT OVERVIEW ---
  sectionTitle("01", "Executive Sentiment Overview");
  const kpiW = (contentW - 9) / 4;
  const kpis = [
    { label: "POSITIVE", val: `${s.positivePct || 0}%`, sub: `${(s.positive || 0).toLocaleString()} comments`, color: [4, 120, 87] },
    { label: "NEGATIVE", val: `${s.negativePct || 0}%`, sub: `${(s.negative || 0).toLocaleString()} comments`, color: [185, 28, 28] },
    { label: "NEUTRAL / MIXED", val: `${(s.neutralPct || 0) + (s.mixedPct || 0)}%`, sub: `${((s.neutral || 0) + (s.mixed || 0)).toLocaleString()} comments`, color: [180, 83, 9] },
    { label: "TOTAL ANALYZED", val: (t.totalComments || 0).toLocaleString(), sub: `${(t.uniqueComments || 0).toLocaleString()} unique`, color: [30, 64, 175] },
  ];

  kpis.forEach((k, i) => {
    const x = margin + i * (kpiW + 3);
    doc.setFillColor(250, 248, 245);
    doc.setDrawColor(30, 64, 175);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, kpiW, 18, 1.5, 1.5, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(k.label, x + 3, y + 5);
    doc.setFontSize(13.5);
    doc.setTextColor(...k.color);
    doc.text(k.val, x + 3, y + 11.5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(k.sub, x + 3, y + 15.8);
  });
  y += 22;

  // Sentiment Stacked Bar
  const barH = 5.5;
  let bx = margin;
  const segments = [
    { pct: s.positivePct || 0, color: [5, 150, 105] },
    { pct: s.mixedPct || 0, color: [217, 119, 6] },
    { pct: s.neutralPct || 0, color: [148, 163, 184] },
    { pct: s.negativePct || 0, color: [220, 38, 38] },
  ];
  for (const seg of segments) {
    const sw = (contentW * seg.pct) / 100;
    if (sw > 0) {
      doc.setFillColor(...seg.color);
      doc.rect(bx, y, sw, barH, "F");
      bx += sw;
    }
  }
  doc.setDrawColor(30, 64, 175);
  doc.setLineWidth(0.25);
  doc.rect(margin, y, contentW, barH, "S");
  y += barH + 8;

  // --- 02. AI EXECUTIVE SUMMARY ---
  if (ai) {
    sectionTitle("02", "AI Executive Summary & Key Findings");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    const hlLines = doc.splitTextToSize(cleanPdfText(ai.headline || ""), contentW);
    ensureSpace(hlLines.length * 4.5 + 10);
    doc.text(hlLines, margin, y);
    y += hlLines.length * 4.5 + 2;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const sumLines = doc.splitTextToSize(cleanPdfText(ai.executive_summary || ""), contentW);
    ensureSpace(sumLines.length * 4 + 6);
    doc.text(sumLines, margin, y);
    y += sumLines.length * 4 + 3;

    if (Array.isArray(ai.key_findings) && ai.key_findings.length > 0) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(15, 23, 42);
      doc.text("Key Findings:", margin, y);
      y += 4;
      doc.setFont("helvetica", "normal");
      for (const f of ai.key_findings) {
        const lines = doc.splitTextToSize(`- ${cleanPdfText(f)}`, contentW - 3);
        ensureSpace(lines.length * 3.8 + 2);
        doc.text(lines, margin + 2, y);
        y += lines.length * 3.8 + 1;
      }
      y += 3;
    }

    if (Array.isArray(ai.unexpected_discoveries) && ai.unexpected_discoveries.length > 0) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.text("Unexpected Discoveries:", margin, y);
      y += 4;
      doc.setFont("helvetica", "normal");
      for (const d of ai.unexpected_discoveries) {
        const lines = doc.splitTextToSize(`- ${cleanPdfText(d)}`, contentW - 3);
        ensureSpace(lines.length * 3.8 + 2);
        doc.text(lines, margin + 2, y);
        y += lines.length * 3.8 + 1;
      }
      y += 3;
    }
    y += 3;
  }

  // --- 03. WHAT AUDIENCES LOVE ---
  if ((aggregated.lovedTopics || []).length > 0) {
    sectionTitle("03", "What Audiences Love");
    autoTable(doc, {
      ...tableDefaults,
      startY: y,
      head: [["Sr.", "Topic", "Positive %", "Mentions", "Representative Quote"]],
      body: aggregated.lovedTopics.map((x, idx) => [
        idx + 1,
        cleanPdfText(x.topic),
        `${x.positivePct}%`,
        x.count,
        cleanPdfText(x.examples?.[0] || "-"),
      ]),
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        1: { cellWidth: 34, fontStyle: "bold" },
        2: { cellWidth: 18, halign: "center" },
        3: { cellWidth: 18, halign: "center" },
      },
    });
    y = doc.lastAutoTable.finalY + 7;
  }

  // --- 04. WHAT AUDIENCES DISLIKE / CRITICISE ---
  if ((aggregated.dislikedTopics || []).length > 0) {
    sectionTitle("04", "What Audiences Dislike / Criticise");
    autoTable(doc, {
      ...tableDefaults,
      startY: y,
      head: [["Sr.", "Topic", "Negative %", "Mentions", "Representative Quote"]],
      body: aggregated.dislikedTopics.map((x, idx) => [
        idx + 1,
        cleanPdfText(x.topic),
        `${x.negativePct}%`,
        x.count,
        cleanPdfText(x.examples?.[0] || "-"),
      ]),
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        1: { cellWidth: 34, fontStyle: "bold" },
        2: { cellWidth: 18, halign: "center" },
        3: { cellWidth: 18, halign: "center" },
      },
    });
    y = doc.lastAutoTable.finalY + 7;
  }

  // --- 05. ACTOR, CHARACTER & ENTITY INTELLIGENCE ---
  if ((aggregated.entities || []).length > 0) {
    sectionTitle("05", "Actor, Character & Entity Intelligence");
    autoTable(doc, {
      ...tableDefaults,
      startY: y,
      head: [["Sr.", "Entity", "Mentions", "Pos %", "Neg %", "Other %", "Top Aspects"]],
      body: aggregated.entities.map((e, idx) => [
        idx + 1,
        cleanPdfText(e.entity),
        e.count,
        `${e.positivePct}%`,
        `${e.negativePct}%`,
        `${e.otherPct ?? 0}%`,
        cleanPdfText((e.topAspects || []).join(", ") || "-"),
      ]),
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        1: { cellWidth: 34, fontStyle: "bold" },
        2: { cellWidth: 16, halign: "center" },
        3: { cellWidth: 14, halign: "center" },
        4: { cellWidth: 14, halign: "center" },
        5: { cellWidth: 15, halign: "center" },
      },
    });
    y = doc.lastAutoTable.finalY + 7;
  }

  // --- 06. SONG & MUSIC INTELLIGENCE ---
  const song = aggregated.songIntelligence || {};
  sectionTitle("06", "Song & Music Intelligence");
  ensureSpace(14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `${song.count || 0} comments discussing songs/BGM/music   |   Positive: ${song.positivePct || 0}%   |   Negative: ${song.negativePct || 0}%`,
    margin,
    y
  );
  y += 5;
  if (Array.isArray(song.examples) && song.examples.length > 0) {
    autoTable(doc, {
      ...tableDefaults,
      startY: y,
      head: [["Sr.", "Sample Audience Comment on Music / Songs"]],
      body: song.examples.map((q, idx) => [idx + 1, cleanPdfText(q)]),
      columnStyles: { 0: { cellWidth: 10, halign: "center" } },
    });
    y = doc.lastAutoTable.finalY + 7;
  } else {
    y += 4;
  }

  // --- 07. CONTENT SOURCE & POST PERFORMANCE ---
  if ((aggregated.sourceComparison || []).length > 0) {
    sectionTitle("07", "Content Source & Post Performance");
    autoTable(doc, {
      ...tableDefaults,
      startY: y,
      head: [["Sr.", "Source / Post", "Platform", "Comments", "Pos %", "Neg %"]],
      body: aggregated.sourceComparison.map((src, idx) => [
        idx + 1,
        cleanPdfText(src.label),
        String(src.platform || "").toUpperCase(),
        src.count,
        `${src.positivePct}%`,
        `${src.negativePct}%`,
      ]),
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        2: { cellWidth: 22, halign: "center" },
        3: { cellWidth: 19, halign: "center" },
        4: { cellWidth: 15, halign: "center" },
        5: { cellWidth: 15, halign: "center" },
      },
    });
    y = doc.lastAutoTable.finalY + 7;
  }

  // --- 08. PLATFORM COMPARISON ---
  if ((aggregated.platformComparison || []).length > 0) {
    sectionTitle("08", "Platform Comparison");
    autoTable(doc, {
      ...tableDefaults,
      startY: y,
      head: [["Platform", "Comments", "Positive %", "Negative %"]],
      body: aggregated.platformComparison.map((p) => [
        String(p.platform || "").toUpperCase(),
        p.count,
        `${p.positivePct}%`,
        `${p.negativePct}%`,
      ]),
    });
    y = doc.lastAutoTable.finalY + 7;
  }

  // --- 09. PR RISKS & CONTROVERSIES ---
  if ((aggregated.risksAndControversies || []).length > 0) {
    sectionTitle("09", "PR Risks & Controversies");
    autoTable(doc, {
      ...tableDefaults,
      startY: y,
      head: [["Sr.", "Flagged Comment", "Targets", "Source", "Reason / Flag"]],
      body: aggregated.risksAndControversies.map((r, idx) => [
        idx + 1,
        cleanPdfText(r.comment),
        cleanPdfText((r.targets || []).join(", ") || "Movie"),
        cleanPdfText(r.sourceLabel || "General"),
        cleanPdfText(r.reason || r.significance || ""),
      ]),
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        2: { cellWidth: 28 },
        3: { cellWidth: 28 },
      },
    });
    y = doc.lastAutoTable.finalY + 7;
  }

  // --- 10. EMERGING TRENDS & MEMES ---
  if ((aggregated.emergingTrends || []).length > 0) {
    sectionTitle("10", "Emerging Trends, Memes & Comparisons");
    autoTable(doc, {
      ...tableDefaults,
      startY: y,
      head: [["Sr.", "Comment", "Type", "Topics"]],
      body: aggregated.emergingTrends.map((tr, idx) => [
        idx + 1,
        cleanPdfText(tr.comment),
        cleanPdfText((tr.significance || "").replace(/_/g, " ")),
        cleanPdfText((tr.topics || []).join(", ") || "-"),
      ]),
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        2: { cellWidth: 24 },
        3: { cellWidth: 32 },
      },
    });
    y = doc.lastAutoTable.finalY + 7;
  }

  // --- 11. ACTIONABLE RECOMMENDATIONS ---
  if (Array.isArray(ai?.recommendations) && ai.recommendations.length > 0) {
    sectionTitle("11", "Actionable Recommendations");
    autoTable(doc, {
      ...tableDefaults,
      startY: y,
      head: [["Sr.", "Team", "Finding", "Suggested Action"]],
      body: ai.recommendations.map((r, idx) => [
        idx + 1,
        cleanPdfText(r.team || ""),
        cleanPdfText(r.finding || ""),
        cleanPdfText(r.action || ""),
      ]),
      columnStyles: {
        0: { cellWidth: 10, halign: "center" },
        1: { cellWidth: 24, fontStyle: "bold" },
      },
    });
  }

  // --- FOOTER PAGE NUMBERS ON EVERY PAGE ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `CommentsTager Movie Audience Intelligence  |  ${cleanPdfText(movie.movieName)}`,
      margin,
      pageH - 7
    );
    doc.text(`Page ${p} of ${totalPages}`, pageW - margin, pageH - 7, {
      align: "right",
    });
  }

  const safeName = String(movie.movieName || "movie")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  doc.save(`${safeName}_audience_intelligence_report.pdf`);
}
