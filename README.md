# CSV Clear MCP

[![spinix-tools/csv-clear-mcp MCP server](https://glama.ai/mcp/servers/spinix-tools/csv-clear-mcp/badges/score.svg)](https://glama.ai/mcp/servers/spinix-tools/csv-clear-mcp)

A local MCP server with one read-only tool, `compare_csv`. It compares an old and a new version of a CSV file by an ID column and tells your AI assistant what changed:

- records that were updated, added, or exist only in the old file
- cells that became blank (reported separately from ordinary edits)
- columns that were added or removed
- one line per change: status, key, column, before, after, and the row numbers

Moving columns around is not a change. The comparison code is copied unchanged from the free browser edition of [CSV Clear](https://spinxix.itch.io/csv-clear), so both give the same answer for the same files.

It runs on your computer, reads only the two files you name, never writes files, and never connects to the network.

**Free edition: up to 100 data records per file.** Larger files get a short message instead of a result (see [Limits](#limits)).

## Example

Ask your assistant something like *"Compare examples/old.csv and examples/new.csv by SKU"*. It calls:

```json
{ "old_path": "examples/old.csv", "new_path": "examples/new.csv", "key_columns": ["SKU"] }
```

and gets:

```
CSV Clear MCP 0.1.1 (free edition)
Compared old.csv -> new.csv by SKU
Records: old 3, new 3
Updated: 2 (unchanged 0)
Added: 1
Only in the old file: 1
Cells that became blank: 1
Columns added: none / removed: none

Changes (CSV: status,key,column,before,after,before_row,after_row):
changed,001,Price,1200,1300,2,2
changed,002,Vendor,Coffee Co,,3,3
added,004,(record),,"{""SKU"":""004"",""Price"":""1500"",""Title"":""Glass"",""Vendor"":""Studio""}",,4
removed,003,(record),"{""SKU"":""003"",""Title"":""Cup"",""Price"":""900"",""Vendor"":""Studio""}",,4,
```

The same numbers also come back as structured data (`updated`, `added`, `old_only`, `cells_became_blank`, `columns_added`, `columns_removed`, ...).

Typical uses: checking a game's translation table after a new script export, a product list before an import, or any CSV an agent has just edited.

## Install

Needs Node.js 18 or newer. No other packages.

Claude Desktop (`claude_desktop_config.json`), Cursor and other clients that start servers with a command:

```json
{
  "mcpServers": {
    "csv-clear": {
      "command": "npx",
      "args": ["-y", "github:spinix-tools/csv-clear-mcp"]
    }
  }
}
```

Claude Code:

```
claude mcp add csv-clear -- npx -y github:spinix-tools/csv-clear-mcp
```

Or clone this repository and point the client at `node /path/to/csv-clear-mcp/bin/csv-clear-mcp.js`.

Paths can be absolute, or relative to the folder the server was started in.

## The tool

`compare_csv`

| Argument | Required | Meaning |
|---|---|---|
| `old_path` | yes | the old (before) CSV file |
| `new_path` | yes | the new (after) CSV file |
| `key_columns` | yes | one or two header names that identify the same record in both files, e.g. `["SKU"]` or `["scene", "id"]` |
| `trim_keys` | no | ignore spaces at the start and end of key values (default false) |

Each key must be unique and not blank in each file; otherwise the tool stops and says which key is the problem. Comma, semicolon and tab separated files are detected automatically. Files must be UTF-8 and at most 5 MB.

## Limits

- 100 data records per file in this free edition. Over that, the tool returns a message with the count, a link to the full edition, and the suggestion to split the file.
- At most 200 change lines are listed in one reply; the counts always cover every change.
- It compares; it does not merge, clean or rewrite files.

The full CSV Clear is a separate app (¥1,480, one offline HTML file, not an MCP server). It compares files of up to 20,000 rows and 5 MB each (500,000 cells in total) and adds cleanup and saved recipes: https://spinxix.itch.io/csv-clear

## Test

```
npm test
```

`tools/extract_core.py` copies the comparison functions from the free browser edition into `lib/csv-clear-core.js`; that file is not edited by hand.

## Privacy

The server reads the two files you name and nothing else. It sends nothing anywhere: no network access, no analytics, no logs written to disk.

## About AI use

The code was written with AI assistance (Claude), and tested by running it.

## 日本語

古い CSV と新しい CSV を ID の列で比べる、手元で動く MCP サーバーです。ツールは読み取り専用の `compare_csv` 1つだけです。

- 更新・追加・旧版だけの行
- 空欄になったセル（ふつうの書き換えとは分けて数えます）
- 増えた列・消えた列
- 変更ごとに1行（種類・キー・列・前・後・行番号）

列の並べ替えは変更に数えません。比べる処理はブラウザ版の [CSV Clear](https://spinxix.itch.io/csv-clear) 無料版からそのまま写しているので、同じファイルなら同じ答えになります。

ファイルは2つ読むだけで、書き換えず、ネットにも出ません。**無料版は 1ファイル 100 件まで**です。超えたときは件数と製品版の場所、「ファイルを分けて比べる」方法を返します。

入れ方は上の Install と同じです（Node.js 18 以上）。製品版の CSV Clear は MCP ではなく、オフラインで動く HTML 1つの別のアプリです（¥1,480）。1ファイル 20,000 行・5 MB まで（比べるセルは合計 50 万まで）を比べられ、整理とレシピの保存がつきます：https://spinxix.itch.io/csv-clear

コードは AI（Claude）の助けを借りて書き、動かして試験しています。

## License

MIT
