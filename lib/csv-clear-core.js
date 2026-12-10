// Copied unchanged from the free browser edition of CSV Clear
// (CSV-Clear-Free-20261201e.html, sha256 7eed38a180df4b1d...) by tools/extract_core.py. Do not edit by hand.
'use strict';
function detectDelimiter(text){
  let quoted=false;const counts={',':0,';':0,'\t':0};
  for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){i++;continue;}quoted=!quoted;}else if(!quoted){if(c==='\n'||c==='\r')break;if(c in counts)counts[c]++;}}
  return Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0];
}
function parseCSV(input,delimiter=detectDelimiter(input)){
  if(![',',';','\t'].includes(delimiter))throw Error('Unsupported delimiter / 区切り文字を確認してください');
  if(input.length>5000000||new TextEncoder().encode(input).byteLength>5000000)throw Error('CSV limit: 5 MB / CSVは5MBまで');
  if(input.indexOf('\u0000')!==-1)throw Error('NUL文字（見えない文字）が含まれています。UTF-16など別の文字コードから貼り付けた可能性があります。「CSV UTF-8」で保存したファイルを開くか、NUL文字を取り除いてから貼り付けてください。 / The text contains NUL characters. It may have been pasted from UTF-16 or another encoding. Open a file saved as “CSV UTF-8”, or remove the NUL characters before pasting.');
  const text=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');if(!text)return [];
  // Ren'Py's Extract Dialogue writes dialogue.tab by joining fields with tabs, without CSV quoting (quotes stay as text; tabs and newlines inside dialogue are written as \\t and \\n). Read exactly that header literally.
  if(delimiter==='\t'){const nl=text.indexOf('\n');const head=nl<0?text:text.slice(0,nl);if(head==='Identifier\tCharacter\tDialogue\tFilename\tLine Number'||head==="Identifier\tCharacter\tDialogue\tFilename\tLine Number\tRen'Py Script"){const lines=text.split('\n');if(lines[lines.length-1]==='')lines.pop();if(lines.length>50001)throw Error('Limit: 50,000 data rows / データは50,000行まで');return lines.map(l=>l.split('\t'));}}
  let row=[],cell='',state='plain';const rows=[];
  const addCell=()=>{row.push(cell);cell='';state='plain';if(row.length>200)throw Error('Limit: 200 columns / 200列まで');};
  const addRow=()=>{addCell();rows.push(row);row=[];if(rows.length>50001)throw Error('Limit: 50,000 data rows / データは50,000行まで');};
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(state==='quoted'){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else state='closed';}else cell+=c;continue;}
    if(c===delimiter){addCell();continue;}if(c==='\n'){addRow();continue;}
    if(state==='closed')throw Error('Unexpected text after a closing quote / 閉じ引用符の後に文字があります');
    if(c==='"'){if(cell!=='')throw Error('Quote inside an unquoted field / 引用符の形式を確認してください');state='quoted';}else cell+=c;
  }
  if(state==='quoted')throw Error('Unclosed quote / 引用符が閉じられていません');
  if(text.at(-1)!=='\n'||cell||row.length||state==='closed')addRow();return rows;
}
function exportCSV(rows,{delimiter=',',safe=true,bom=true}={}){
  const cell=value=>{let v=String(value??'');if(safe&&/^(\s*[=+\-@]|[\t\r\n])/.test(v))v="'"+v;return v.includes(delimiter)||/["\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;};
  return (bom?'\uFEFF':'')+rows.map(row=>row.map(cell).join(delimiter)).join('\r\n');
}
function keyText(values){const q=v=>/\/|^"|^\s|\s$/.test(v)?JSON.stringify(v):v;return values.length>1?values.map(q).join(' / '):(/^"|^\s|\s$/.test(values[0])?JSON.stringify(values[0]):values[0]);}
function compareCSVRecords(beforeRows,afterRows,keyNames,{trimKeys=false}={}){
  if(!Array.isArray(keyNames)||!keyNames.length||keyNames.length>2||new Set(keyNames).size!==keyNames.length)throw Error('Choose one or two distinct key columns / 照合列を1つか2つ選んでください');
  function prepare(rows,label){
    if(!rows.length)throw Error(label+': no CSV header / CSVの列名がありません');const headers=rows[0];if(headers.some(h=>!h.trim())||new Set(headers).size!==headers.length)throw Error(label+': blank or repeated header / 空の列名・重複した列名を修正してください');
    if(headers.length>200||rows.length>20001)throw Error('Comparison limit: 20,000 rows and 200 columns per file / 比較は各20,000行・200列まで');
    if(keyNames.some(k=>!headers.includes(k)))throw Error(label+': key column missing / 照合列がありません');const indices=keyNames.map(k=>headers.indexOf(k)),records=new Map();
    for(let i=1;i<rows.length;i++){const row=rows[i];if(row.every(v=>!v.trim()))continue;if(row.length!==headers.length)throw Error(label+': unequal column count at row '+(i+1)+' / 行の列数が異なります');const values=indices.map(j=>trimKeys?row[j].trim():row[j]);if(values.some(v=>!v.trim()))throw Error(label+': blank key at row '+(i+1)+' / 照合値が空欄です');const key=JSON.stringify(values);if(records.has(key))throw Error(label+': duplicate key at rows '+records.get(key).row+' and '+(i+1)+'; choose another key / 照合値が重複しています。2つ目の照合列も指定してください');records.set(key,{key:keyText(values),row:i+1,values:row});}
    return {headers,records};
  }
  const cells=beforeRows.reduce((n,r)=>n+r.length,0)+afterRows.reduce((n,r)=>n+r.length,0);if(cells>500000)throw Error('Comparison limit: 500,000 cells total / 比較するセルは合計50万まで');
  const before=prepare(beforeRows,'Before'),after=prepare(afterRows,'After'),shared=before.headers.filter(h=>after.headers.includes(h)&&!keyNames.includes(h)),pairs=shared.map(h=>[h,before.headers.indexOf(h),after.headers.indexOf(h)]);
  const schema={added:after.headers.filter(h=>!before.headers.includes(h)),removed:before.headers.filter(h=>!after.headers.includes(h))},changes=[],columnChanges=[],added=[],removed=[];let updated=0,unchanged=0,cleared=0;
  for(const [key,a] of after.records){const b=before.records.get(key);if(!b){added.push(a);continue;}let different=false;for(const [column,i,j] of pairs){if(b.values[i]!==a.values[j]){different=true;if(b.values[i]!==''&&a.values[j]==='')cleared++;changes.push({key:a.key,column,before:b.values[i],after:a.values[j],beforeRow:b.row,afterRow:a.row});}}for(const column of schema.added)columnChanges.push({status:'column_added_value',key:a.key,column,before:null,after:a.values[after.headers.indexOf(column)],beforeRow:b.row,afterRow:a.row});for(const column of schema.removed)columnChanges.push({status:'column_removed_value',key:a.key,column,before:b.values[before.headers.indexOf(column)],after:null,beforeRow:b.row,afterRow:a.row});if(different||schema.added.length||schema.removed.length)updated++;else unchanged++;}
  for(const [key,b] of before.records)if(!after.records.has(key))removed.push(b);
  return {beforeHeaders:before.headers,afterHeaders:after.headers,keys:keyNames,updated,unchanged,cleared,changes,columnChanges,added,removed,schema,inputBefore:before.records.size,inputAfter:after.records.size};
}
function csvComparisonReport(result){
  const rows=[['status','key','column','before','after','before_row','after_row'],...result.changes.map(c=>['changed',c.key,c.column,c.before,c.after,c.beforeRow,c.afterRow])];
  for(const c of result.columnChanges)rows.push([c.status,c.key,c.column,c.before??'',c.after??'',c.beforeRow,c.afterRow]);
  for(const r of result.added)rows.push(['added',r.key,'(record)','',JSON.stringify(Object.fromEntries(result.afterHeaders.map((h,i)=>[h,r.values[i]]))),'',r.row]);
  for(const r of result.removed)rows.push(['removed',r.key,'(record)',JSON.stringify(Object.fromEntries(result.beforeHeaders.map((h,i)=>[h,r.values[i]]))),'',r.row,'']);
  for(const h of result.schema.added)rows.push(['column_added','',h,'','(included in new CSV)','','']);
  for(const h of result.schema.removed)rows.push(['column_removed','',h,'(omitted from new CSV)','','','']);
  return exportCSV(rows);
}
module.exports={detectDelimiter,parseCSV,exportCSV,compareCSVRecords,csvComparisonReport};
