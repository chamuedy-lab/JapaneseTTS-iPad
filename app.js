const $=x=>document.getElementById(x), ed=$('editor'), synth=window.speechSynthesis;let dict=JSON.parse(localStorage.jpDict||'{}'),voices=[],chunks=[],idx=0,active=false,paused=false;
function text(){return ed.innerText.replace(/\r/g,'')}function esc(s){return s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
ed.textContent=localStorage.jpText||'';function count(){ $('total').textContent=text().length }ed.oninput=()=>{localStorage.jpText=text();count()};count();
function caret(){let s=getSelection();if(!s.rangeCount)return 0;let r=s.getRangeAt(0);if(!ed.contains(r.startContainer))return 0;let p=r.cloneRange();p.selectNodeContents(ed);p.setEnd(r.startContainer,r.startOffset);return p.toString().length}
function makeChunks(t,pos){let out=[],re=/[^。！？!?\n]+[。！？!?\n]*/g,m;while(m=re.exec(t)){if(m.index+m[0].length>pos&&m[0].trim())out.push({a:m.index,b:m.index+m[0].length,t:m[0]})}return out}
function paint(c){let t=text();ed.innerHTML=esc(t.slice(0,c.a))+'<span class="speaking">'+esc(t.slice(c.a,c.b))+'</span>'+esc(t.slice(c.b));let s=ed.querySelector('.speaking');if(s){let r=s.getBoundingClientRect(),e=ed.getBoundingClientRect();if(r.top<e.top||r.bottom>e.bottom)s.scrollIntoView({block:'center'})}$('position').textContent=c.b;$('progress').textContent=`${idx+1}/${chunks.length} 文`}
function restore(){ed.textContent=text()}
function finish(){active=false;paused=false;chunks=[];restore();$('status').textContent='待機中';$('progress').textContent='';count()}
function replaceWords(t){for(let k of Object.keys(dict).sort((a,b)=>b.length-a.length))t=t.split(k).join(dict[k]);return t}
function next(){if(!active||idx>=chunks.length){finish();return}let c=chunks[idx];paint(c);let u=new SpeechSynthesisUtterance(replaceWords(c.t));u.lang='ja-JP';u.rate=+$('rate').value;u.pitch=+$('pitch').value;let v=voices.find(x=>x.name===$('voice').value);if(v)u.voice=v;u.onend=()=>{if(active){idx++;next()}};u.onerror=e=>{if(!['canceled','interrupted'].includes(e.error)){finish();$('status').textContent='音声エラー'}};synth.speak(u)}
$('play').onclick=()=>{if(paused){synth.resume();paused=false;$('status').textContent='読み上げ中';return}let p=caret(),s=getSelection();if(s.toString()&&s.rangeCount){let r=s.getRangeAt(0),q=r.cloneRange();q.selectNodeContents(ed);q.setEnd(r.startContainer,r.startOffset);p=q.toString().length}synth.cancel();chunks=makeChunks(text(),p);if(!chunks.length){alert('読み上げる文章がありません。');return}idx=0;active=true;$('status').textContent='読み上げ中';next()};
$('pause').onclick=()=>{if(active&&!paused){synth.pause();paused=true;$('status').textContent='一時停止中'}};$('stop').onclick=()=>{synth.cancel();finish()};
function voiceLoad(){voices=synth.getVoices();let old=$('voice').value;$('voice').innerHTML='<option value="">システム標準（日本語）</option>';voices.filter(v=>/^ja/i.test(v.lang)).forEach(v=>{let o=document.createElement('option');o.value=v.name;o.textContent=v.name+' ('+v.lang+')';$('voice').append(o)});$('voice').value=old}voiceLoad();synth.onvoiceschanged=voiceLoad;
for(let [id,key,def] of [['rate','jpRate','1'],['pitch','jpPitch','1']]){let el=$(id);el.value=localStorage[key]||def;let out=$(id+'V');let upd=()=>{out.textContent=(+el.value).toFixed(2);localStorage[key]=el.value};el.oninput=upd;upd()}
function render(){let root=$('entries');root.innerHTML='';Object.keys(dict).sort().forEach(k=>{let row=document.createElement('div');row.className='entry';let span=document.createElement('span');span.textContent=k+' → '+dict[k];let b=document.createElement('button');b.textContent='削除';b.onclick=()=>{delete dict[k];saveDict()};row.append(span,b);root.append(row)})}function saveDict(){localStorage.jpDict=JSON.stringify(dict);render()}$('add').onclick=()=>{let w=$('word').value.trim(),r=$('reading').value.trim();if(!w||!r)return alert('単語と読み方を入力してください');dict[w]=r;$('word').value=$('reading').value='';saveDict()};

function csvCell(value){return '"'+String(value).replace(/"/g,'""')+'"'}
$('export').onclick=()=>{
  const rows=[['登録文字','読み方'],...Object.keys(dict).sort().map(k=>[k,dict[k]])];
  const csv='\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='専門用語辞書.csv';document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
function parseCSV(source){
  const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<source.length;i++){
    const ch=source[i];
    if(quoted){
      if(ch==='"'&&source[i+1]==='"'){field+='"';i++}
      else if(ch==='"')quoted=false;
      else field+=ch;
    }else{
      if(ch==='"'&&field==='')quoted=true;
      else if(ch===','){row.push(field);field=''}
      else if(ch==='\r'||ch==='\n'){
        if(ch==='\r'&&source[i+1]==='\n')i++;
        row.push(field);field='';
        if(row.some(v=>v.trim()!==''))rows.push(row);
        row=[];
      }else field+=ch;
    }
  }
  if(quoted)throw new Error('CSVの引用符（"）が閉じられていません。');
  if(field!==''||row.length){row.push(field);if(row.some(v=>v.trim()!==''))rows.push(row)}
  return rows;
}
function decodeCSV(buffer){
  const bytes=new Uint8Array(buffer);
  let encoding='utf-8';
  if(bytes.length>=2&&bytes[0]===0xff&&bytes[1]===0xfe)encoding='utf-16le';
  else if(bytes.length>=2&&bytes[0]===0xfe&&bytes[1]===0xff)encoding='utf-16be';
  else if(!(bytes.length>=3&&bytes[0]===0xef&&bytes[1]===0xbb&&bytes[2]===0xbf)){
    try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
    catch(_){encoding='shift_jis'}
  }
  try{return new TextDecoder(encoding).decode(bytes).replace(/^\uFEFF/,'')}
  catch(_){throw new Error('文字コードを判定できません。UTF-8またはShift-JISのCSVを使用してください。')}
}
function readFileBuffer(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(new Error('ファイルを読み込めませんでした。もう一度選択してください。'));
    reader.readAsArrayBuffer(file);
  });
}
$('import').onchange=async e=>{
  const file=e.target.files&&e.target.files[0];if(!file)return;
  try{
    const source=decodeCSV(await readFileBuffer(file));
    const rows=parseCSV(source);
    if(!rows.length)throw new Error('CSVにデータがありません。');
    const headers=rows[0].map(v=>v.trim().replace(/^\uFEFF/,''));
    const wordIndex=headers.findIndex(v=>['登録文字','単語','登録語','文字'].includes(v));
    const readingIndex=headers.findIndex(v=>['読み方','読み','よみ'].includes(v));
    if(wordIndex<0||readingIndex<0)throw new Error('見出しが認識できません。「登録文字,読み方」の形式を確認してください。');
    let added=0,updated=0,skipped=0;
    for(const row of rows.slice(1)){
      const word=(row[wordIndex]||'').trim(),reading=(row[readingIndex]||'').trim();
      if(!word||!reading){skipped++;continue}
      if(Object.prototype.hasOwnProperty.call(dict,word))updated++;else added++;
      dict[word]=reading;
    }
    saveDict();
    alert(`辞書の読み込みが完了しました。\n新規登録：${added}件\n更新：${updated}件\nスキップ：${skipped}件\n辞書の合計：${Object.keys(dict).length}件`);
  }catch(err){
    alert('CSVを読み込めませんでした。\n'+(err&&err.message?err.message:'原因不明のエラーです。'));
  }finally{e.target.value=''}
};
$('clear').onclick=()=>{if(confirm('文章を消去しますか？')){synth.cancel();finish();ed.textContent='';localStorage.jpText='';count()}};render();
if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
