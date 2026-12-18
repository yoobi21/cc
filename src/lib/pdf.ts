// PDF documents (invoice, maintenance report, cooperation agreement), generated in the browser with pdf-lib.
import {PDFDocument, PDFFont, PDFPage, StandardFonts, rgb} from 'pdf-lib';
import {forecast} from './maintenance';

// ---------- Business constants (adjust to your company) ----------
const COMPANY = 'Ian Foundation';
const FOUNDER = {name: 'Ian Spencer', role: 'Founder, Ian Foundation'};
const TAX_RATE = 0.11; // PPN
const PAYMENT_TERM_DAYS = 14;

// ---------- Look & feel ----------
const PAGE = {w: 595.28, h: 841.89};
const M = 48; // page margin
const C = {
  ink: rgb(0.04, 0.04, 0.045),
  gold: rgb(0.72, 0.59, 0.35),
  text: rgb(0.1, 0.1, 0.11),
  mute: rgb(0.42, 0.43, 0.47),
  line: rgb(0.86, 0.83, 0.77),
  paper: rgb(0.985, 0.975, 0.95),
  ok: rgb(0.18, 0.49, 0.36),
  warn: rgb(0.66, 0.48, 0.08),
  bad: rgb(0.7, 0.26, 0.24),
};

// Standard PDF fonts only know Latin-1: replace anything else so user text can never crash the export.
const safe = (s: string) =>
  String(s ?? '').replace(/[^\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]/g, '?');
const dateId = (d: Date | string) =>
  new Date(d).toLocaleDateString('id-ID', {day: '2-digit', month: 'long', year: 'numeric'});
const idr = (n: number) =>
  'IDR ' + n.toLocaleString('id-ID', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const NAMES: Record<string, string> = {
  oil: 'Oli mesin',
  brake: 'Kampas rem',
  tire: 'Ban',
  bat: 'Aki',
  cool: 'Cairan pendingin',
};
const tone = (h: number) =>
  h >= 70
    ? {label: 'Baik', color: C.ok}
    : h >= 40
      ? {label: 'Perhatian', color: C.warn}
      : {label: 'Kritis', color: C.bad};

type TextOpts = {font?: PDFFont; size?: number; color?: any; align?: 'left' | 'right' | 'center'; w?: number};
type Col = {label: string; x: number; w: number; align?: 'left' | 'right'};

class Doc {
  pdf!: PDFDocument;
  serif!: PDFFont;
  serifB!: PDFFont;
  serifI!: PDFFont;
  sans!: PDFFont;
  sansB!: PDFFont;
  page!: PDFPage;
  y = 0;
  constructor(
    private type: string,
    private number: string,
  ) {}

  static async create(type: string, number: string) {
    const d = new Doc(type, number);
    d.pdf = await PDFDocument.create();
    d.serif = await d.pdf.embedFont(StandardFonts.TimesRoman);
    d.serifB = await d.pdf.embedFont(StandardFonts.TimesRomanBold);
    d.serifI = await d.pdf.embedFont(StandardFonts.TimesRomanItalic);
    d.sans = await d.pdf.embedFont(StandardFonts.Helvetica);
    d.sansB = await d.pdf.embedFont(StandardFonts.HelveticaBold);
    d.addPage(true);
    return d;
  }

  // ----- primitives -----
  text(str: string, x: number, y: number, o: TextOpts = {}) {
    const font = o.font ?? this.sans,
      size = o.size ?? 9.5,
      s = safe(str);
    const width = font.widthOfTextAtSize(s, size);
    const dx = o.w ? (o.align === 'right' ? o.w - width : o.align === 'center' ? (o.w - width) / 2 : 0) : 0;
    this.page.drawText(s, {x: x + dx, y, size, font, color: o.color ?? C.text});
  }
  // Letter-spaced capitals, used for the brand and small labels.
  spaced(str: string, x: number, y: number, o: TextOpts & {gap?: number} = {}) {
    const font = o.font ?? this.sansB,
      size = o.size ?? 7.5,
      gap = o.gap ?? 2;
    const total = [...str].reduce((a, ch) => a + font.widthOfTextAtSize(ch, size) + gap, -gap);
    let cx = o.align === 'right' ? x - total : o.align === 'center' ? x - total / 2 : x;
    for (const ch of str) {
      this.page.drawText(safe(ch), {x: cx, y, size, font, color: o.color ?? C.gold});
      cx += font.widthOfTextAtSize(ch, size) + gap;
    }
  }
  rule(y = this.y, x1 = M, x2 = PAGE.w - M, color = C.line, thickness = 0.6) {
    this.page.drawLine({start: {x: x1, y}, end: {x: x2, y}, thickness, color});
  }
  wrap(str: string, font: PDFFont, size: number, width: number): string[] {
    const lines: string[] = [];
    for (const para of safe(str).split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        const next = line ? line + ' ' + word : word;
        if (font.widthOfTextAtSize(next, size) > width && line) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
    }
    return lines;
  }
  paragraph(
    str: string,
    o: {font?: PDFFont; size?: number; color?: any; x?: number; width?: number; gap?: number} = {},
  ) {
    const font = o.font ?? this.sans,
      size = o.size ?? 9.5,
      lead = size * 1.5;
    for (const line of this.wrap(str, font, size, o.width ?? PAGE.w - 2 * M)) {
      this.ensure(lead);
      this.text(line, o.x ?? M, this.y, {font, size, color: o.color});
      this.y -= lead;
    }
    this.y -= o.gap ?? 6;
  }
  heading(label: string) {
    this.ensure(46);
    this.y -= 10;
    this.spaced(label.toUpperCase(), M, this.y, {size: 8, gap: 2.2});
    this.y -= 8;
    this.rule(this.y, M, PAGE.w - M, C.gold, 0.8);
    this.y -= 18;
  }
  ensure(h: number) {
    if (this.y - h < M + 28) this.addPage(false);
  }

  // ----- page furniture -----
  addPage(first: boolean) {
    this.page = this.pdf.addPage([PAGE.w, PAGE.h]);
    this.page.drawRectangle({x: 0, y: 0, width: PAGE.w, height: PAGE.h, color: C.paper});
    const band = first ? 118 : 44;
    this.page.drawRectangle({x: 0, y: PAGE.h - band, width: PAGE.w, height: band, color: C.ink});
    this.page.drawRectangle({x: 0, y: PAGE.h - band - 2.5, width: PAGE.w, height: 2.5, color: C.gold});
    if (first) {
      this.spaced('CONVEY CONNECTS', M, PAGE.h - 56, {font: this.serifB, size: 21, gap: 5});
      this.spaced('BY IAN FOUNDATION  ·  EXCLUSIVE INSTALLATION PARTNER', M, PAGE.h - 76, {
        size: 6.5,
        gap: 1.6,
        color: rgb(0.55, 0.56, 0.6),
      });
      this.spaced(this.type.toUpperCase(), PAGE.w - M, PAGE.h - 52, {
        size: 10,
        gap: 3,
        align: 'right',
        color: rgb(0.95, 0.93, 0.88),
      });
      this.text(this.number, PAGE.w - M - 200, PAGE.h - 70, {size: 9, color: C.gold, align: 'right', w: 200});
      this.y = PAGE.h - band - 40;
    } else {
      this.spaced('CONVEY CONNECTS', M, PAGE.h - 28, {font: this.serifB, size: 11, gap: 3});
      this.text(this.number, PAGE.w - M - 200, PAGE.h - 28, {
        size: 8,
        color: rgb(0.55, 0.56, 0.6),
        align: 'right',
        w: 200,
      });
      this.y = PAGE.h - band - 36;
    }
  }
  async bytes() {
    const pages = this.pdf.getPages();
    pages.forEach((p, i) => {
      p.drawLine({start: {x: M, y: 40}, end: {x: PAGE.w - M, y: 40}, thickness: 0.6, color: C.line});
      p.drawText('Convey Connects  ·  Ian Foundation  ·  Dokumen dibuat otomatis oleh sistem', {
        x: M,
        y: 27,
        size: 7.5,
        font: this.sans,
        color: C.mute,
      });
      const label = `Halaman ${i + 1} dari ${pages.length}`;
      p.drawText(label, {
        x: PAGE.w - M - this.sans.widthOfTextAtSize(label, 7.5),
        y: 27,
        size: 7.5,
        font: this.sans,
        color: C.mute,
      });
    });
    return this.pdf.save();
  }

  // ----- composite blocks -----
  // Label above value, in columns.
  facts(items: [string, string][], x: number, width: number) {
    let y = this.y;
    for (const [label, value] of items) {
      this.spaced(label.toUpperCase(), x, y, {size: 6.5, gap: 1.4, color: C.mute});
      const lines = this.wrap(value, this.sans, 10, width);
      lines.forEach((l, i) => this.text(l, x, y - 13 - i * 13, {size: 10}));
      y -= 13 + lines.length * 13 + 8;
    }
    return y;
  }
  table(
    cols: Col[],
    rows: string[][],
    empty = 'Tidak ada data.',
    onRow?: (index: number, y: number) => void,
  ) {
    const head = () => {
      this.ensure(40);
      cols.forEach((c) =>
        this.spaced(c.label.toUpperCase(), c.align === 'right' ? M + c.x + c.w : M + c.x, this.y, {
          size: 6.8,
          gap: 1.4,
          align: c.align,
        }),
      );
      this.y -= 8;
      this.rule(this.y, M, PAGE.w - M, C.gold, 0.8);
      this.y -= 15;
    };
    head();
    if (!rows.length) this.paragraph(empty, {color: C.mute, size: 9.5});
    for (const [index, row] of rows.entries()) {
      const cells = row.map((cell, i) => this.wrap(cell, this.sans, 9.5, cols[i].w));
      const height = Math.max(...cells.map((c) => c.length)) * 13;
      if (this.y - height < M + 40) {
        this.addPage(false);
        head();
      }
      cells.forEach((lines, i) =>
        lines.forEach((l, k) =>
          this.text(l, M + cols[i].x, this.y - k * 13, {w: cols[i].w, align: cols[i].align}),
        ),
      );
      onRow?.(index, this.y);
      this.y -= height + 6;
      this.rule(this.y);
      this.y -= 12;
    }
  }
}

type Ctx = {owner: any; vehicle: any; services: any[]};
const ownerName = (o: any) => o?.name ?? '-';
const vehicleFacts = (v: any): [string, string][] => [
  ['Kendaraan', `${v.name} (${v.year})`],
  ['Plat nomor', v.plate],
  ['VIN', v.vin],
  ['Odometer', `${Number(v.odo).toLocaleString('id-ID')} km`],
];

// ======================= INVOICE =======================
export async function invoicePdf({owner, vehicle, services, period}: Ctx & {period: string}) {
  const now = new Date();
  const days = period === 'all' ? null : Number(period);
  const items = services.filter(
    (s) => (days ? new Date(s.date) >= new Date(now.getTime() - days * 864e5) : true) && Number(s.cost) > 0,
  );
  const number = `INV-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-${vehicle.id.toUpperCase()}`;
  const d = await Doc.create('Invoice', number);

  const top = d.y;
  d.facts(
    [
      ['Ditagihkan kepada', ownerName(owner)],
      ['Email', owner?.email ?? '-'],
    ],
    M,
    220,
  );
  d.y = top;
  d.facts(vehicleFacts(vehicle), 300, 240);
  d.y = top - 150;

  d.rule(d.y + 18, M, PAGE.w - M, C.line);
  const meta: [string, string][] = [
    ['Tanggal terbit', dateId(now)],
    ['Jatuh tempo', dateId(new Date(now.getTime() + PAYMENT_TERM_DAYS * 864e5))],
    ['Periode', period === 'all' ? 'Seluruh riwayat' : `${period} hari terakhir`],
  ];
  meta.forEach(([k, v], i) => {
    d.spaced(k.toUpperCase(), M + i * 170, d.y, {size: 6.5, gap: 1.4, color: C.mute});
    d.text(v, M + i * 170, d.y - 13, {size: 10});
  });
  d.y -= 44;

  d.heading('Rincian layanan');
  d.table(
    [
      {label: 'Tanggal', x: 0, w: 70},
      {label: 'Deskripsi', x: 78, w: 250},
      {label: 'Odometer', x: 336, w: 70, align: 'right'},
      {label: 'Jumlah', x: 414, w: 85, align: 'right'},
    ],
    items.map((s) => [
      s.date,
      `${s.component}${s.notes ? ' - ' + s.notes : ''}`,
      `${Number(s.odo).toLocaleString('id-ID')} km`,
      `IDR ${Number(s.cost).toLocaleString('id-ID')}`,
    ]),
    'Belum ada layanan berbayar pada periode ini.',
  );

  const subtotal = items.reduce((a, s) => a + Number(s.cost), 0);
  const tax = subtotal * TAX_RATE;
  d.ensure(120);
  const row = (label: string, value: string, bold = false) => {
    d.text(label, 330, d.y, {size: 10, font: bold ? d.sansB : d.sans});
    d.text(value, 330, d.y, {size: 10, font: bold ? d.sansB : d.sans, w: 217, align: 'right'});
    d.y -= 18;
  };
  row('Subtotal', `IDR ${Number(subtotal).toLocaleString('id-ID')}`);
  row(`PPN ${Math.round(TAX_RATE * 100)}%`, `IDR ${Number(tax).toLocaleString('id-ID')}`);
  d.rule(d.y + 8, 330, PAGE.w - M, C.gold, 0.8);
  d.y -= 8;
  d.text('TOTAL', 330, d.y, {font: d.serifB, size: 15});
  d.text(`IDR ${Number(subtotal + tax).toLocaleString('id-ID')}`  , 330, d.y, {font: d.serifB, size: 15, color: C.gold, w: 217, align: 'right'});
  d.y -= 44;

  d.heading('Pembayaran');
  d.paragraph(
    `Mohon lakukan pembayaran paling lambat ${PAYMENT_TERM_DAYS} hari setelah tanggal terbit. Untuk detail rekening dan konfirmasi pembayaran, hubungi concierge ${COMPANY} dengan mencantumkan nomor invoice ${number}.`,
    {color: C.mute},
  );
  d.paragraph('Terima kasih telah mempercayakan perawatan kendaraan Anda kepada kami.', {
    font: d.serifI,
    size: 11,
  });
  return {name: `${number}.pdf`, bytes: await d.bytes()};
}

// ======================= MAINTENANCE REPORT =======================
export async function maintenancePdf({owner, vehicle, services}: Ctx) {
  const now = new Date();
  const number = `MNT-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}-${vehicle.id.toUpperCase()}`;
  const d = await Doc.create('Laporan Maintenance', number);
  const score = Math.round(vehicle.h.reduce((a: number, b: number) => a + b, 0) / 5);
  const label = score >= 90 ? 'Prima' : score >= 75 ? 'Baik' : score >= 50 ? 'Perlu Perhatian' : 'Kritis';

  // Vehicle block + overall health
  const top = d.y;
  d.facts(
    [
      ['Pemilik', ownerName(owner)],
      ['Kendaraan', `${vehicle.name} (${vehicle.year})`],
      ['Plat nomor', vehicle.plate],
    ],
    M,
    200,
  );
  d.y = top;
  d.facts(
    [
      ['VIN', vehicle.vin],
      ['Odometer', `${Number(vehicle.odo).toLocaleString('id-ID')} km`],
      ['Tanggal laporan', dateId(now)],
    ],
    270,
    160,
  );
  d.page.drawRectangle({
    x: PAGE.w - M - 92,
    y: top - 70,
    width: 92,
    height: 84,
    borderColor: C.gold,
    borderWidth: 0.8,
  });
  d.text(String(score), PAGE.w - M - 92, top - 28, {
    font: d.serifB,
    size: 34,
    color: C.gold,
    w: 92,
    align: 'center',
  });
  d.text(label, PAGE.w - M - 92, top - 48, {size: 8, font: d.sansB, w: 92, align: 'center'});
  d.text('SKOR KESEHATAN', PAGE.w - M - 92, top - 62, {size: 5.5, color: C.mute, w: 92, align: 'center'});
  d.y = top - 118;
  d.paragraph(
    'Unit ESP32 pada kendaraan ini dipasang secara profesional dan tersertifikasi oleh ' + COMPANY + '.',
    {font: d.serifI, size: 10.5, color: C.mute},
  );

  // Component table with health bars
  const items = forecast(vehicle);
  d.heading('Kondisi komponen');
  d.table(
    [
      {label: 'Komponen', x: 0, w: 110},
      {label: 'Kesehatan', x: 118, w: 90},
      {label: 'Sisa umur', x: 216, w: 70, align: 'right'},
      {label: 'Servis berikutnya', x: 300, w: 110},
      {label: 'Status', x: 424, w: 75, align: 'right'},
    ],
    items.map((i) => [
      NAMES[i.key],
      '',
      `${i.remainingKm.toLocaleString('id-ID')} km`,
      dateId(i.due),
      tone(i.health).label,
    ]),
    undefined,
    (n, y) => {
      // Health bar and percentage inside the empty "Kesehatan" cell of this row.
      const i = items[n];
      d.page.drawRectangle({x: M + 118, y: y + 1, width: 90, height: 5, color: C.line});
      d.page.drawRectangle({
        x: M + 118,
        y: y + 1,
        width: (90 * i.health) / 100,
        height: 5,
        color: tone(i.health).color,
      });
      d.text(`${i.health}%`, M + 118 + 96, y, {size: 8, color: C.mute});
    },
  );

  // Recommendations
  d.heading('Rekomendasi');
  const due = items.filter((i) => i.health < 70);
  if (!due.length)
    d.paragraph(
      'Seluruh komponen berada dalam kondisi baik. Lanjutkan jadwal perawatan berkala sesuai tabel di atas.',
    );
  due.forEach((i) =>
    d.paragraph(
      `•  ${NAMES[i.key]}: jadwalkan servis sebelum ${dateId(i.due)} (sisa umur ${i.remainingKm.toLocaleString('id-ID')} km).`,
    ),
  );

  d.heading('Riwayat servis');
  d.table(
    [
      {label: 'Tanggal', x: 0, w: 70},
      {label: 'Komponen / catatan', x: 78, w: 250},
      {label: 'Odometer', x: 336, w: 70, align: 'right'},
      {label: 'Biaya', x: 414, w: 85, align: 'right'},
    ],
    services.map((s) => [
      s.date,
      `${s.component}${s.notes ? ' - ' + s.notes : ''}`,
      `${Number(s.odo).toLocaleString('id-ID')} km`,
      `IDR ${Number(s.cost).toLocaleString('id-ID')}`,
    ]),
    'Belum ada riwayat servis.',
  );
  d.paragraph(
    'Catatan: prediksi dihitung dari data sensor dan interval servis standar, dengan asumsi jarak tempuh rata-rata 45 km per hari. Hasil ini bersifat informatif dan tidak menggantikan pemeriksaan oleh teknisi.',
    {size: 8, color: C.mute},
  );
  return {name: `${number}.pdf`, bytes: await d.bytes()};
}

// ======================= COOPERATION AGREEMENT =======================
const ARTICLES: [string, string][] = [
  [
    'Ruang Lingkup',
    'PIHAK PERTAMA menyediakan pemasangan unit IoT berbasis ESP32 pada kendaraan PIHAK KEDUA dan akses ke platform Convey Connects untuk pemantauan kondisi komponen, prediksi perawatan, pelacakan, serta pelaporan kendaraan.',
  ],
  [
    'Instalasi dan Sertifikasi',
    'Unit hanya dipasang oleh teknisi resmi Ian Foundation dan diaktifkan oleh tim IT Ian Foundation. PIHAK KEDUA tidak diperkenankan memasang, membongkar, atau memodifikasi unit tanpa persetujuan tertulis PIHAK PERTAMA.',
  ],
  [
    'Kewajiban PIHAK PERTAMA',
    'Menyediakan layanan platform dengan upaya terbaik, memberikan dukungan teknis, menjaga keamanan komunikasi dan penyimpanan data, serta memberi tahu PIHAK KEDUA apabila terdapat gangguan layanan yang berarti.',
  ],
  [
    'Kewajiban PIHAK KEDUA',
    'Memberikan data kendaraan yang benar, menggunakan layanan secara wajar, membayar biaya sesuai invoice, dan memberi tahu PIHAK PERTAMA apabila kendaraan dijual atau berpindah kepemilikan.',
  ],
  [
    'Data dan Privasi',
    'Data lokasi dan kondisi kendaraan hanya dapat diakses oleh pemilik akun, diproses sesuai Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi, dan dapat dihapus atas permintaan PIHAK KEDUA.',
  ],
  [
    'Biaya dan Pembayaran',
    'Biaya layanan dan perawatan ditagihkan melalui invoice resmi. Jatuh tempo dan jumlah yang harus dibayar tercantum pada invoice yang bersangkutan.',
  ],
  [
    'Batasan Tanggung Jawab',
    'Prediksi, skor kesehatan, dan estimasi pada platform bersifat informatif dan tidak menggantikan pemeriksaan teknisi. PIHAK PERTAMA tidak bertanggung jawab atas kerugian akibat keputusan yang diambil semata-mata berdasarkan informasi tersebut.',
  ],
  [
    'Jangka Waktu dan Pengakhiran',
    'Perjanjian berlaku sejak ditandatangani kedua pihak dan dapat diakhiri oleh salah satu pihak dengan pemberitahuan tertulis 30 (tiga puluh) hari sebelumnya.',
  ],
  [
    'Hukum dan Penyelesaian Sengketa',
    'Perjanjian ini tunduk pada hukum Republik Indonesia. Perselisihan diselesaikan terlebih dahulu secara musyawarah untuk mufakat.',
  ],
];

export async function agreementPdf({owner, vehicle, signature}: Ctx & {signature?: string}) {
  const now = new Date();
  const number = `PKS-${now.getFullYear()}-${vehicle.id.toUpperCase()}`;
  const d = await Doc.create('Perjanjian Kerja Sama', number);

  d.text('PERJANJIAN KERJA SAMA', M, d.y, {font: d.serifB, size: 20, w: PAGE.w - 2 * M, align: 'center'});
  d.y -= 20;
  d.text(`Nomor ${number}  ·  ${dateId(now)}`, M, d.y, {
    size: 9,
    color: C.mute,
    w: PAGE.w - 2 * M,
    align: 'center',
  });
  d.y -= 30;
  d.paragraph(
    'Pada tanggal tersebut di atas, para pihak yang bertanda tangan di bawah ini sepakat membuat perjanjian dengan ketentuan sebagai berikut:',
  );

  const party = (title: string, name: string, extra: string) => {
    d.ensure(60);
    d.spaced(title, M, d.y, {size: 7.5, gap: 2});
    d.text(name, M, d.y - 16, {font: d.serifB, size: 13});
    d.text(extra, M, d.y - 31, {size: 9, color: C.mute});
    d.y -= 52;
  };
  party('PIHAK PERTAMA', COMPANY, `diwakili oleh ${FOUNDER.name}, ${FOUNDER.role}`);
  party(
    'PIHAK KEDUA',
    ownerName(owner),
    `${owner?.email ?? ''}  ·  pemilik kendaraan ${vehicle.name}, plat ${vehicle.plate}, VIN ${vehicle.vin}`,
  );

  ARTICLES.forEach(([title, body], i) => {
    d.ensure(60);
    d.text(`Pasal ${i + 1}  ·  ${title}`, M, d.y, {font: d.serifB, size: 12});
    d.y -= 17;
    d.paragraph(body, {gap: 10});
  });
  d.paragraph('Demikian perjanjian ini dibuat dalam bentuk digital dan ditandatangani oleh para pihak.', {
    font: d.serifI,
    size: 10.5,
  });

  // Signature block: the founder's signature is already in place, the client signs on the empty line.
  d.ensure(190);
  d.y -= 10;
  const colW = 215,
    left = M,
    right = PAGE.w - M - colW,
    top = d.y;
  d.spaced('PIHAK PERTAMA', left, top, {size: 7.5, gap: 2});
  d.spaced('PIHAK KEDUA', right, top, {size: 7.5, gap: 2});
  d.text(COMPANY, left, top - 15, {font: d.serifB, size: 11});
  d.text('Pemilik kendaraan', right, top - 15, {font: d.serifB, size: 11});
  if (signature) {
    const img = await d.pdf.embedJpg(Uint8Array.from(atob(signature), (c) => c.charCodeAt(0)));
    const h = 78,
      w = (img.width / img.height) * h;
    d.page.drawImage(img, {x: left + 6, y: top - 28 - h, width: w, height: h});
  }
  d.rule(top - 120, left, left + colW, C.text, 0.7);
  d.rule(top - 120, right, right + colW, C.text, 0.7);
  d.text(FOUNDER.name, left, top - 135, {font: d.sansB, size: 10});
  d.text(FOUNDER.role, left, top - 148, {size: 8.5, color: C.mute});
  d.text(ownerName(owner), right, top - 135, {font: d.sansB, size: 10});
  d.text('Tanda tangan klien', right, top - 148, {size: 8.5, color: C.mute});
  d.text(`Tanggal: ${dateId(now)}`, left, top - 162, {size: 8.5, color: C.mute});
  d.text('Tanggal: ____ / ____ / ________', right, top - 162, {size: 8.5, color: C.mute});
  d.y = top - 180;
  return {name: `${number}.pdf`, bytes: await d.bytes()};
}
