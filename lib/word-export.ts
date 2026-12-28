import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { formatDisplayDate } from '@/lib/date';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const BLACK_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: '334155',
};

const TABLE_BORDERS = {
  top: BLACK_BORDER,
  bottom: BLACK_BORDER,
  left: BLACK_BORDER,
  right: BLACK_BORDER,
  insideHorizontal: BLACK_BORDER,
  insideVertical: BLACK_BORDER,
};

function makeCell(
  text: string,
  options: {
    widthDxa: number;
    bold?: boolean;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    fontSizeHalfPt?: number;
    paddingV?: number;
    paddingH?: number;
  }
) {
  return new TableCell({
    width: { size: options.widthDxa, type: WidthType.DXA },
    margins: {
      top: options.paddingV ?? 80,
      bottom: options.paddingV ?? 80,
      left: options.paddingH ?? 100,
      right: options.paddingH ?? 100,
    },
    children: [
      new Paragraph({
        alignment: options.align ?? AlignmentType.LEFT,
        spacing: { before: 0, after: 0 },
        children: [
          new TextRun({
            text,
            bold: Boolean(options.bold),
            size: options.fontSizeHalfPt ?? 20,
            color: '0F172A',
            font: 'Calibri',
          }),
        ],
      }),
    ],
  });
}

function buildHeaderParagraphs(title: string, subtitle: string) {
  return [
    new Paragraph({
      spacing: { before: 0, after: 60 },
      children: [
        new TextRun({
          text: title,
          bold: true,
          size: 28,
          color: '0F172A',
          font: 'Calibri',
        }),
      ],
    }),
    new Paragraph({
      spacing: { before: 0, after: 180 },
      children: [
        new TextRun({
          text: subtitle,
          size: 20,
          color: '334155',
          font: 'Calibri',
        }),
      ],
    }),
  ];
}

export async function buildDailyWordBuffer(input: {
  academyName: string;
  date: string;
  rows: Array<{ studentName: string; attendanceDate: string; status: string }>;
}): Promise<Buffer> {
  const presentCount = input.rows.filter((r) => r.status === 'Present').length;
  const absentCount = input.rows.filter((r) => r.status === 'Absent').length;

  // Usable A4 portrait width (~9936 DXA with 0.7in margins)
  const colWidths = [800, 4736, 2200, 2200];

  const tableRows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: [
        makeCell('S.No', { widthDxa: colWidths[0], bold: true, align: AlignmentType.CENTER }),
        makeCell('Student Name', { widthDxa: colWidths[1], bold: true }),
        makeCell('Date', { widthDxa: colWidths[2], bold: true, align: AlignmentType.CENTER }),
        makeCell('Present / Absent', { widthDxa: colWidths[3], bold: true, align: AlignmentType.CENTER }),
      ],
    }),
    ...input.rows.map(
      (row, idx) =>
        new TableRow({
          children: [
            makeCell(String(idx + 1), { widthDxa: colWidths[0], align: AlignmentType.CENTER }),
            makeCell(row.studentName, { widthDxa: colWidths[1] }),
            makeCell(formatDisplayDate(row.attendanceDate), {
              widthDxa: colWidths[2],
              align: AlignmentType.CENTER,
            }),
            makeCell(row.status, { widthDxa: colWidths[3], align: AlignmentType.CENTER }),
          ],
        })
    ),
  ];

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838, orientation: PageOrientation.PORTRAIT },
            margin: { top: 864, bottom: 864, left: 985, right: 985 },
          },
        },
        children: [
          ...buildHeaderParagraphs(
            `${input.academyName} — Attendance Sheet`,
            `Date: ${formatDisplayDate(input.date)}   |   Present: ${presentCount}   |   Absent: ${absentCount}   |   Total: ${input.rows.length}`
          ),
          new Table({
            width: { size: 9936, type: WidthType.DXA },
            layout: TableLayoutType.FIXED,
            borders: TABLE_BORDERS,
            rows: tableRows,
          }),
        ],
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}

export async function buildMonthlyWordBuffer(input: {
  academyName: string;
  year: number;
  month: number;
  daysInMonth: number;
  rows: Array<{
    studentName: string;
    dayStatuses: string[];
    present: number;
    absent: number;
  }>;
}): Promise<Buffer> {
  const monthLabel = `${MONTH_NAMES[input.month - 1]} ${input.year}`;
  // A4 Landscape: width 16838 DXA. With 576 DXA (~0.4in) left/right margins -> 15686 DXA usable.
  const snoWidth = 440;
  const nameWidth = 2240;
  const totalColWidth = 460;
  const remainingForDays = 15686 - snoWidth - nameWidth - totalColWidth * 2;
  const dayWidth = Math.floor(remainingForDays / input.daysInMonth);

  const headerCells: TableCell[] = [
    makeCell('No', {
      widthDxa: snoWidth,
      bold: true,
      align: AlignmentType.CENTER,
      fontSizeHalfPt: 15,
      paddingV: 60,
      paddingH: 30,
    }),
    makeCell('Student Name', {
      widthDxa: nameWidth,
      bold: true,
      fontSizeHalfPt: 16,
      paddingV: 60,
      paddingH: 70,
    }),
  ];

  for (let d = 1; d <= input.daysInMonth; d += 1) {
    headerCells.push(
      makeCell(String(d), {
        widthDxa: dayWidth,
        bold: true,
        align: AlignmentType.CENTER,
        fontSizeHalfPt: 14,
        paddingV: 60,
        paddingH: 20,
      })
    );
  }

  headerCells.push(
    makeCell('P', {
      widthDxa: totalColWidth,
      bold: true,
      align: AlignmentType.CENTER,
      fontSizeHalfPt: 15,
      paddingV: 60,
      paddingH: 30,
    }),
    makeCell('A', {
      widthDxa: totalColWidth,
      bold: true,
      align: AlignmentType.CENTER,
      fontSizeHalfPt: 15,
      paddingV: 60,
      paddingH: 30,
    })
  );

  const dataRows = input.rows.map((row, idx) => {
    const cells: TableCell[] = [
      makeCell(String(idx + 1), {
        widthDxa: snoWidth,
        align: AlignmentType.CENTER,
        fontSizeHalfPt: 15,
        paddingV: 55,
        paddingH: 30,
      }),
      makeCell(row.studentName, {
        widthDxa: nameWidth,
        fontSizeHalfPt: 16,
        paddingV: 55,
        paddingH: 70,
      }),
    ];

    for (let d = 0; d < input.daysInMonth; d += 1) {
      cells.push(
        makeCell(row.dayStatuses[d] ?? '', {
          widthDxa: dayWidth,
          align: AlignmentType.CENTER,
          fontSizeHalfPt: 15,
          paddingV: 55,
          paddingH: 20,
        })
      );
    }

    cells.push(
      makeCell(String(row.present), {
        widthDxa: totalColWidth,
        bold: true,
        align: AlignmentType.CENTER,
        fontSizeHalfPt: 15,
        paddingV: 55,
        paddingH: 30,
      }),
      makeCell(String(row.absent), {
        widthDxa: totalColWidth,
        bold: true,
        align: AlignmentType.CENTER,
        fontSizeHalfPt: 15,
        paddingV: 55,
        paddingH: 30,
      })
    );

    return new TableRow({ children: cells });
  });

  const totalTableWidth =
    snoWidth + nameWidth + dayWidth * input.daysInMonth + totalColWidth * 2;

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE },
            margin: { top: 640, bottom: 640, left: 576, right: 576 },
          },
        },
        children: [
          ...buildHeaderParagraphs(
            `${input.academyName} — Monthly Attendance Sheet`,
            `Month: ${monthLabel}   |   P = Present, A = Absent`
          ),
          new Table({
            width: { size: totalTableWidth, type: WidthType.DXA },
            layout: TableLayoutType.FIXED,
            borders: TABLE_BORDERS,
            rows: [new TableRow({ tableHeader: true, children: headerCells }), ...dataRows],
          }),
        ],
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}

export async function buildStudentWordBuffer(input: {
  academyName: string;
  studentName: string;
  studentCode: string;
  rows: Array<{ attendanceDate: string; status: string }>;
}): Promise<Buffer> {
  const presentCount = input.rows.filter((r) => r.status === 'Present').length;
  const absentCount = input.rows.filter((r) => r.status === 'Absent').length;
  const colWidths = [800, 4736, 2200, 2200];

  const tableRows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: [
        makeCell('S.No', { widthDxa: colWidths[0], bold: true, align: AlignmentType.CENTER }),
        makeCell('Student Name', { widthDxa: colWidths[1], bold: true }),
        makeCell('Date', { widthDxa: colWidths[2], bold: true, align: AlignmentType.CENTER }),
        makeCell('Present / Absent', { widthDxa: colWidths[3], bold: true, align: AlignmentType.CENTER }),
      ],
    }),
    ...input.rows.map(
      (row, idx) =>
        new TableRow({
          children: [
            makeCell(String(idx + 1), { widthDxa: colWidths[0], align: AlignmentType.CENTER }),
            makeCell(input.studentName, { widthDxa: colWidths[1] }),
            makeCell(formatDisplayDate(row.attendanceDate), {
              widthDxa: colWidths[2],
              align: AlignmentType.CENTER,
            }),
            makeCell(row.status, { widthDxa: colWidths[3], align: AlignmentType.CENTER }),
          ],
        })
    ),
  ];

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838, orientation: PageOrientation.PORTRAIT },
            margin: { top: 864, bottom: 864, left: 985, right: 985 },
          },
        },
        children: [
          ...buildHeaderParagraphs(
            `${input.academyName} — Student Attendance Sheet`,
            `Student: ${input.studentName} (${input.studentCode})   |   Present: ${presentCount}   |   Absent: ${absentCount}   |   Total Days: ${input.rows.length}`
          ),
          new Table({
            width: { size: 9936, type: WidthType.DXA },
            layout: TableLayoutType.FIXED,
            borders: TABLE_BORDERS,
            rows: tableRows,
          }),
        ],
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}
