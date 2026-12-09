import JSZip from 'jszip';

const PAGE = { width: 15840, height: 12240, margin: 720 };
const CODE_WIDTH = 1300;
const NAME_WIDTH = 3800;

const escapeXml = (text) => String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);

const run = (text, { bold = false, size = 20, color } = {}) =>
  `<w:r><w:rPr>${bold ? '<w:b/>' : ''}${color ? `<w:color w:val="${color}"/>` : ''}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;

const paragraph = (text, options = {}) =>
  `<w:p><w:pPr><w:spacing w:before="0" w:after="${options.after ?? 80}"/>${options.center ? '<w:jc w:val="center"/>' : ''}</w:pPr>${text === '' ? '' : run(text, options)}</w:p>`;

const cell = (text, width, { header = false, center = false } = {}) =>
  `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${header ? '<w:shd w:val="clear" w:color="auto" w:fill="F4F4F5"/>' : ''}<w:vAlign w:val="center"/></w:tcPr>` +
  `<w:p><w:pPr><w:spacing w:before="40" w:after="40"/>${center ? '<w:jc w:val="center"/>' : ''}</w:pPr>${text === '' ? '' : run(text, { bold: header, size: header ? 18 : 20 })}</w:p></w:tc>`;

const row = (cells, header = false) => `<w:tr><w:trPr>${header ? '<w:tblHeader/>' : ''}<w:cantSplit/><w:trHeight w:val="400"/></w:trPr>${cells}</w:tr>`;

const formatScore = (value) => (value === null || value === undefined ? '' : String(Number(value)).replace('.', ','));

function buildTable({ items, students, scores }) {
  const usable = PAGE.width - PAGE.margin * 2;
  const itemWidth = items.length ? Math.max(900, Math.floor((usable - CODE_WIDTH - NAME_WIDTH) / items.length)) : 0;
  const widths = [CODE_WIDTH, NAME_WIDTH, ...items.map(() => itemWidth)];
  const byCell = new Map(scores.map((score) => [`${score.studentId}:${score.gradeItemId}`, score.score]));
  const border = (side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="A1A1AA"/>`;

  const headerRow = row(
    cell('Código', widths[0], { header: true }) +
      cell('Estudiante', widths[1], { header: true }) +
      items.map((item, index) => cell(`${item.name} (/${item.maxScore})`, widths[index + 2], { header: true, center: true })).join(''),
    true,
  );
  const studentRows = students.map((student) =>
    row(
      cell(student.code ?? '', widths[0]) +
        cell(`${student.lastName}, ${student.firstName}`, widths[1]) +
        items.map((item, index) => cell(formatScore(byCell.get(`${student.id}:${item.id}`)), widths[index + 2], { center: true })).join(''),
    ),
  );

  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((sum, width) => sum + width, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/>` +
    `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders>` +
    `<w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${widths.map((width) => `<w:gridCol w:w="${width}"/>`).join('')}</w:tblGrid>` +
    headerRow +
    studentRows.join('') +
    '</w:tbl>'
  );
}

function buildDocument(sheet) {
  const body = [
    paragraph('Registro de notas', { bold: true, size: 32, after: 60 }),
    paragraph(`${sheet.course.name} · ${sheet.unit.name}`, { size: 22, after: 60 }),
    paragraph('Docente: ______________________________        Fecha: ____ / ____ / ________', { size: 20, after: 200, color: '52525B' }),
    buildTable(sheet),
    paragraph('', { after: 120 }),
    paragraph('Este documento es para imprimir o anotar a mano. Para subir las notas a la plataforma usa la plantilla de Excel en "Importar".', {
      size: 18,
      color: '71717A',
    }),
    `<w:sectPr><w:pgSz w:w="${PAGE.width}" w:h="${PAGE.height}" w:orient="landscape"/>` +
      `<w:pgMar w:top="${PAGE.margin}" w:right="${PAGE.margin}" w:bottom="${PAGE.margin}" w:left="${PAGE.margin}" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr>`,
  ].join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${body}</w:body></w:document>`
  );
}

const CONTENT_TYPES =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
  '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
  '</Types>';

const ROOT_RELS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
  '</Relationships>';

const DOCUMENT_RELS =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
  '</Relationships>';

const STYLES =
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
  '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/>' +
  '<w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="es-GT"/></w:rPr></w:rPrDefault>' +
  '<w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
  '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>' +
  '</w:styles>';

export async function buildDocx(sheet) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', CONTENT_TYPES);
  zip.file('_rels/.rels', ROOT_RELS);
  zip.file('word/_rels/document.xml.rels', DOCUMENT_RELS);
  zip.file('word/styles.xml', STYLES);
  zip.file('word/document.xml', buildDocument(sheet));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
