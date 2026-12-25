const $=x=>document.getElementById(x), ed=$('editor'), synth=window.speechSynthesis;
let dict=JSON.parse(localStorage.jpDict||'{}'),chunks=[],idx=0,active=false,paused=false,editingWord=null,savedCaret=0,progressPos=0;
function text(){
  // iOS SafariのcontenteditableはinnerTextの結果が不安定なことがあるため、
  // innerTextではなくDOMのテキストノードを直接たどって本文を取得する。
  function collect(node){
    if(node.nodeType===3)return node.nodeValue||'';
    if(node.nodeType!==1)return '';
    const tag=(node.tagName||'').toUpperCase();
    if(tag==='BR')return '\n';
    let result='';
    for(let child=node.firstChild;child;child=child.nextSibling)result+=collect(child);
    if((tag==='DIV'||tag==='P'||tag==='LI')&&result&&!result.endsWith('\n'))result+='\n';
    return result;
  }
  let value=collect(ed);
  value=String(value||'').replace(/\r\n?/g,'\n').replace(/[\u200b\ufeff]/g,'');
  return value.replace(/^\n+|\n+$/g,'');
}function totalChars(){return Array.from(text()).length}
function updateProgress(pos){const total=totalChars();progressPos=Math.max(0,Math.min(total,Number(pos)||0));$('progress').textContent=`${progressPos.toLocaleString('ja-JP')}/${total.toLocaleString('ja-JP')}文字目`}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
ed.textContent=localStorage.jpText||'';
function count(){const total=totalChars();$('total').textContent=total.toLocaleString('ja-JP');updateProgress(progressPos)}
function syncEditor(){const value=text();localStorage.jpText=value;rememberCaret();count()}
function scheduleEditorSync(){setTimeout(syncEditor,0)}
// 入力イベントだけに依存せず、iOS SafariのIME確定・貼り付け・切り取りも拾う。
['input','keyup'].forEach(type=>ed.addEventListener(type,syncEditor));
['beforeinput','compositionend','paste','drop','cut'].forEach(type=>ed.addEventListener(type,scheduleEditorSync));
// Safariでinputイベントが発生しない編集操作も、DOMの変更を監視して文字数へ反映する。
if(window.MutationObserver){
  const editorObserver=new MutationObserver(()=>{
    const value=text();
    try{localStorage.jpText=value}catch(_){}
    count();
  });
  editorObserver.observe(ed,{childList:true,subtree:true,characterData:true});
}
count();
function toKatakana(s){return String(s).replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+0x60))}
// 以前に登録した読み方も表示・読み上げ時にはカタカナに統一する。
for(const k of Object.keys(dict))dict[k]=toKatakana(dict[k]);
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
// iPadOS 15系では長いSpeechSynthesisUtteranceが途中で終了することがあるため、
// 句読点単位に加えて、1発話を短く分割する（元文章の位置情報は維持）。
function makeChunks(t,pos){
  const out=[],re=/[^。！？!?\n]+[。！？!?\n]*/g;let m;
  const MAX=100;
  while((m=re.exec(t))){
    const sentenceStart=m.index,sentenceEnd=m.index+m[0].length;
    if(sentenceEnd<=pos||!m[0].trim())continue;
    let start=Math.max(sentenceStart,pos);
    while(start<sentenceEnd){
      let end=Math.min(start+MAX,sentenceEnd);
      if(end<sentenceEnd){
        // 可能なら読点・句点などの自然な区切りで分割する。
        const window=t.slice(start,end);
        const boundary=Math.max(window.lastIndexOf('、'),window.lastIndexOf('。'),window.lastIndexOf('！'),window.lastIndexOf('？'),window.lastIndexOf(','),window.lastIndexOf(';'),window.lastIndexOf('：'));
        if(boundary>=Math.floor(MAX*0.45))end=start+boundary+1;
        // UTF-16のサロゲートペアを途中で分断しない。
        const code=t.charCodeAt(end-1);if(code>=0xD800&&code<=0xDBFF)end--;
      }
      if(end<=start)end=Math.min(start+2,sentenceEnd);
      const part=t.slice(start,end);
      if(part.trim())out.push({a:start,b:end,t:part});
      start=end;
    }
  }
  return out;
}
function paint(c){let t=text();ed.innerHTML=esc(t.slice(0,c.a))+'<span class="speaking">'+esc(t.slice(c.a,c.b))+'</span>'+esc(t.slice(c.b));let s=ed.querySelector('.speaking');if(s){let r=s.getBoundingClientRect(),e=ed.getBoundingClientRect();if(r.top<e.top||r.bottom>e.bottom)s.scrollIntoView({block:'center'})}}
function restore(){ed.textContent=text()}function finish(){active=false;paused=false;chunks=[];restore();$('status').textContent='待機中';count()}
function replaceWords(t){for(let k of Object.keys(dict).sort((a,b)=>b.length-a.length))t=t.split(k).join(dict[k]);return t}
function next(){if(!active||idx>=chunks.length){updateProgress(totalChars());finish();return}let c=chunks[idx];paint(c);updateProgress(Array.from(text().slice(0,c.a)).length+1);const spoken=replaceWords(c.t);let u=new SpeechSynthesisUtterance(spoken);u.lang='ja-JP';u.rate=+$('rate').value;u.pitch=+$('pitch').value;
// 辞書置換がない場合は、音声境界イベントで読み上げ位置を細かく表示する。
// 辞書置換がある場合は文字位置がずれるため、短い発話単位の先頭位置を表示する。
if(spoken===c.t)u.onboundary=e=>{if(active&&typeof e.charIndex==='number')updateProgress(Array.from(text().slice(0,c.a+e.charIndex)).length+1)};
u.onend=()=>{if(active){updateProgress(Array.from(text().slice(0,c.b)).length);idx++;next()}};u.onerror=e=>{if(!['canceled','interrupted'].includes(e.error)){finish();$('status').textContent='音声エラー'}};synth.speak(u)}
$('play').onclick=()=>{if(paused){synth.resume();paused=false;$('status').textContent='読み上げ中';return}const liveCaret=caret();let p=liveCaret===null?savedCaret:liveCaret;if(liveCaret!==null)savedCaret=liveCaret;synth.cancel();const sourceText=text();const endOfText=sourceText.replace(/\s+$/,'').length;
// 末尾位置なら先頭へ戻し、途中位置なら保存した位置から開始する。
p=Math.max(0,Math.min(p,endOfText));if(p>=endOfText)p=0;chunks=makeChunks(sourceText,p);if(!chunks.length&&sourceText.trim()){chunks=makeChunks(sourceText,0)}if(!chunks.length){alert('読み上げる文章がありません。');return}idx=0;progressPos=Array.from(sourceText.slice(0,p)).length;active=true;$('status').textContent='読み上げ中';next()};
$('pause').onclick=()=>{if(active&&!paused){synth.pause();paused=true;$('status').textContent='一時停止中'}};$('stop').onclick=()=>{synth.cancel();finish()};
// 個別音声（utterance.voice）は指定しない。
// iOSの「読み上げコンテンツ」で選択された音声設定をOS側に委ねる。
// Siri音声はWeb Speech APIから直接指定できないが、Siri音声が設定されている場合の
// 同一言語の代替音声はiOS側の処理に任せる。ja-JPだけを指定してOSの選択を尊重する。
$('testVoice').onclick=()=>{
  synth.cancel();
  if(active)finish();
  const u=new SpeechSynthesisUtterance('これは端末の設定音声の試聴です。日本語の読み上げを確認しています。');
  u.lang='ja-JP';
  u.rate=+$('rate').value;
  u.pitch=+$('pitch').value;
  $('status').textContent='端末の設定音声を試聴中';
  u.onend=()=>{$('status').textContent='待機中'};
  u.onerror=()=>{$('status').textContent='音声エラー'};
  // iOS Safariでは発話開始をユーザーのタップ操作中に行う必要がある。
  // setTimeoutを挟むと操作との関連が切れ、無音になる場合がある。
  // u.voiceは設定せず、端末側の音声設定を優先する。
  synth.speak(u);
};
for(let [id,key,def] of [['rate','jpRate','1'],['pitch','jpPitch','1']]){let el=$(id);el.value=localStorage[key]||def;let out=$(id+'V');let upd=()=>{out.textContent=(+el.value).toFixed(2);localStorage[key]=el.value};el.oninput=upd;upd()}
function render(){let root=$('entries'),q=$('dictSearch').value.trim().toLocaleLowerCase();root.innerHTML='';let keys=Object.keys(dict).sort().filter(k=>k.toLocaleLowerCase().includes(q)||String(dict[k]).toLocaleLowerCase().includes(q));$('dictCount').textContent=`${keys.length}語 / ${Object.keys(dict).length}語`;if(!keys.length){root.textContent=q?'該当する辞書がありません。':'辞書はまだ登録されていません。';return}for(let k of keys){let row=document.createElement('div');row.className='entry';let span=document.createElement('span');span.className='entryText';span.textContent=k+' → '+dict[k];let actions=document.createElement('div');actions.className='entryActions';let edit=document.createElement('button');edit.type='button';edit.className='editBtn';edit.textContent='編集';edit.onclick=()=>startEdit(k);let del=document.createElement('button');del.type='button';del.className='deleteBtn';del.textContent='削除';del.onclick=()=>{if(confirm(`「${k}」を削除しますか？`)){delete dict[k];if(editingWord===k)cancelEdit();saveDict()}};actions.append(edit,del);row.append(span,actions);root.append(row)}}
function saveDict(){localStorage.jpDict=JSON.stringify(dict);render()}
function cancelEdit(){editingWord=null;$('word').value='';$('reading').value='';$('add').textContent='登録';$('cancelEdit').textContent='キャンセル'}
function startEdit(k){editingWord=k;$('word').value=k;$('reading').value=dict[k];$('add').textContent='更新';$('cancelEdit').textContent='編集をキャンセル';$('word').focus();$('dictForm').scrollIntoView({behavior:'smooth',block:'center'})}
// 日本語IMEの変換中は候補操作を妨げず、確定した直後にカタカナへ統一する。
let readingComposing=false;
function normalizeReadingField(el){const start=el.selectionStart,end=el.selectionEnd;const next=toKatakana(el.value);if(el.value!==next){el.value=next;try{el.setSelectionRange(Math.min(start,next.length),Math.min(end,next.length))}catch(_){}}}
$('reading').addEventListener('compositionstart',()=>{readingComposing=true});
$('reading').addEventListener('compositionend',e=>{readingComposing=false;normalizeReadingField(e.target)});
$('reading').addEventListener('input',e=>{if(!readingComposing&&!e.isComposing)normalizeReadingField(e.target)});
$('reading').addEventListener('blur',e=>normalizeReadingField(e.target));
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
  active=false;paused=false;chunks=[];idx=0;progressPos=0;
  synth.cancel();
  ed.blur();
  // replaceChildren() is unavailable in older iOS Safari (including iOS 12).
  while(ed.firstChild)ed.removeChild(ed.firstChild);
  ed.textContent='';savedCaret=0;
  localStorage.removeItem('jpText');
  const selection=window.getSelection();if(selection)selection.removeAllRanges();
  $('status').textContent='待機中';$('total').textContent='0';
  count();updateProgress(0);
});render();
if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
