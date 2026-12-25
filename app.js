const $ = id => document.getElementById(id);
let image = '', busy = false, selection = 0, configured = false;
fetch('/config').then(r=>r.json()).then(c=>{configured=c.configured;if(configured)$('settings').hidden=true;}).catch(()=>{});
if('serviceWorker' in navigator) window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}));
const status = message => { $('status').textContent = message; };
const drop = $('drop');
drop.addEventListener('click', () => !busy && $('file').click());
drop.addEventListener('keydown', e => { if(e.key==='Enter' || e.key===' '){e.preventDefault();drop.click();} });
for(const event of ['dragover','dragleave','drop']) drop.addEventListener(event,e=>{e.preventDefault();drop.classList.toggle('over',event==='dragover');});
drop.addEventListener('drop',e=>{if(!busy) select(e.dataTransfer.files[0]);});
$('file').addEventListener('change',e=>{select(e.target.files[0]);e.target.value='';});
$('cameraButton').addEventListener('click',()=>{if(!busy)$('cameraFile').click();});
$('cameraFile').addEventListener('change',e=>{select(e.target.files[0]);e.target.value='';});
$('remove').addEventListener('click',()=>{if(!busy){selection++;image='';$('preview').hidden=true;drop.hidden=false;$('solve').disabled=true;status('');$('file').click();}});
async function select(file){
  if(!file || busy)return;
  if(!file.type.startsWith('image/') || file.size>25*1024*1024){status('请选择不超过 25 MB 的照片。');return;}
  const current=++selection;
  try {
    const bitmap=await new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(file), img=new Image();
      img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};
      img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('照片无法读取，请换一张照片。'));};
      img.src=url;
    });
    if(current!==selection)return;
    const scale=Math.min(1,2200/Math.max(bitmap.naturalWidth,bitmap.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(bitmap.naturalWidth*scale);canvas.height=Math.round(bitmap.naturalHeight*scale);
    canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
    showImage(canvas.toDataURL('image/jpeg',0.9));
  } catch(e){status(e.message||'照片读取失败，请重试。');}
}
function showImage(data){
    image=data;$('photo').src=image;$('preview').hidden=false;drop.hidden=true;$('solve').disabled=false;
    status('');
    if(configured || $('key').value.trim()) solve();
    else {$('settings').open=true;status('请填写 API 密钥后点击开始解题。');}
}
function render(data, sample=false){
  $('empty').hidden=true;$('result').hidden=false;$('sampleLabel').hidden=!sample;
  for(const field of ['subject','question','idea','answer','note']) $(field).textContent=data[field]||'';
  $('note').hidden=!data.note;
  $('steps').replaceChildren(...data.steps.map(step=>{const li=document.createElement('li');li.textContent=step;return li;}));
}
async function solve(){
  if(!image || busy)return;
  const key=$('key').value.trim();
  if(!key && !configured){$('settings').open=true;$('key').focus();status('请输入 API 密钥。');return;}
  busy=true;$('solve').disabled=true;$('remove').disabled=true;$('file').disabled=true;$('solve').textContent='正在解题…';status('正在识别题目并生成讲解，请稍候。');
  try{
    const response=await fetch('/solve',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,image})});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||'解题失败，请重试。');
    render(data);status('讲解已生成。');
  }catch(e){status(e.message||'连接失败，请检查网络。');}
  finally{busy=false;$('solve').disabled=false;$('remove').disabled=false;$('file').disabled=false;$('solve').textContent='开始解题 →';}
}
$('solve').addEventListener('click',solve);
$('example').addEventListener('click',()=>render({subject:'数学 · 示例',question:'解方程 2x + 3 = 11。',idea:'先把常数移到右边，再将等式两边同时除以 2。',steps:['等式两边同时减去 3，得到 2x = 8。','等式两边同时除以 2，得到 x = 4。','代入检验，2 × 4 + 3 = 11。'],answer:'x = 4',note:'等式两边进行相同运算，等式仍然成立。'},true));
