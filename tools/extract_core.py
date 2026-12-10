"""Copy the comparison code, unchanged, from the free browser edition of CSV Clear.

Usage: python3 tools/extract_core.py path/to/CSV-Clear-Free.html
Writes lib/csv-clear-core.js. The functions are copied as they are; only the
module wrapper is added, so the MCP edition gives the same answers as the page.
"""
import hashlib, pathlib, sys

src = pathlib.Path(sys.argv[1])
html = src.read_text(encoding="utf-8")

def block(start, end):
    i = html.index(start)
    j = html.index(end, i)
    return html[i:j].rstrip() + "\n"

def line_of(start):
    i = html.index(start)
    j = html.index("\n", i)
    return html[i:j].rstrip() + "\n"

parts = [
    block("function detectDelimiter(", "function cleanCSV("),
    line_of("function keyText("),
    block("function compareCSVRecords(", "function diffLines("),
]
digest = hashlib.sha256(html.encode("utf-8")).hexdigest()[:16]
out = (
    "// Copied unchanged from the free browser edition of CSV Clear\n"
    f"// ({src.name}, sha256 {digest}...) by tools/extract_core.py. Do not edit by hand.\n"
    "'use strict';\n"
    + "".join(parts)
    + "module.exports={detectDelimiter,parseCSV,exportCSV,compareCSVRecords,csvComparisonReport};\n"
)
pathlib.Path("lib/csv-clear-core.js").write_text(out, encoding="utf-8")
print("wrote lib/csv-clear-core.js", len(out), "chars from", src.name, digest)
