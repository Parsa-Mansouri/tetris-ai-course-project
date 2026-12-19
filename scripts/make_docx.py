"""Build a Word (.docx) copy of the LaTeX report in report/.

Word cannot open a PDF cleanly (tables and maths break), so we convert the
LaTeX source with pandoc instead. Pandoc does not understand a few LaTeX
features, so we rewrite them first:
  - algorithm/algorithmic blocks -> numbered, indented lines
  - \\paragraph{X} -> bold run-in heading
  - equation labels -> visible numbers "(n)", and \\eqref -> "(n)"

Needs: pip install pypandoc_binary
Run:   python scripts/make_docx.py
Out:   report/CMP4501_Group3_Tetris_RL_Report.docx
"""
from __future__ import annotations

import re
from pathlib import Path

import pypandoc

REPORT = Path(__file__).resolve().parents[1] / "report"

KEYWORDS = {  # algorithmic command -> (text before argument, text after argument, indent change)
    "For": (r"\textbf{for} ", r" \textbf{do}", +1),
    "While": (r"\textbf{while} ", r" \textbf{do}", +1),
    "If": (r"\textbf{if} ", r" \textbf{then}", +1),
    "ElsIf": (r"\textbf{else if} ", r" \textbf{then}", 0),
}


def _arg(s: str, i: int) -> tuple[str, int]:
    """Read one {...} argument starting at s[i] == '{'. Returns (content, index after)."""
    depth, j = 0, i
    while True:
        if s[j] == "{":
            depth += 1
        elif s[j] == "}":
            depth -= 1
            if depth == 0:
                return s[i + 1:j], j + 1
        j += 1


def algorithmic_to_lines(body: str) -> str:
    """Turn an algorithmic body into one paragraph per line, with step numbers and indents."""
    out, level, n = [], 0, 0
    cmd = re.compile(r"\\(State|For|While|If|ElsIf|Else|EndFor|EndWhile|EndIf|Return|Require|Ensure)\b")
    pos = 0
    tokens = []
    for m in cmd.finditer(body):
        tokens.append((m.group(1), m.start(), m.end()))
    for k, (name, start, end) in enumerate(tokens):
        nxt = tokens[k + 1][1] if k + 1 < len(tokens) else len(body)
        rest = body[end:nxt].strip()
        if name in ("EndFor", "EndWhile", "EndIf"):
            level -= 1
            text = r"\textbf{end " + name[3:].lower() + "}"
        elif name == "Else":
            level -= 1
            text, level = r"\textbf{else}", level  # printed one level up, body indented again
        elif name in KEYWORDS:
            pre, post, _ = KEYWORDS[name]
            if name == "ElsIf":
                level -= 1
            arg, after = _arg(rest, rest.index("{"))
            text = pre + arg + post + rest[after:]
        else:
            text = {"Return": r"\textbf{return} ", "Require": r"\textbf{input:} ",
                    "Ensure": r"\textbf{output:} "}.get(name, "") + rest
        text = re.sub(r"\\Comment\{(.*)\}\s*$", r" \\emph{(\1)}", text)
        n += 1
        indent = "~" * (6 * max(level, 0))  # non-breaking spaces survive in Word
        out.append(rf"\noindent\texttt{{{n:>2}}}~~{indent}{text}" + "\n")
        if name in ("For", "While", "If", "ElsIf", "Else"):
            level += 1
    return "\n".join(out)


def prepare(tex: str) -> str:
    # 1. algorithms: keep the caption as a bold line, then the steps
    def alg(m: re.Match) -> str:
        block = m.group(0)
        cap = re.search(r"\\caption\{", block)
        caption, _ = _arg(block, cap.end() - 1) if cap else ("", 0)
        body = re.search(r"\\begin\{algorithmic\}(\[\d+\])?(.*?)\\end\{algorithmic\}", block, re.S).group(2)
        return "\n\n" + r"\noindent\textbf{Algorithm: " + caption + "}\n\n" + algorithmic_to_lines(body) + "\n"
    tex = re.sub(r"\\begin\{algorithm\}.*?\\end\{algorithm\}", alg, tex, flags=re.S)

    # pandoc moves an abstract environment above the title block: keep it in place as a plain section
    tex = re.sub(r"\\begin\{abstract\}(.*?)\\end\{abstract\}", lambda m: "\\section*{Abstract}" + m.group(1), tex, flags=re.S)

    # 2. run-in paragraph headings
    tex = re.sub(r"\\paragraph\{([^}]*)\}", r"\\textbf{\1} ", tex)

    # 3. equation numbers: number labelled equations in order, show "(n)" and resolve \eqref
    labels = re.findall(r"\\label\{(eq:[^}]+)\}", tex)
    num = {lab: i + 1 for i, lab in enumerate(labels)}
    tex = re.sub(r"\\label\{(eq:[^}]+)\}", lambda m: rf"\qquad ({num[m.group(1)]})", tex)
    tex = re.sub(r"\\eqref\{(eq:[^}]+)\}", lambda m: f"({num.get(m.group(1), '?')})", tex)
    tex = re.sub(r"Eq\.~\(", "Eq. (", tex)
    return tex


def reference_docx(path: Path) -> None:
    """Pandoc's default Word style, with clear table borders and a bold header row."""
    import io
    import subprocess
    import zipfile

    ref = subprocess.run([pypandoc.get_pandoc_path(), "--print-default-data-file", "reference.docx"],
                         capture_output=True, check=True).stdout
    zin = zipfile.ZipFile(io.BytesIO(ref))
    borders = ("<w:tblBorders>" + "".join(
        f'<w:{side} w:val="single" w:sz="4" w:space="0" w:color="808080"/>'
        for side in ("top", "left", "bottom", "right", "insideH", "insideV")) + "</w:tblBorders>")
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename == "word/styles.xml":
                st = data.decode("utf8")
                st = st.replace('<w:tblInd w:w="0" w:type="dxa" />', '<w:tblInd w:w="0" w:type="dxa" />' + borders, 1)
                st = st.replace('<w:vAlign w:val="bottom"/>\n      </w:tcPr>',
                                '<w:vAlign w:val="bottom"/>\n        <w:shd w:val="clear" w:color="auto" w:fill="EDEDED"/>\n      </w:tcPr>\n      <w:rPr><w:b/></w:rPr>', 1)
                data = st.encode("utf8")
            zout.writestr(item, data)


def main() -> None:
    src = (REPORT / "main.tex").read_text(encoding="utf-8")
    tmp = REPORT / "_docx_tmp.tex"
    tmp.write_text(prepare(src), encoding="utf-8")
    out = REPORT / "CMP4501_Group3_Tetris_RL_Report.docx"
    ref = REPORT / "_reference.docx"
    reference_docx(ref)
    try:
        pypandoc.convert_file(str(tmp), "docx", outputfile=str(out),
                              extra_args=[f"--resource-path={REPORT}", "--citeproc",
                                          f"--bibliography={REPORT / 'references.bib'}", "--number-sections", f"--reference-doc={ref}"])
    finally:
        tmp.unlink(missing_ok=True)
        ref.unlink(missing_ok=True)
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
