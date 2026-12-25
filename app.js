const $=x=>document.getElementById(x), ed=$('editor'), synth=window.speechSynthesis;
let dict=JSON.parse(localStorage.jpDict||'{}'),voices=[],voiceOptions=[],chunks=[],idx=0,active=false,paused=false,editingWord=null,savedCaret=0;
function text(){
  // iOS 12 Safari can report a newline for an otherwise empty contenteditable.
  if(!ed.textContent && !ed.querySelector('img,video,audio')) return '';
  const value=typeof ed.innerText==='string'?ed.innerText:ed.textContent;
  const normalized=String(value||'').replace(/\r/g,'').replace(/\u200b/g,'').replace(/\ufeff/g,'');
  if(!normalized.replace(/[\s\u00a0]/g,'')) return '';
  return normalized;
}function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
ed.textContent=localStorage.jpText||'';function count(){$('total').textContent=Array.from(text()).length}ed.oninput=()=>{localStorage.jpText=text();rememberCaret();count()};count();
function toKatakana(s){return s.replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+0x60))}
function validReading(s){return /^[ァ-ヺー・\u3000 ]+$/.test(s)}
function caret(){const s=window.getSelection();if(!s||!s.rangeCount)return null;const r=s.getRangeAt(0);if(!ed.contains(r.startContainer))return null;try{const p=document.createRange();p.selectNodeContents(ed);p.setEnd(r.startContainer,r.startOffset);return p.toString().length}catch(_){return null}}
function rememberCaret(){
  const p=caret();
  if(p!==null && isFinite(p)) savedCaret=Math.max(0,p);
}
// iOS Safari may move focus to the button and clear the live selection before click fires.
// Keep the last valid caret/selection-start offset while the editor is active.
document.addEventListener('selectionchange',rememberCaret);
['keyup','mouseup','touchend','input','click'].forEach(type=>ed.addEventListener(type,rememberCaret));
document.addEventListener('touchstart',function(e){
  // iOS 12 may blur contenteditable before the button click handler runs.
  if(e.target===$('play') || e.target===$('pause') || e.target===$('stop') || e.target===$('clear')) rememberCaret();
},true);
// Save the editor offset synchronously while focus is leaving the editor (e.g. tapping Play).
ed.addEventListener('blur',rememberCaret,true);
if('onpointerdown' in window)$('play').addEventListener('pointerdown',()=>rememberCaret());
$('play').addEventListener('touchstart',()=>rememberCaret(),{passive:true});
function makeChunks(t,pos){let out=[],re=/[^。！？!?\n]+[。！？!?\n]*/g,m;while(m=re.exec(t)){const end=m.index+m[0].length;if(end<=pos||!m[0].trim())continue;const start=Math.max(m.index,pos);const part=t.slice(start,end);if(part.trim())out.push({a:start,b:end,t:part})}return out}
function paint(c){let t=text();ed.innerHTML=esc(t.slice(0,c.a))+'<span class="speaking">'+esc(t.slice(c.a,c.b))+'</span>'+esc(t.slice(c.b));let s=ed.querySelector('.speaking');if(s){let r=s.getBoundingClientRect(),e=ed.getBoundingClientRect();if(r.top<e.top||r.bottom>e.bottom)s.scrollIntoView({block:'center'})}}
function restore(){ed.textContent=text()}function finish(){active=false;paused=false;chunks=[];restore();$('status').textContent='待機中';count()}
function replaceWords(t){for(let k of Object.keys(dict).sort((a,b)=>b.length-a.length))t=t.split(k).join(dict[k]);return t}
function next(){if(!active||idx>=chunks.length){finish();return}let c=chunks[idx];paint(c);let u=new SpeechSynthesisUtterance(replaceWords(c.t));u.lang='ja-JP';u.rate=+$('rate').value;u.pitch=+$('pitch').value;let v=getSelectedVoice();if(v){u.voice=v;u.lang=v.lang||'ja-JP'}u.onend=()=>{if(active){idx++;next()}};u.onerror=e=>{if(!['canceled','interrupted'].includes(e.error)){finish();$('status').textContent='音声エラー'}};synth.speak(u)}
$('play').onclick=()=>{if(paused){synth.resume();paused=false;$('status').textContent='読み上げ中';return}const liveCaret=caret();let p=liveCaret===null?savedCaret:liveCaret;if(liveCaret!==null)savedCaret=liveCaret;synth.cancel();const sourceText=text();const endOfText=sourceText.replace(/\s+$/,'').length;
// 末尾位置なら先頭へ戻し、途中位置なら保存した位置から開始する。
p=Math.max(0,Math.min(p,endOfText));if(p>=endOfText)p=0;chunks=makeChunks(sourceText,p);if(!chunks.length&&sourceText.trim()){chunks=makeChunks(sourceText,0)}if(!chunks.length){alert('読み上げる文章がありません。');return}idx=0;active=true;$('status').textContent='読み上げ中';next()};
$('pause').onclick=()=>{if(active&&!paused){synth.pause();paused=true;$('status').textContent='一時停止中'}};$('stop').onclick=()=>{synth.cancel();finish()};
function voiceIdentity(v){return [v.voiceURI||'',v.name||'',v.lang||''].join('\u241f')}
function getSelectedVoice(){
  const value=$('voice').value;
  if(value==='')return null;
  const n=Number(value);
  if(!Number.isInteger(n)||!voiceOptions[n])return null;
  const wanted=voiceOptions[n];
  // iOS 12 SafariではgetVoices()が返す音声オブジェクトが更新されることがある。
  // 一覧作成時の古いオブジェクトではなく、発話直前に最新の一覧から取り直す。
  const fresh=Array.from(synth.getVoices()||[]);
  return fresh.find(v=>voiceIdentity(v)===voiceIdentity(wanted)) ||
    fresh.find(v=>(v.name||'')===(wanted.name||'')&&(v.lang||'')===(wanted.lang||'')) || null;
}
function updateVoiceInfo(){const n=voiceOptions.length;if(n){$('voiceInfo').textContent=`Safariが公開している日本語音声：${n}件。選択した音声はこのiPadに保存されます。`;}else{$('voiceInfo').textContent='Safariから日本語音声を取得できていません。［一覧を更新］を押してください。';}}
function voiceLoad(){
  const current=getSelectedVoice();
  const wanted=current?voiceIdentity(current):(localStorage.jpVoiceKey||'');
  const fetched=Array.from(synth.getVoices()||[]);
  if(fetched.length)voices=fetched;
  voiceOptions=voices.filter(v=>/^ja(?:-|$)/i.test(v.lang||''));
  const select=$('voice');
  select.innerHTML='';
  const automatic=document.createElement('option');automatic.value='';automatic.textContent='システム標準（日本語）';select.append(automatic);
  voiceOptions.forEach((v,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=`${v.name||'名称不明'}（${v.lang||'言語不明'}${v.localService===false?'・ネットワーク':'・端末内'}）`;select.append(o)});
  const found=voiceOptions.findIndex(v=>voiceIdentity(v)===wanted);
  select.value=found>=0?String(found):'';
  updateVoiceInfo();
}
function refreshVoiceList(){voiceLoad();setTimeout(voiceLoad,300);setTimeout(voiceLoad,1200);}
voiceLoad();
if(typeof synth.addEventListener==='function')synth.addEventListener('voiceschanged',voiceLoad);
synth.onvoiceschanged=voiceLoad;
$('voice').onchange=()=>{const v=getSelectedVoice();if(v)localStorage.jpVoiceKey=voiceIdentity(v);else delete localStorage.jpVoiceKey;updateVoiceInfo()};
$('refreshVoices').onclick=refreshVoiceList;
$('testVoice').onclick=()=>{
  synth.cancel();
  if(active)finish();
  const selected=$('voice').value!=='';
  const u=new SpeechSynthesisUtterance('これは選択した音声の試聴です。日本語の読み上げを確認しています。');
  u.rate=+$('rate').value;u.pitch=+$('pitch').value;
  const v=getSelectedVoice();
  if(selected&&!v){$('status').textContent='選択音声を再取得できません。音声一覧を更新してください。';return}
  if(v){u.voice=v;u.lang=v.lang||'ja-JP'}else{u.lang='ja-JP'}
  $('status').textContent=v?('音声試聴中：'+(v.name||'選択音声')):'音声試聴中：システム標準';
  u.onend=()=>{$('status').textContent='待機中'};
  u.onerror=()=>{$('status').textContent='音声エラー'};
  // cancel()直後のspeak()が反映されにくい旧Safari向けに、短い間隔を置く。
  setTimeout(()=>{const latest=v?getVoiceByIdentity(v):null;if(v&&!latest){$('status').textContent='選択音声が利用できません';return}if(latest){u.voice=latest;u.lang=latest.lang||'ja-JP'}synth.speak(u)},120);
};
function getVoiceByIdentity(target){
  const list=Array.from(synth.getVoices()||[]);
  return list.find(x=>voiceIdentity(x)===voiceIdentity(target)) ||
    list.find(x=>(x.name||'')===(target.name||'')&&(x.lang||'')===(target.lang||'')) || null;
}
addEventListener('pageshow',refreshVoiceList);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshVoiceList()});
for(let [id,key,def] of [['rate','jpRate','1'],['pitch','jpPitch','1']]){let el=$(id);el.value=localStorage[key]||def;let out=$(id+'V');let upd=()=>{out.textContent=(+el.value).toFixed(2);localStorage[key]=el.value};el.oninput=upd;upd()}
function render(){let root=$('entries'),q=$('dictSearch').value.trim().toLocaleLowerCase();root.innerHTML='';let keys=Object.keys(dict).sort().filter(k=>k.toLocaleLowerCase().includes(q)||String(dict[k]).toLocaleLowerCase().includes(q));$('dictCount').textContent=`${keys.length}語 / ${Object.keys(dict).length}語`;if(!keys.length){root.textContent=q?'該当する辞書がありません。':'辞書はまだ登録されていません。';return}for(let k of keys){let row=document.createElement('div');row.className='entry';let span=document.createElement('span');span.className='entryText';span.textContent=k+' → '+dict[k];let actions=document.createElement('div');actions.className='entryActions';let edit=document.createElement('button');edit.type='button';edit.className='editBtn';edit.textContent='編集';edit.onclick=()=>startEdit(k);let del=document.createElement('button');del.type='button';del.className='deleteBtn';del.textContent='削除';del.onclick=()=>{if(confirm(`「${k}」を削除しますか？`)){delete dict[k];if(editingWord===k)cancelEdit();saveDict()}};actions.append(edit,del);row.append(span,actions);root.append(row)}}
function saveDict(){localStorage.jpDict=JSON.stringify(dict);render()}
function cancelEdit(){editingWord=null;$('word').value='';$('reading').value='';$('add').textContent='登録';$('cancelEdit').textContent='キャンセル'}
function startEdit(k){editingWord=k;$('word').value=k;$('reading').value=dict[k];$('add').textContent='更新';$('cancelEdit').textContent='編集をキャンセル';$('word').focus();$('dictForm').scrollIntoView({behavior:'smooth',block:'center'})}
// IME入力中に文字を書き換えると、iPad Safariの日本語変換が乱れるため、入力中は変更しない。
// 入力欄からフォーカスが外れた時点でひらがなをカタカナへ変換する。
$('reading').addEventListener('blur',e=>{const el=e.target;const start=el.selectionStart,end=el.selectionEnd;const next=toKatakana(el.value);if(el.value!==next){el.value=next;try{el.setSelectionRange(Math.min(start,next.length),Math.min(end,next.length))}catch(_){}}});
$('add').onclick=()=>{let w=$('word').value.trim(),r=toKatakana($('reading').value.trim());$('reading').value=r;if(!w||!r)return alert('登録文字と読み方を入力してください。');if(!validReading(r))return alert('読み方はカタカナのみ入力できます。長音「ー」や中点「・」は使用できます。');if(editingWord!==null&&editingWord!==w)delete dict[editingWord];dict[w]=r;cancelEdit();saveDict()};$('cancelEdit').onclick=cancelEdit;$('dictSearch').addEventListener('input',render);
function csvCell(value){return '"'+String(value).replace(/"/g,'""')+'"'}
$('export').onclick=()=>{const rows=[['登録文字','読み方'],...Object.keys(dict).sort().map(k=>[k,dict[k]])];const csv='\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='専門用語辞書.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};
function parseCSV(source){const rows=[];let row=[],field='',quoted=false;for(let i=0;i<source.length;i++){const ch=source[i];if(quoted){if(ch==='"'&&source[i+1]==='"'){field+='"';i++}else if(ch==='"')quoted=false;else field+=ch}else{if(ch==='"'&&field==='')quoted=true;else if(ch===','){row.push(field);field=''}else if(ch==='\r'||ch==='\n'){if(ch==='\r'&&source[i+1]==='\n')i++;row.push(field);field='';if(row.some(v=>v.trim()!==''))rows.push(row);row=[]}else field+=ch}}if(quoted)throw new Error('CSVの引用符（"）が閉じられていません。');if(field!==''||row.length){row.push(field);if(row.some(v=>v.trim()!==''))rows.push(row)}return rows}
function decodeCSV(buffer){const bytes=new Uint8Array(buffer);let encoding='utf-8';if(bytes.length>=2&&bytes[0]===0xff&&bytes[1]===0xfe)encoding='utf-16le';else if(bytes.length>=2&&bytes[0]===0xfe&&bytes[1]===0xff)encoding='utf-16be';else if(!(bytes.length>=3&&bytes[0]===0xef&&bytes[1]===0xbb&&bytes[2]===0xbf)){try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch(_){encoding='shift_jis'}}try{return new TextDecoder(encoding).decode(bytes).replace(/^\uFEFF/,'')}catch(_){throw new Error('文字コードを判定できません。UTF-8またはShift-JISのCSVを使用してください。')}}
function readFileBuffer(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('ファイルを読み込めませんでした。もう一度選択してください。'));reader.readAsArrayBuffer(file)})}
$('import').onchange=async e=>{const file=e.target.files&&e.target.files[0];if(!file)return;try{const source=decodeCSV(await readFileBuffer(file)),rows=parseCSV(source);if(!rows.length)throw new Error('CSVにデータがありません。');const headers=rows[0].map(v=>v.trim().replace(/^\uFEFF/,''));const wi=headers.findIndex(v=>['登録文字','単語','登録語','文字'].includes(v)),ri=headers.findIndex(v=>['読み方','読み','よみ'].includes(v));if(wi<0||ri<0)throw new Error('見出しが認識できません。「登録文字,読み方」の形式を確認してください。');let added=0,updated=0,skipped=0,converted=0;for(const row of rows.slice(1)){const word=(row[wi]||'').trim(),raw=(row[ri]||'').trim(),reading=toKatakana(raw);if(!word||!reading||!validReading(reading)){skipped++;continue}if(raw!==reading)converted++;if(Object.prototype.hasOwnProperty.call(dict,word))updated++;else added++;dict[word]=reading}saveDict();alert(`辞書の読み込みが完了しました。\n新規登録：${added}件\n更新：${updated}件\nひらがなから変換：${converted}件\nスキップ：${skipped}件\n辞書の合計：${Object.keys(dict).length}件`)}catch(err){alert('CSVを読み込めませんでした。\n'+(err&&err.message?err.message:'原因不明のエラーです。'))}finally{e.target.value=''}};
$('clear').addEventListener('click',e=>{
  // iPhone Safari対策：読み上げを無効化してから、編集欄・保存データを明示的に空にする。
  e.preventDefault();e.stopPropagation();
  active=false;paused=false;chunks=[];idx=0;
  synth.cancel();
  ed.blur();
  // replaceChildren() is unavailable in older iOS Safari (including iOS 12).
  while(ed.firstChild)ed.removeChild(ed.firstChild);
  ed.textContent='';savedCaret=0;
  localStorage.removeItem('jpText');
  const selection=window.getSelection();if(selection)selection.removeAllRanges();
  $('status').textContent='待機中';$('total').textContent='0';
  count();
});render();
if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
