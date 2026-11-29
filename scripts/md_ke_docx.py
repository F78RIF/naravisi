"""Mengubah dokumen pengujian Markdown (docs/testing/*.md) menjadi Word .docx tanpa pustaka tambahan.

Dipakai karena pandoc dan python-docx tidak terpasang. Hanya pustaka standar Python (zipfile + XML).
Yang didukung: judul (#..####), paragraf, daftar (- / 1.), tabel Markdown (berborder, baris judul diulang di tiap
halaman), blok kode ``` (huruf Consolas), teks **tebal**, *miring*, `kode`. Daftar isi berupa field TOC Word:
saat berkas dibuka Word menawarkan memperbarui field (klik Yes), atau klik kanan daftar isi → Update Field.
Blok ```mermaid ditulis sebagai kode apa adanya (mmdc tidak tersedia untuk merender PNG).

Pemakaian (dari folder repo):
    python -I scripts/md_ke_docx.py docs/testing/BLACKBOX_NaraVisi.md docs/testing/BLACKBOX_NaraVisi.docx --landscape
    python -I scripts/md_ke_docx.py docs/testing/WHITEBOX_NaraVisi.md docs/testing/WHITEBOX_NaraVisi.docx
"""
import argparse
import re
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from xml.sax.saxutils import escape

FONT = 'Calibri'
MONO = 'Consolas'
BODY_PT = 11       # teks & tabel
CODE_PT = 9        # blok kode (baris kode panjang)


def esc(text):
    return escape(text, {'"': '&quot;'})


# ---------------------------------------------------------------------------------------------------------- inline
INLINE = re.compile(r'(\*\*[^*]+\*\*|`[^`]+`|(?<![\w*])\*[^*\s][^*]*\*(?!\w))')


def runs(text, bold=False, size=BODY_PT):
    """Teks Markdown satu baris → rangkaian <w:r>."""
    out = []
    for part in INLINE.split(text):
        if not part:
            continue
        b, mono, it, t = bold, False, False, part
        if part.startswith('**') and part.endswith('**') and len(part) > 4:
            b, t = True, part[2:-2]
        elif part.startswith('`') and part.endswith('`') and len(part) > 2:
            mono, t = True, part[1:-1]
        elif part.startswith('*') and part.endswith('*') and len(part) > 2:
            it, t = True, part[1:-1]
        t = t.replace('\\|', '|')
        props = []
        if mono:
            props.append(f'<w:rFonts w:ascii="{MONO}" w:hAnsi="{MONO}" w:cs="{MONO}"/>')
        if b:
            props.append('<w:b/>')
        if it:
            props.append('<w:i/>')
        props.append(f'<w:sz w:val="{size * 2}"/><w:szCs w:val="{size * 2}"/>')
        out.append(f'<w:r><w:rPr>{"".join(props)}</w:rPr><w:t xml:space="preserve">{esc(t)}</w:t></w:r>')
    return ''.join(out)


def para(inner, style=None, indent=None, keep=False, spacing_after=None):
    ppr = []
    if style:
        ppr.append(f'<w:pStyle w:val="{style}"/>')
    if keep:
        ppr.append('<w:keepNext/>')
    if spacing_after is not None:
        ppr.append(f'<w:spacing w:after="{spacing_after}"/>')
    if indent:
        ppr.append(f'<w:ind w:left="{indent[0]}" w:hanging="{indent[1]}"/>')
    return f'<w:p><w:pPr>{"".join(ppr)}</w:pPr>{inner}</w:p>'


# ---------------------------------------------------------------------------------------------------------- blok
def table(rows):
    cells = [[c.strip() for c in re.split(r'(?<!\\)\|', r.strip().strip('|'))] for r in rows]
    header, body = cells[0], [r for r in cells[2:]]
    ncol = len(header)
    border = ''.join(f'<w:{s} w:val="single" w:sz="4" w:space="0" w:color="808080"/>'
                     for s in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'))
    xml = [f'<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>{border}</w:tblBorders>'
           '<w:tblLayout w:type="autofit"/><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/>'
           '</w:tblCellMar></w:tblPr><w:tblGrid>' + '<w:gridCol/>' * ncol + '</w:tblGrid>']
    for i, row in enumerate([header] + body):
        row = (row + [''] * ncol)[:ncol]
        trpr = '<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' if i == 0 else '<w:trPr><w:cantSplit/></w:trPr>'
        xml.append(f'<w:tr>{trpr}')
        for c in row:
            shade = '<w:shd w:val="clear" w:color="auto" w:fill="D9E2F3"/>' if i == 0 else ''
            inner = runs(c, bold=(i == 0)) or '<w:r><w:t></w:t></w:r>'
            xml.append(f'<w:tc><w:tcPr>{shade}</w:tcPr><w:p><w:pPr><w:spacing w:before="20" w:after="20"/></w:pPr>'
                       f'{inner}</w:p></w:tc>')
        xml.append('</w:tr>')
    xml.append('</w:tbl>')
    return ''.join(xml) + para('', spacing_after=60)


def code_block(lines, lang):
    out = []
    if lang == 'mermaid':
        out.append(para(runs('Kode diagram Mermaid (tempel di https://mermaid.live untuk melihat gambarnya):', size=9),
                        style='Keterangan', keep=True))
    for ln in lines or ['']:
        out.append(f'<w:p><w:pPr><w:pStyle w:val="Kode"/></w:pPr><w:r><w:t xml:space="preserve">{esc(ln)}</w:t></w:r></w:p>')
    return ''.join(out)


def toc():
    return ('<w:p><w:pPr><w:pStyle w:val="TOCHeading"/></w:pPr><w:r><w:t>Daftar Isi</w:t></w:r></w:p>'
            '<w:p><w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r>'
            '<w:r><w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText></w:r>'
            '<w:r><w:fldChar w:fldCharType="separate"/></w:r>'
            '<w:r><w:t>Daftar isi akan muncul setelah field diperbarui: klik kanan di sini → Update Field '
            '(atau pilih Yes saat Word menanyakan pembaruan field).</w:t></w:r>'
            '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>'
            '<w:p><w:r><w:br w:type="page"/></w:r></w:p>')


def convert(md_text):
    lines = md_text.splitlines()
    body, i, title_done = [], 0, False
    while i < len(lines):
        line = lines[i]
        if line.startswith('```'):
            lang = line[3:].strip()
            j = i + 1
            while j < len(lines) and not lines[j].startswith('```'):
                j += 1
            body.append(code_block(lines[i + 1:j], lang))
            i = j + 1
            continue
        if line.startswith('|') and i + 1 < len(lines) and re.match(r'^\|[\s|:-]+\|$', lines[i + 1].strip()):
            j = i
            while j < len(lines) and lines[j].startswith('|'):
                j += 1
            body.append(table(lines[i:j]))
            i = j
            continue
        m = re.match(r'^(#{1,4})\s+(.*)', line)
        if m:
            level, text = len(m.group(1)), m.group(2)
            if level == 1 and not title_done:
                body.append(para(runs(text, size=20), style='Title'))
                body.append(toc())
                title_done = True
            else:
                body.append(para(runs(text, size={1: 16, 2: 14, 3: 12, 4: 11}[level]), style=f'Heading{level - 1 if title_done else level}'))
            i += 1
            continue
        m = re.match(r'^(\s*)([-*]|\d+\.)\s+(.*)', line)
        if m:
            depth = len(m.group(1)) // 2
            marker = '•' if m.group(2) in '-*' else m.group(2)
            text = m.group(3)
            while i + 1 < len(lines) and re.match(r'^\s{2,}\S', lines[i + 1]) and not re.match(r'^\s*([-*]|\d+\.)\s', lines[i + 1]):
                i += 1
                text += ' ' + lines[i].strip()
            left = 360 + depth * 360
            body.append(para(runs(f'{marker} ') + runs(text), indent=(left, 360)))
            i += 1
            continue
        if not line.strip():
            i += 1
            continue
        text = line.strip()
        while i + 1 < len(lines) and lines[i + 1].strip() and not re.match(r'^(#|```|\||\s*([-*]|\d+\.)\s)', lines[i + 1]):
            i += 1
            text += ' ' + lines[i].strip()
        body.append(para(runs(text)))
        i += 1
    return ''.join(body)


# ---------------------------------------------------------------------------------------------------------- paket
NS = ('xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"')


def styles():
    def heading(n, size, color='1F3864'):
        return (f'<w:style w:type="paragraph" w:styleId="Heading{n}"><w:name w:val="heading {n}"/><w:basedOn w:val="Normal"/>'
                f'<w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="80"/>'
                f'<w:outlineLvl w:val="{n - 1}"/></w:pPr><w:rPr><w:b/><w:color w:val="{color}"/><w:sz w:val="{size * 2}"/></w:rPr></w:style>')
    return (f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles {NS}>'
            f'<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="{FONT}" w:hAnsi="{FONT}" w:eastAsia="{FONT}" w:cs="{FONT}"/>'
            f'<w:sz w:val="{BODY_PT * 2}"/><w:szCs w:val="{BODY_PT * 2}"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault>'
            '<w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>'
            '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
            '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:qFormat/>'
            '<w:pPr><w:jc w:val="center"/><w:spacing w:after="240"/></w:pPr><w:rPr><w:b/><w:color w:val="1F3864"/><w:sz w:val="40"/></w:rPr></w:style>'
            + heading(1, 16) + heading(2, 14) + heading(3, 12) + heading(4, 11) +
            '<w:style w:type="paragraph" w:styleId="TOCHeading"><w:name w:val="TOC Heading"/><w:basedOn w:val="Normal"/>'
            '<w:rPr><w:b/><w:color w:val="1F3864"/><w:sz w:val="28"/></w:rPr></w:style>'
            f'<w:style w:type="paragraph" w:styleId="Kode"><w:name w:val="Kode"/><w:basedOn w:val="Normal"/>'
            '<w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:shd w:val="clear" w:color="auto" w:fill="F2F2F2"/></w:pPr>'
            f'<w:rPr><w:rFonts w:ascii="{MONO}" w:hAnsi="{MONO}" w:cs="{MONO}"/><w:sz w:val="{CODE_PT * 2}"/><w:szCs w:val="{CODE_PT * 2}"/></w:rPr></w:style>'
            '<w:style w:type="paragraph" w:styleId="Keterangan"><w:name w:val="Keterangan"/><w:basedOn w:val="Normal"/>'
            '<w:pPr><w:spacing w:before="120" w:after="40"/></w:pPr><w:rPr><w:i/><w:color w:val="595959"/></w:rPr></w:style>'
            '</w:styles>')


def build(md_path, docx_path, landscape, title):
    body = convert(Path(md_path).read_text(encoding='utf-8'))
    w, h = (16838, 11906) if landscape else (11906, 16838)
    orient = ' w:orient="landscape"' if landscape else ''
    footer_ref = '<w:footerReference w:type="default" r:id="rIdFooter"/>'
    sect = (f'<w:sectPr>{footer_ref}<w:pgSz w:w="{w}" w:h="{h}"{orient}/>'
            '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>')
    document = f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document {NS}><w:body>{body}{sect}</w:body></w:document>'
    footer = (f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr {NS}><w:p><w:pPr><w:jc w:val="center"/></w:pPr>'
              f'<w:r><w:t xml:space="preserve">{esc(title)} — halaman </w:t></w:r><w:r><w:fldChar w:fldCharType="begin"/></w:r>'
              '<w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>'
              '<w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>')
    now = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    files = {
        '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
        '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
        '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>'
        '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
        '</Types>',
        '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
        '</Relationships>',
        'word/_rels/document.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
        '<Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>'
        '<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>'
        '</Relationships>',
        'word/document.xml': document,
        'word/styles.xml': styles(),
        'word/settings.xml': f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings {NS}>'
        '<w:updateFields w:val="true"/><w:defaultTabStop w:val="720"/><w:compat><w:compatSetting w:name="compatibilityMode" '
        'w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>',
        'word/footer1.xml': footer,
        'docProps/core.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
        'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" '
        'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
        f'<dc:title>{esc(title)}</dc:title><dc:creator>Ahmad Rafif Rafi</dc:creator><dc:language>id-ID</dc:language>'
        f'<dcterms:created xsi:type="dcterms:W3CDTF">{now}</dcterms:created></cp:coreProperties>',
    }
    with zipfile.ZipFile(docx_path, 'w', zipfile.ZIP_DEFLATED) as z:
        for name, content in files.items():
            z.writestr(name, content)


def bersihkan_metadata(docx_path, nama='Ahmad Rafif Rafi'):
    """Setelah berkas disimpan ulang oleh Word: ganti nama akun Office di docProps/core.xml (lastModifiedBy)."""
    src = Path(docx_path)
    with zipfile.ZipFile(src) as z:
        items = [(i, z.read(i.filename)) for i in z.infolist()]
    tmp = src.with_suffix('.tmp')
    with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as z:
        for info, data in items:
            if info.filename == 'docProps/core.xml':
                text = data.decode('utf-8')
                text = re.sub(r'<cp:lastModifiedBy>.*?</cp:lastModifiedBy>', f'<cp:lastModifiedBy>{esc(nama)}</cp:lastModifiedBy>', text)
                text = re.sub(r'<dc:creator>.*?</dc:creator>', f'<dc:creator>{esc(nama)}</dc:creator>', text)
                data = text.encode('utf-8')
            z.writestr(info, data)
    tmp.replace(src)


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('md')
    ap.add_argument('docx')
    ap.add_argument('--landscape', action='store_true', help='halaman A4 mendatar (untuk tabel lebar)')
    ap.add_argument('--bersihkan', action='store_true',
                    help='hanya membersihkan metadata penulis pada .docx yang sudah disimpan ulang oleh Word')
    a = ap.parse_args()
    if a.bersihkan:
        bersihkan_metadata(a.docx)
        print(f'{a.docx}: metadata penulis dibersihkan')
        return
    first = next((ln[2:].strip() for ln in Path(a.md).read_text(encoding='utf-8').splitlines() if ln.startswith('# ')), 'Dokumen')
    build(a.md, a.docx, a.landscape, first)
    print(f'{a.docx} dibuat ({Path(a.docx).stat().st_size // 1024} KB)')


if __name__ == '__main__':
    main()
